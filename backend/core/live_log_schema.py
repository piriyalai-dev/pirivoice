"""Bounded samples for events whose only reliable observation is outside audit."""

LIVE_LOG_SAMPLE_DDL = """
CREATE TABLE IF NOT EXISTS live_log_samples (
    code TEXT NOT NULL CHECK (code IN ('pirivoice.page.viewed', 'pirivoice.push.accepted')),
    slot SMALLINT NOT NULL CHECK (slot BETWEEN 0 AND 1199),
    event_id UUID NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    request_id UUID,
    job_id BIGINT,
    PRIMARY KEY (code, slot)
)
"""
