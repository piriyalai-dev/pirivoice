import re
from uuid import uuid4

from fastapi.routing import APIRoute

from core.activity import activity_scope, activity_snapshot, note_activity, record_audit_activity, sanitize_activity
from main import app
from services.ops_activity import action_label, capture_request
from services.ops_activity_labels import AUDIT_ACTIONS, ROUTES, audit_label, route_label


def _app_routes():
    routes = set()
    for route in app.routes:
        if not isinstance(route, APIRoute) or not route.path.startswith("/api/"):
            continue
        if route.path.startswith("/api/ops/"):
            continue
        for method in route.methods:
            if method in ("HEAD", "OPTIONS"):
                continue
            routes.add((method, route.path))
    return routes


def test_every_api_route_has_specific_thai_activity_label():
    routes = _app_routes()
    assert routes
    missing = sorted(f"{method} {path}" for method, path in routes if f"{method} {path}" not in ROUTES)
    assert missing == []
    for method, path in routes:
        key = f"{method} {path}"
        params = {name: "9" for name in re.findall(r"\{(\w+)\}", path)}
        label = route_label(key, params)
        assert label, key
        assert "{" not in label and "}" not in label, (key, label)
        assert "· ระบบ" not in label
        assert re.search(r"[ก-๙]", label), (key, label)
        template_params = set(re.findall(r"\{(\w+)\}", ROUTES[key]))
        assert template_params <= set(params), (key, template_params)


def test_audit_templates_render_without_placeholders():
    for action in AUDIT_ACTIONS:
        label = audit_label({
            "action": action,
            "entity_type": "issue",
            "entity_id": 12,
            "old": {"title": "ชื่อเดิม"},
            "new": {"title": "ชื่อใหม่", "estimated_days": 7, "count": 3},
        })
        assert label, action
        assert "{" not in label and "}" not in label, (action, label)
        assert "· ระบบ" not in label


def test_note_activity_beats_audit_and_sanitizes():
    with activity_scope():
        record_audit_activity(
            "issue_service", "ACCEPT_ISSUE", "issue", 7,
            old_values={"status": "pending"}, new_values={"estimated_days": 7},
        )
        assert activity_snapshot()["audit"]["action"] == "ACCEPT_ISSUE"
        note_activity('รับเรื่อง "ไฟส่องสว่างห้องน้ำ"\n\tเข้าดูแล   ตั้งเวลา 7 วัน ')
        snapshot = activity_snapshot()
        assert snapshot["explicit"] == 'รับเรื่อง "ไฟส่องสว่างห้องน้ำ" เข้าดูแล ตั้งเวลา 7 วัน'
        assert "\n" not in snapshot["explicit"]
        note_activity("ก" * 1000)
        assert len(activity_snapshot()["explicit"]) == 320
    assert activity_snapshot() is None
    assert sanitize_activity("a\x00b\u200bc") == "a b c"


def test_capture_request_uses_note_path_params_and_audit_fallbacks():
    calls = []

    class Writer:
        write = True

        def record(self, *args):
            calls.append(args)

    def make_request(method, path, route_template, params=None):
        return type("Req", (), {
            "app": type("App", (), {"state": type("State", (), {"ops_activity": Writer()})()})(),
            "url": type("Url", (), {"path": path})(),
            "method": method,
            "scope": {"route": type("Route", (), {"path": route_template})(), "path_params": params or {}},
            "state": type("ReqState", (), {})(),
        })()

    with activity_scope():
        note_activity('รับเรื่อง "ไฟส่องสว่าง" เข้าดูแล')
        capture_request(make_request("POST", "/api/issues/5/accept", "/api/issues/{issue_id}/accept", {"issue_id": 5}), 200)
    assert calls[-1][4] == 'รับเรื่อง "ไฟส่องสว่าง" เข้าดูแล'

    with activity_scope():
        capture_request(make_request("GET", "/api/issues/15", "/api/issues/{issue_id}", {"issue_id": 15}), 200)
    assert calls[-1][4] == "เปิดดูรายละเอียดเรื่อง #15"

    with activity_scope():
        record_audit_activity(
            "issue_service", "ACCEPT_ISSUE", "issue", 7,
            old_values={}, new_values={"estimated_days": 7},
        )
        capture_request(make_request("POST", "/api/issues/7/accept", "/api/issues/{issue_id}/accept", {"issue_id": 7}), 200)
    assert calls[-1][4] == "รับเรื่อง #7 เข้าดูแล"
    assert action_label("api", "POST /api/issues/{issue_id}/accept", 200, calls[-1][4]) == "รับเรื่อง #7 เข้าดูแล"
    assert action_label("api", "POST /api/issues/{issue_id}/accept", 400, calls[-1][4]) == "รับเรื่อง #7 เข้าดูแล · ไม่สำเร็จ"
    assert action_label("page", "home", None) == "เปิดหน้าแรก"
