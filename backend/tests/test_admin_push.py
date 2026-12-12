"""Admin CRUD, device-token registration, Expo push payloads, storage abstraction."""

import contextlib
import io
import json

import app.push as push_mod
from app.db import SessionLocal
from app.storage import local_path, presigned_url, save_file, using_s3
from conftest import ADMIN, STAFF, SUPERVISOR, login


def test_admin_endpoints_require_admin(client):
    staff = login(client, STAFF)
    assert client.get("/v1/admin/sites", headers=staff).status_code == 403
    assert client.get("/v1/admin/users", headers=staff).status_code == 403


def test_create_site_and_duplicate_code(client):
    admin = login(client, ADMIN)
    body = {
        "name": "Metro Depot — Phase 2",
        "code": "METRO-2",
        "latitude": 30.72,
        "longitude": 76.77,
        "radiusM": 300,
        "timezone": "Asia/Kolkata",
    }
    created = client.post("/v1/admin/sites", json=body, headers=admin)
    assert created.status_code == 201
    assert created.json()["code"] == "METRO-2"

    dup = client.post("/v1/admin/sites", json=body, headers=admin)
    assert dup.status_code == 409

    bad = client.post("/v1/admin/sites", json={**body, "code": "X-1", "radiusM": 5}, headers=admin)
    assert bad.status_code == 422

    sites = client.get("/v1/admin/sites", headers=admin).json()
    assert any(s["code"] == "METRO-2" for s in sites)


def test_create_user_login_and_deactivate(client):
    admin = login(client, ADMIN)
    created = client.post(
        "/v1/admin/users",
        json={
            "name": "Gurpreet Singh",
            "phone": "9812345670",
            "password": "site1234",
            "role": "supervisor",
        },
        headers=admin,
    )
    assert created.status_code == 201
    assert created.json()["siteId"] == "site-sky-b"

    # Weak password rejected.
    weak = client.post(
        "/v1/admin/users",
        json={"name": "X", "phone": "9812345671", "password": "123", "role": "staff"},
        headers=admin,
    )
    assert weak.status_code == 422

    # Duplicate phone rejected.
    dup = client.post(
        "/v1/admin/users",
        json={"name": "Y", "phone": "9812345670", "password": "site1234", "role": "staff"},
        headers=admin,
    )
    assert dup.status_code == 409

    # The new user can log in.
    res = client.post("/v1/auth/login", json={"phone": "9812345670", "password": "site1234"})
    assert res.status_code == 200

    # Admin cannot deactivate themselves, but can deactivate the new user.
    admin_user = client.post("/v1/auth/login", json={"phone": ADMIN, "password": "demo1234"}).json()["user"]
    assert (
        client.post(f"/v1/admin/users/{admin_user['id']}/deactivate", headers=admin).status_code
        == 422
    )
    out = client.post(f"/v1/admin/users/{created.json()['id']}/deactivate", headers=admin)
    assert out.status_code == 200 and out.json()["active"] is False
    assert (
        client.post("/v1/auth/login", json={"phone": "9812345670", "password": "site1234"}).status_code
        == 403
    )


def test_create_template(client):
    admin = login(client, ADMIN)
    created = client.post(
        "/v1/admin/templates",
        json={
            "name": "Slab pour checklist",
            "type": "quality",
            "items": ["Reinforcement checked", "Cover blocks placed", "Pour card signed"],
        },
        headers=admin,
    )
    assert created.status_code == 201
    body = created.json()
    assert [i["seq"] for i in body["items"]] == [1, 2, 3]
    assert body["items"][1]["description"] == "Cover blocks placed"

    # And it shows up for the site team in the next snapshot.
    staff = login(client, STAFF)
    snap = client.get("/v1/snapshot", headers=staff).json()
    assert any(t["name"] == "Slab pour checklist" for t in snap["templates"])


def test_device_token_register_and_unregister(client):
    ravi = login(client, SUPERVISOR)
    token = "ExponentPushToken[abc123]"
    res = client.post(
        "/v1/devices/token",
        json={"token": token, "platform": "android"},
        headers=ravi,
    )
    assert res.status_code == 204
    # Re-registering the same token is idempotent (upsert).
    assert (
        client.post(
            "/v1/devices/token",
            json={"token": token, "platform": "android"},
            headers=ravi,
        ).status_code
        == 204
    )
    assert (
        client.request(
            "DELETE",
            "/v1/devices/token",
            json={"token": token, "platform": "android"},
            headers=ravi,
        ).status_code
        == 204
    )


def test_expo_push_messages_and_send(client, monkeypatch):
    messages = push_mod.build_expo_messages(
        ["ExponentPushToken[ok]", "not-a-token", "ExpoPushToken[also-ok]"],
        "DPR submitted",
        "Ravi submitted the DPR.",
        {"type": "dpr_submitted"},
    )
    assert [m["to"] for m in messages] == ["ExponentPushToken[ok]", "ExpoPushToken[also-ok]"]
    assert messages[0]["title"] == "DPR submitted"
    assert messages[0]["data"] == {"type": "dpr_submitted"}

    ravi = login(client, SUPERVISOR)
    client.post(
        "/v1/devices/token",
        json={"token": "ExponentPushToken[device-1]", "platform": "ios"},
        headers=ravi,
    )

    captured = {}

    class FakeResponse(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    def fake_urlopen(req, timeout=None):
        captured["url"] = req.full_url
        captured["payload"] = json.loads(req.data.decode())
        return FakeResponse(b'{"data":[]}')

    monkeypatch.setattr(push_mod.urllib.request, "urlopen", fake_urlopen)
    with SessionLocal() as db:
        sent = push_mod.send_push(db, "u-ravi", "DPR submitted", "Body text", {"type": "dpr_submitted"})
    assert sent == 1
    assert captured["url"].endswith("/api/v2/push/send")
    assert captured["payload"][0]["to"] == "ExponentPushToken[device-1]"

    # No registered device → no network call, zero sent.
    with SessionLocal() as db:
        assert push_mod.send_push(db, "u-harpreet", "T", "B") == 0


def test_local_storage_roundtrip():
    assert using_s3() is False
    assert presigned_url("anything.jpg") is None
    save_file("roundtrip-test.jpg", b"\xff\xd8\xff data", "image/jpeg")
    path = local_path("roundtrip-test.jpg")
    assert path is not None and path.read_bytes().startswith(b"\xff\xd8\xff")
    assert local_path("missing-file.jpg") is None
    assert local_path("../escape.jpg") is None
