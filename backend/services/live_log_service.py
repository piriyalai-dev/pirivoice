"""Read-only SSE transport over the existing local PostgreSQL data sources."""
import asyncio
import json
import logging
from time import monotonic
from uuid import UUID
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Literal

import asyncpg
import httpx

from core.exceptions import ForbiddenError
from core.rbac import get_access_scope, require_permission_anywhere
from core.config import settings
from core.request_context import get_audit_context
from models.live_log_schemas import Code, LiveEvent
from services.live_log_platform import read_platform
from services.ops_activity import read_live_activity

POLL_SECONDS = 5
QUERY_TIMEOUT = 2
SEND_TIMEOUT = 10
RETENTION = timedelta(minutes=5)
OVERLAP = timedelta(seconds=20)
LIMIT = 100
MAX_STREAMS = 12
logger = logging.getLogger(__name__)
AUDIT_CODES = {
    "CREATE_ISSUE": Code.ISSUE_CREATED,
    "SUBMIT_VOTE": Code.VOTE_SAVED,
    "REGISTER_EVENT": Code.REGISTERED,
    "CHECK_IN_EVENT": Code.CHECKED_IN,
    "PROCESS_IMPORT_JOB": Code.IMPORT_STARTED,
    "COMPLETE_IMPORT_JOB": Code.IMPORT_FINISHED,
    "FAIL_IMPORT_JOB": Code.IMPORT_FINISHED,
}
ACTIVITY_ACTIONS = [action for action, code in AUDIT_CODES.items()
                    if code not in (Code.IMPORT_STARTED, Code.IMPORT_FINISHED)]
TECHNICAL_ACTIONS = [action for action in AUDIT_CODES if action not in ACTIVITY_ACTIONS]

Environment = Literal["production", "staging", "development"]


class LiveLogTransport:
    def __init__(self, dsn: str, environment: Environment):
        # A zero-minimum pool keeps startup independent and caps the total DB connections.
        self.pool = asyncpg.create_pool(dsn, min_size=0, max_size=2, command_timeout=QUERY_TIMEOUT,
                                        max_inactive_connection_lifetime=30)
        self.pixel_client = httpx.AsyncClient(trust_env=False, limits=httpx.Limits(max_connections=6))
        self.environment = environment
        self.watchers: Counter[int] = Counter()
        self.next_browser_sample = 0.0

    async def start(self):
        await self.pool

    def claim(self, user_id: int) -> bool:
        if sum(self.watchers.values()) >= MAX_STREAMS or self.watchers[user_id] >= 2:
            return False
        self.watchers[user_id] += 1
        return True

    def release(self, user_id: int):
        self.watchers[user_id] -= 1
        if not self.watchers[user_id]:
            del self.watchers[user_id]

    async def permissions(self, conn, user_id: int) -> frozenset[str]:
        if not await conn.fetchval("SELECT EXISTS(SELECT 1 FROM users WHERE id = $1)", user_id):
            return frozenset()
        scope = await get_access_scope(conn, user_id)
        if scope["scope"] not in ("super", "all"):
            return frozenset()
        kinds = set()
        if scope["is_admin"]:
            kinds.add("technical")
            if user_id in settings.LIVE_LOGS_PLATFORM_VIEWERS:
                kinds.add("platform")
        try:
            await require_permission_anywhere(conn, user_id, "VIEW_AUDIT_LOG")
            kinds.add("activity")
        except ForbiddenError:
            pass
        return frozenset(kinds)

    async def report_render(self, request_id: UUID):
        now = monotonic()
        if now < self.next_browser_sample:
            return
        self.next_browser_sample = now + 0.25
        await record_sample(self.pool, Code.PAGE_RENDERED, request_id=request_id)

    async def access(self, user_id: int) -> frozenset[str]:
        async with asyncio.timeout(QUERY_TIMEOUT), self.pool.acquire() as conn:
            return await self.permissions(conn, user_id)

    async def poll(self, user_id: int, previous: str | None):
        async with asyncio.timeout(QUERY_TIMEOUT), self.pool.acquire() as conn:
            kinds = await self.permissions(conn, user_id)
            if not kinds:
                return None
            now = await conn.fetchval("SELECT clock_timestamp()")
            cursor = parse_cursor(previous, self.environment, kinds)
            stale = previous is not None and (cursor is None or not now - RETENTION <= cursor <= now)
            start = now - RETENTION if cursor is None or stale else max(now - RETENTION, cursor - OVERLAP)
            activity_start = max(now - RETENTION, cursor - timedelta(seconds=2)) if cursor and not stale else start
            events, sources, dropped = await read_projection(conn, start, now, self.environment, kinds, activity_start)
        return kinds, events, sources, dropped, stale, format_cursor(now, self.environment, kinds)


def format_cursor(moment: datetime, environment: str, kinds: frozenset[str]) -> str:
    return f"1.pirivoice.{environment}.{','.join(sorted(kinds))}.{int(moment.timestamp() * 1_000_000)}"


def parse_cursor(raw: str | None, environment: str, kinds: frozenset[str]) -> datetime | None:
    if not raw or len(raw) > 100:
        return None
    parts = raw.split(".")
    if parts[:-1] != ["1", "pirivoice", environment, ",".join(sorted(kinds))]:
        return None
    try:
        return datetime.fromtimestamp(int(parts[-1]) / 1_000_000, timezone.utc)
    except (ValueError, OverflowError, OSError):
        return None


def sse(name: str, payload: dict, cursor: str | None = None) -> str:
    id_field = f"id: {cursor}\n" if cursor else ""
    return f"{id_field}event: {name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def safe_uuid(value) -> UUID | None:
    try:
        return UUID(str(value))
    except ValueError:
        return None


async def read_projection(conn, start, now, environment, kinds, activity_start=None) -> tuple[list[LiveEvent], dict, int]:
    # Read committed rows using the existing (created_at, id) index and a short overlap.
    # Filter outcomes before LIMIT so unrecognized actions cannot displace visible data.
    sources = {}
    actions = []
    sample_codes = []
    if "activity" in kinds:
        actions.extend(ACTIVITY_ACTIONS)
        sample_codes.append(Code.PAGE_RENDERED.value)
        sources.update(audit="ready", frontend="ready")
    if "technical" in kinds:
        actions.extend(TECHNICAL_ACTIONS)
        sample_codes.append(Code.PUSH_ACCEPTED.value)
        sources.update(worker="ready", push="ready")
    rows = await conn.fetch("""
        SELECT id, created_at, action, status, trace_id,
               CASE WHEN action = ANY($4::text[]) AND entity_id ~ '^[1-9][0-9]{0,18}$'
                   THEN entity_id END AS job_id,
               CASE WHEN execution_time_ms BETWEEN 0 AND 3600000
                   THEN execution_time_ms END AS duration_ms
        FROM audit_logs
        WHERE created_at > $1 AND created_at <= $2
          AND action = ANY($3::text[])
          AND (status = 'success' OR (action = ANY($4::text[]) AND status IN ('partial', 'error')))
        ORDER BY created_at DESC, id DESC LIMIT $5
    """, start, now, actions, TECHNICAL_ACTIONS, LIMIT + 1)
    events = []
    for row in rows:
        code = AUDIT_CODES[row["action"]]
        worker = code in (Code.IMPORT_STARTED, Code.IMPORT_FINISHED)
        outcome = "started" if code == Code.IMPORT_STARTED else row["status"]
        events.append(LiveEvent(
            event_id=row["id"], occurred_at=row["created_at"], ingested_at=now,
            code=code, environment=environment, actor_role="worker" if worker else None,
            outcome=outcome, level={"partial": "warn", "error": "error"}.get(outcome, "info"),
            request_id=safe_uuid(row["trace_id"]),
            job_id=f"import:{row['job_id']}" if row["job_id"] else None,
            duration_ms=row["duration_ms"],
        ))
    try:
        samples = await conn.fetch("""
            SELECT code, event_id, occurred_at, request_id, job_id
            FROM live_log_samples
            WHERE occurred_at > $1 AND occurred_at <= $2 AND code = ANY($3::text[])
            ORDER BY occurred_at DESC, event_id DESC LIMIT $4
        """, start, now, sample_codes, LIMIT + 1)
    except (asyncpg.PostgresError, asyncpg.InterfaceError):
        for source in ("frontend", "push"):
            if source in sources:
                sources[source] = "unavailable"
        samples = []
    for row in samples:
        code = Code(row["code"])
        browser = code == Code.PAGE_RENDERED
        events.append(LiveEvent(
            event_id=row["event_id"], occurred_at=row["occurred_at"], ingested_at=now,
            code=code, environment=environment, outcome="reported" if browser else "success",
            request_id=row["request_id"], job_id=f"push:{row['job_id']}" if row["job_id"] else None,
            actor_role=None if browser else "worker",
        ))
    visible = [event for event in events if event.visible_to("pirivoice", environment, kinds)]
    if "activity" in kinds and settings.OPS_ACTIVITY_CAPTURE_ENABLED:
        try:
            activity = await read_live_activity(conn, activity_start or start, now, environment, LIMIT + 1)
            visible.extend(LiveEvent.model_validate(item) for item in activity)
            sources["api"] = "ready"
        except (asyncpg.PostgresError, asyncpg.InterfaceError):
            sources["api"] = "unavailable"
    if "platform" in kinds:
        infrastructure, coverage = await read_platform(conn, start, now, environment, LIMIT)
        visible.extend(infrastructure)
        sources.update(coverage)
    visible.sort(key=lambda event: (event.occurred_at, event.event_id))
    return visible[-LIMIT:], sources, max(0, len(visible) - LIMIT)


async def record_sample(pool, code: Code, *, request_id: UUID | None, job_id: int | None = None):
    if not settings.LIVE_LOGS_ENABLED or settings.LIVE_LOGS_ENVIRONMENT is None:
        return
    try:
        # One sample per source per 250 ms, at most five minutes of slots per source.
        async with asyncio.timeout(0.25), pool.acquire() as conn:
            await conn.execute("""
                WITH tick AS (
                    SELECT clock_timestamp() AS now
                ), bucket AS (
                    SELECT now, floor(extract(epoch FROM now) * 4)::bigint AS n FROM tick
                )
                INSERT INTO live_log_samples (code, slot, event_id, occurred_at, request_id, job_id)
                SELECT $1, n % 1200, gen_random_uuid(), now, $2, $3 FROM bucket
                ON CONFLICT (code, slot) DO UPDATE
                SET event_id = EXCLUDED.event_id, occurred_at = EXCLUDED.occurred_at,
                    request_id = EXCLUDED.request_id, job_id = EXCLUDED.job_id
                WHERE live_log_samples.occurred_at <= EXCLUDED.occurred_at - interval '5 minutes' + interval '0.25 seconds'
            """, code.value, request_id, job_id)
    except DB_FAILURES:
        logger.debug("Live Log sample unavailable", extra={"event_code": code.value})


async def record_push_acceptance(pool, job_id: int):
    await record_sample(pool, Code.PUSH_ACCEPTED, job_id=job_id,
                        request_id=safe_uuid(get_audit_context().get("trace_id")))


DB_FAILURES = (TimeoutError, OSError, asyncpg.PostgresError, asyncpg.InterfaceError)
