"""
Regression: migration 034 — บังคับผู้ใช้ที่ยัง active ตั้งรหัสของตัวเอง

- ต้อง set must_change_password = TRUE เฉพาะแถวที่ `deleted_at IS NULL`
- บัญชีที่ถูกลบ (soft delete) ต้องไม่ถูกแตะ — ไม่มีทางกลับมาใช้งานอีก
"""
import importlib.util
import pathlib
import random

import pytest


def _load_migration():
    path = (
        pathlib.Path(__file__).resolve().parent.parent
        / "migrations"
        / "034_force_password_change.py"
    )
    spec = importlib.util.spec_from_file_location("migration_034", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.mark.asyncio
async def test_migration_sets_flag_for_active_users_only(db_pool):
    async with db_pool.acquire() as conn:
        active_id = await conn.fetchval(
            """
            INSERT INTO users (username, password_hash, full_name, must_change_password)
            VALUES ($1, 'x', 'active user', FALSE)
            RETURNING id
            """,
            f"M{random.randint(100000, 999999)}",
        )
        deleted_id = await conn.fetchval(
            """
            INSERT INTO users (username, password_hash, full_name, must_change_password,
                               deleted_at)
            VALUES ($1, 'x', 'deleted user', FALSE, NOW())
            RETURNING id
            """,
            f"M{random.randint(100000, 999999)}",
        )

        await _load_migration().upgrade(conn)

        active_flag = await conn.fetchval(
            "SELECT must_change_password FROM users WHERE id = $1", active_id
        )
        deleted_flag = await conn.fetchval(
            "SELECT must_change_password FROM users WHERE id = $1", deleted_id
        )

    assert active_flag is True
    assert deleted_flag is False
