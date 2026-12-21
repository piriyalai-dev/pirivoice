"""Opt-in projections from committed monitor observations; no Docker or raw logs."""
from uuid import NAMESPACE_URL, uuid5

import asyncpg

from models.live_log_schemas import Code, LiveEvent

SOURCES = {
    "backup": """
        SELECT id, ts, status FROM monitor_backup_reports
        WHERE ts > $1 AND ts <= $2 AND status IN ('success', 'failed') AND job = $4
        ORDER BY ts DESC, id DESC LIMIT $3
    """,
    "docker": """
        SELECT id, ts, 'failed' AS status FROM monitor_events
        WHERE ts > $1 AND ts <= $2 AND kind = 'oom_kill'
        ORDER BY ts DESC, id DESC LIMIT $3
    """,
}


async def read_platform(conn, after, now, environment, limit):
    events = []
    statuses = {}
    for source, sql in SOURCES.items():
        try:
            args = (after, now, limit + 1, f"backup-{environment}") if source == "backup" else (after, now, limit + 1)
            rows = await conn.fetch(sql, *args, timeout=0.5)
            statuses[source] = "ready"
        except (TimeoutError, asyncpg.PostgresError, asyncpg.InterfaceError):
            statuses[source] = "unavailable"
            continue
        for row in rows:
            success = row["status"] == "success"
            code = Code.DOCKER_OOM if source == "docker" else (
                Code.BACKUP_OK if success else Code.BACKUP_FAILED
            )
            events.append(LiveEvent(
                code=code, event_id=uuid5(NAMESPACE_URL, f"piri-monitor:{source}:{row['id']}"),
                environment=environment, occurred_at=row["ts"], ingested_at=now,
                level="info" if success else "error", outcome="success" if success else "error",
                actor_role="system",
            ))
    return events, statuses
