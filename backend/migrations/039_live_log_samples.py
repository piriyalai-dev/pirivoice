"""Bounded observational samples used by the optional PIRIvoice Live Logs tab."""

from core.live_log_schema import LIVE_LOG_SAMPLE_DDL

VERSION = "039_live_log_samples"
DESCRIPTION = "Add bounded PIRIvoice Live Log samples"


async def upgrade(conn):
    await conn.execute(LIVE_LOG_SAMPLE_DDL)
