"""
PIRI Boards — Reactions & Share Integration Tests
=================================================
ทดสอบระบบความรู้สึก (5 semantic keys: like/love/haha/wow/sad) บนบอร์ดและคอมเมนต์
รวมถึงการนับยอดแชร์ (share_count) และ deep-DB verification ผ่าน db_pool
"""
import random

import pytest
import pytest_asyncio

from services import auth_service, dashboard_service


@pytest_asyncio.fixture
async def reaction_world(db_pool):
    room_code = f"ร.{random.randint(10, 99)}"
    async with db_pool.acquire() as conn:
        room_id = await conn.fetchval(
            "INSERT INTO rooms (room_code, room_name, level) VALUES ($1,$2,'ม.4') RETURNING id",
            room_code, room_code,
        )

    users = {}
    for label, role in [("u1", "student"), ("u2", "student"), ("council", "council_member")]:
        sid = f"R{random.randint(1000, 9999)}{label[:2].upper()}"
        uid = await auth_service.register_user(
            db_pool, sid, "1234", f"{label} ทดสอบ", sid, room_code, 1, role,
        )
        users[label] = {
            "user_id": uid,
            "token": auth_service.create_access_token(uid),
            "room_id": room_id,
        }
    return users


def _create_suggestion(client, token, title="ไอเดียทดสอบระบบถูกใจ"):
    res = client.post(
        "/api/boards/suggestions",
        json={"title": title, "description": "รายละเอียดไอเดีย", "is_anonymous": False},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201, res.text
    return res.json()["id"]


@pytest.mark.asyncio
async def test_board_reaction_lifecycle_and_db(client, db_pool, reaction_world):
    t1 = reaction_world["u1"]["token"]
    t2 = reaction_world["u2"]["token"]
    u1_id = reaction_world["u1"]["user_id"]
    board_id = _create_suggestion(client, t1)

    # 1) u1 กด 'like'
    r1 = client.post(
        f"/api/boards/{board_id}/reaction",
        json={"reaction_type": "like"},
        headers={"Authorization": f"Bearer {t1}"},
    )
    assert r1.status_code == 200, r1.text
    assert r1.json() == {
        "target_type": "board",
        "target_id": board_id,
        "my_reaction": "like",
        "reaction_count": 1,
        "reaction_counts": {"like": 1},
    }

    # 2) u2 กด 'love' → ยอดรวม 2, แยกชนิด 1/1
    r2 = client.post(
        f"/api/boards/{board_id}/reaction",
        json={"reaction_type": "love"},
        headers={"Authorization": f"Bearer {t2}"},
    )
    assert r2.status_code == 200
    assert r2.json()["reaction_count"] == 2
    assert r2.json()["reaction_counts"] == {"like": 1, "love": 1}

    # 3) u1 เปลี่ยนจาก 'like' → 'haha' (ต้องอัปเดตแถวเดิม ไม่เพิ่มแถวซ้ำ)
    r3 = client.post(
        f"/api/boards/{board_id}/reaction",
        json={"reaction_type": "haha"},
        headers={"Authorization": f"Bearer {t1}"},
    )
    assert r3.status_code == 200
    assert r3.json()["my_reaction"] == "haha"
    assert r3.json()["reaction_count"] == 2
    assert r3.json()["reaction_counts"] == {"haha": 1, "love": 1}

    # 4) ตรวจ feed (list) และ detail ของ u1
    feed = client.get("/api/boards", headers={"Authorization": f"Bearer {t1}"}).json()
    item = next(b for b in feed["items"] if b["id"] == board_id)
    assert item["reaction_count"] == 2
    assert item["my_reaction"] == "haha"
    assert item["reaction_counts"] == {"haha": 1, "love": 1}

    detail = client.get(f"/api/boards/{board_id}", headers={"Authorization": f"Bearer {t1}"}).json()
    assert detail["reaction_count"] == 2
    assert detail["my_reaction"] == "haha"

    # 5) u1 กด 'haha' ซ้ำ → ยกเลิก (soft delete)
    r4 = client.post(
        f"/api/boards/{board_id}/reaction",
        json={"reaction_type": "haha"},
        headers={"Authorization": f"Bearer {t1}"},
    )
    assert r4.status_code == 200
    assert r4.json()["my_reaction"] is None
    assert r4.json()["reaction_count"] == 1
    assert r4.json()["reaction_counts"] == {"love": 1}

    # Deep DB verification: u1 มีแถวที่ deleted_at IS NOT NULL + audit_logs บันทึกครบ
    async with db_pool.acquire() as conn:
        active_cnt = await conn.fetchval(
            """
            SELECT COUNT(*) FROM piri_board_reactions
            WHERE target_type = 'board' AND target_id = $1 AND user_id = $2 AND deleted_at IS NULL
            """,
            board_id, u1_id,
        )
        deleted_cnt = await conn.fetchval(
            """
            SELECT COUNT(*) FROM piri_board_reactions
            WHERE target_type = 'board' AND target_id = $1 AND user_id = $2 AND deleted_at IS NOT NULL
            """,
            board_id, u1_id,
        )
        audits = await conn.fetch(
            """
            SELECT action FROM audit_logs
            WHERE entity_type = 'piri_board' AND entity_id = $1 AND user_id = $2
              AND action IN ('REACT_BOARD', 'UNREACT_BOARD')
            ORDER BY id ASC
            """,
            str(board_id), u1_id,
        )
    assert active_cnt == 0
    assert deleted_cnt == 1
    assert [a["action"] for a in audits] == ["REACT_BOARD", "REACT_BOARD", "UNREACT_BOARD"]

    # 6) u1 กลับมากด 'wow' ใหม่ได้หลัง soft delete
    r5 = client.post(
        f"/api/boards/{board_id}/reaction",
        json={"reaction_type": "wow"},
        headers={"Authorization": f"Bearer {t1}"},
    )
    assert r5.status_code == 200
    assert r5.json()["my_reaction"] == "wow"
    assert r5.json()["reaction_count"] == 2


@pytest.mark.asyncio
async def test_comment_reaction_and_detail(client, db_pool, reaction_world):
    t1 = reaction_world["u1"]["token"]
    t2 = reaction_world["u2"]["token"]
    board_id = _create_suggestion(client, t1)

    c_res = client.post(
        f"/api/boards/{board_id}/comments",
        json={"body": "เห็นด้วยเลยครับ"},
        headers={"Authorization": f"Bearer {t2}"},
    )
    assert c_res.status_code == 200, c_res.text
    comment_id = c_res.json()["id"]

    # กด reaction บนคอมเมนต์
    rx = client.post(
        f"/api/boards/{board_id}/comments/{comment_id}/reaction",
        json={"reaction_type": "sad"},
        headers={"Authorization": f"Bearer {t1}"},
    )
    assert rx.status_code == 200
    assert rx.json()["target_type"] == "comment"
    assert rx.json()["my_reaction"] == "sad"
    assert rx.json()["reaction_count"] == 1

    detail = client.get(f"/api/boards/{board_id}", headers={"Authorization": f"Bearer {t1}"}).json()
    c_item = detail["comments"][0]
    assert c_item["reaction_count"] == 1
    assert c_item["my_reaction"] == "sad"
    assert c_item["reaction_counts"] == {"sad": 1}


@pytest.mark.asyncio
async def test_reaction_validation_and_share(client, db_pool, reaction_world):
    t1 = reaction_world["u1"]["token"]
    board_id = _create_suggestion(client, t1)

    # ห้ามส่งค่าที่ไม่ใช่ semantic key (เช่น emoji ตรง ๆ)
    bad = client.post(
        f"/api/boards/{board_id}/reaction",
        json={"reaction_type": "👍"},
        headers={"Authorization": f"Bearer {t1}"},
    )
    assert bad.status_code == 422

    # แชร์บอร์ด → share_count เพิ่มจริงใน DB
    s1 = client.post(f"/api/boards/{board_id}/share", headers={"Authorization": f"Bearer {t1}"})
    assert s1.status_code == 200
    assert s1.json() == {"board_id": board_id, "share_count": 1}

    async with db_pool.acquire() as conn:
        sc = await conn.fetchval("SELECT share_count FROM piri_boards WHERE id = $1", board_id)
    assert sc == 1


@pytest.mark.parametrize("action", ["REACT_BOARD", "UNREACT_BOARD", "REACT_COMMENT", "UNREACT_COMMENT"])
def test_reaction_action_labels_registered(action):
    assert dashboard_service.ACTION_LABELS.get(action), f"{action} ไม่มีป้ายใน ACTION_LABELS"


@pytest.mark.asyncio
async def test_public_board_read_and_og_share(client, db_pool, reaction_world):
    t1 = reaction_world["u1"]["token"]
    board_id = _create_suggestion(client, t1, title='หัวข้อ <script>alert(1)</script> ทดสอบ')

    # กดถูกใจ 1 ครั้ง
    client.post(
        f"/api/boards/{board_id}/reaction",
        json={"reaction_type": "love"},
        headers={"Authorization": f"Bearer {t1}"},
    )

    # 1) Guest เปิดอ่านผ่าน public endpoint โดยไม่ส่ง token → 200, view_count=0, reaction_count=1
    pub = client.get(f"/api/v1/public/boards/{board_id}")
    assert pub.status_code == 200, pub.text
    data = pub.json()
    assert data["view_count"] == 0
    assert data["reaction_count"] == 1
    assert data["my_reaction"] is None
    assert data["cover_editable"] is False

    # 2) ผู้ใช้ที่ล็อกอินเปิดดู → view_count เพิ่มเป็น 1 ทันทีใน response
    auth_detail = client.get(f"/api/boards/{board_id}", headers={"Authorization": f"Bearer {t1}"})
    assert auth_detail.status_code == 200
    assert auth_detail.json()["view_count"] == 1

    # 3) หน้า Open Graph Share → HTML มี og:title และ escape XSS แล้ว
    og = client.get(f"/api/v1/public/boards/{board_id}/share")
    assert og.status_code == 200
    assert "text/html" in og.headers["content-type"]
    assert "og:title" in og.text
    assert "<script>alert(1)</script>" not in og.text
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in og.text

    # 4) บอร์ดไม่มีอยู่ → 404 ทั้งสอง endpoint
    assert client.get("/api/v1/public/boards/999999").status_code == 404
    assert client.get("/api/v1/public/boards/999999/share").status_code == 404
