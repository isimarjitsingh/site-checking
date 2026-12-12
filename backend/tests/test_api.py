"""Regression tests for the audit fixes: gate, idempotency, DPR upsert, defect lifecycle,
receipt void, private media, midnight check-out + admin override."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from app.db import SessionLocal
from app.models import Attendance, DPR
from app.rules import new_id, now_iso, site_today
from conftest import ADMIN, ENGINEER, SITE_COORDS, STAFF, SUPERVISOR, login

DPR_BODY = {
    "workDone": "Column shuttering completed for grid C1-C6 and steel tied for 8 columns.",
    "manpower": {"Mason": 4, "Helper": 6},
    "materialUsed": "TMT 1.6 MT",
    "issues": "",
    "weather": "Clear",
    "photos": [],
}


def _check_in(client, headers, uuid="cu-1"):
    return client.post(
        "/v1/attendance/check-in",
        json={"coords": SITE_COORDS, "clientUuid": uuid},
        headers=headers,
    )


def test_checkout_blocked_without_dpr_then_allowed(client):
    h = login(client, SUPERVISOR)
    assert _check_in(client, h).status_code == 200

    blocked = client.post("/v1/attendance/check-out", json={"coords": SITE_COORDS}, headers=h)
    assert blocked.status_code == 409
    assert blocked.json()["detail"]["code"] == "DPR_REQUIRED"

    assert client.post("/v1/dprs", json=DPR_BODY, headers=h).status_code == 200
    done = client.post("/v1/attendance/check-out", json={"coords": SITE_COORDS}, headers=h)
    assert done.status_code == 200
    assert done.json()["status"] == "closed"
    assert done.json()["checkOutAt"] is not None


def test_checkin_idempotent_replay(client):
    h = login(client, SUPERVISOR)
    first = _check_in(client, h, uuid="cu-replay")
    second = _check_in(client, h, uuid="cu-replay")
    assert first.status_code == 200 and second.status_code == 200
    assert first.json()["id"] == second.json()["id"]

    snap = client.get("/v1/snapshot", headers=h).json()
    mine = [a for a in snap["attendance"] if a["userId"] == "u-ravi" and a["workDate"] == snap["today"]]
    assert len(mine) == 1


def test_dpr_upsert_bumps_revision(client):
    h = login(client, SUPERVISOR)
    one = client.post("/v1/dprs", json={**DPR_BODY, "clientUuid": "dpr-a"}, headers=h)
    two = client.post(
        "/v1/dprs",
        json={**DPR_BODY, "workDone": "Corrected: shuttering for grid C1-C4 only today.", "clientUuid": "dpr-b"},
        headers=h,
    )
    assert one.status_code == 200 and two.status_code == 200
    assert one.json()["id"] == two.json()["id"]
    assert two.json()["revisionNo"] == 2

    snap = client.get("/v1/snapshot", headers=h).json()
    todays = [d for d in snap["dprs"] if d["workDate"] == snap["today"]]
    assert len(todays) == 1


def test_dpr_review_relocks_checkout(client):
    h = login(client, SUPERVISOR)
    admin = login(client, ADMIN)
    assert _check_in(client, h).status_code == 200
    dpr = client.post("/v1/dprs", json=DPR_BODY, headers=h).json()
    reviewed = client.post(
        f"/v1/dprs/{dpr['id']}/review",
        json={"status": "needs_revision", "note": "Quantities do not match the measurement book."},
        headers=admin,
    )
    assert reviewed.status_code == 200
    blocked = client.post("/v1/attendance/check-out", json={"coords": SITE_COORDS}, headers=h)
    assert blocked.status_code == 409


def test_defect_assign_persists_and_assignee_resolves_with_proof(client):
    ravi = login(client, SUPERVISOR)
    aman = login(client, ENGINEER)
    admin = login(client, ADMIN)

    created = client.post(
        "/v1/defects",
        json={
            "material": "TMT bars Fe500D 12mm",
            "description": "Two bundles show heavy surface rust on arrival at the gate store.",
            "severity": "high",
            "category": "Material defect",
            "location": "Block B · Gate 1",
            "supplier": "Jindal Steel",
            "photos": [],
        },
        headers=ravi,
    )
    assert created.status_code == 200
    defect = created.json()

    assigned = client.post(
        f"/v1/defects/{defect['id']}/status",
        json={"status": "assigned", "note": "Replace with supplier.", "assignedTo": "u-aman"},
        headers=admin,
    )
    assert assigned.status_code == 200
    assert assigned.json()["assignedTo"] == "u-aman"

    # Assignee cannot resolve without a proof photo.
    no_proof = client.post(
        f"/v1/defects/{defect['id']}/status",
        json={"status": "resolved", "note": "Replaced."},
        headers=aman,
    )
    assert no_proof.status_code == 422

    resolved = client.post(
        f"/v1/defects/{defect['id']}/status",
        json={"status": "resolved", "note": "Fresh bundles received.", "photos": ["/v1/media/proof.jpg"]},
        headers=aman,
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "resolved"
    assert "/v1/media/proof.jpg" in resolved.json()["photos"]

    closed = client.post(
        f"/v1/defects/{defect['id']}/status",
        json={"status": "closed", "note": "Verified on site."},
        headers=admin,
    )
    assert closed.status_code == 200

    reopened = client.post(
        f"/v1/defects/{defect['id']}/status",
        json={"status": "open", "note": "Again."},
        headers=admin,
    )
    assert reopened.status_code == 409


def test_receipt_role_gate_and_admin_void(client):
    staff = login(client, STAFF)
    ravi = login(client, SUPERVISOR)
    admin = login(client, ADMIN)
    body = {
        "vehicleNo": "PB 65 AK 4021",
        "challanNo": "CH-999",
        "material": "OPC 53 cement",
        "qty": 100,
        "uom": "Bags",
        "photos": [],
    }
    assert client.post("/v1/receipts", json=body, headers=staff).status_code == 403

    created = client.post("/v1/receipts", json=body, headers=ravi)
    assert created.status_code == 200
    receipt_id = created.json()["id"]

    assert client.post(f"/v1/receipts/{receipt_id}/void", headers=ravi).status_code == 403
    voided = client.post(f"/v1/receipts/{receipt_id}/void", headers=admin)
    assert voided.status_code == 200
    assert voided.json()["status"] == "void"


def test_upload_sniffing_and_private_media(client):
    h = login(client, SUPERVISOR)
    # HTML masquerading as a PNG is rejected by magic-byte sniffing.
    evil = client.post(
        "/v1/uploads",
        files={"file": ("evil.png", b"<html><script>alert(1)</script></html>", "image/png")},
        headers=h,
    )
    assert evil.status_code == 422

    jpeg = b"\xff\xd8\xff\xe0" + b"\x00" * 64
    up = client.post(
        "/v1/uploads",
        files={"file": ("photo.pdf", jpeg, "application/pdf")},
        headers=h,
    )
    assert up.status_code == 200
    url = up.json()["url"]
    assert url.startswith("/v1/media/") and url.endswith(".jpg")

    assert client.get(url).status_code == 401  # private: no token, no file
    got = client.get(url, headers=h)
    assert got.status_code == 200


def test_empty_checklist_rejected(client):
    h = login(client, ENGINEER)
    res = client.post(
        "/v1/checklists",
        json={
            "templateId": "tpl-concrete",
            "templateName": "Concrete pour checklist",
            "location": "Block B",
            "items": [],
        },
        headers=h,
    )
    assert res.status_code == 422


def _seed_open_attendance(user_id: str, work_date: str, with_dpr: bool) -> str:
    with SessionLocal() as db:
        # The seed already has a (closed) row for yesterday — replace it with an open one.
        for model in (Attendance, DPR):
            rows = db.query(model).filter_by(user_id=user_id, work_date=work_date).all()
            for row in rows:
                db.delete(row)
        db.commit()
        record = Attendance(
            id=new_id("att"),
            user_id=user_id,
            site_id="site-sky-b",
            work_date=work_date,
            check_in_at=f"{work_date}T08:00:00.000Z",
            check_out_at=None,
            check_in_coords=SITE_COORDS,
            check_out_coords=None,
            distance_m=42,
            source="online",
            status="open",
            override_reason=None,
            client_uuid=new_id("cu"),
        )
        db.add(record)
        if with_dpr:
            db.add(
                DPR(
                    id=new_id("dpr"),
                    user_id=user_id,
                    site_id="site-sky-b",
                    work_date=work_date,
                    work_done=DPR_BODY["workDone"],
                    manpower={"Mason": 2},
                    material_used="",
                    issues="",
                    weather="Clear",
                    photos=[],
                    submitted_at=f"{work_date}T18:00:00.000Z",
                    status="submitted",
                    revision_no=1,
                    client_uuid=new_id("cu"),
                )
            )
        db.commit()
        return record.id


def test_midnight_checkout_uses_open_record(client):
    h = login(client, SUPERVISOR)
    yesterday = (datetime.now(ZoneInfo("Asia/Kolkata")).date() - timedelta(days=1)).isoformat()
    _seed_open_attendance("u-ravi", yesterday, with_dpr=True)
    res = client.post("/v1/attendance/check-out", json={"coords": SITE_COORDS}, headers=h)
    assert res.status_code == 200
    assert res.json()["workDate"] == yesterday
    assert res.json()["status"] == "closed"


def test_admin_override_checkout(client):
    ravi = login(client, SUPERVISOR)
    admin = login(client, ADMIN)
    yesterday = (datetime.now(ZoneInfo("Asia/Kolkata")).date() - timedelta(days=1)).isoformat()
    att_id = _seed_open_attendance("u-ravi", yesterday, with_dpr=False)

    assert client.post("/v1/attendance/check-out", json={"coords": SITE_COORDS}, headers=ravi).status_code == 409
    assert (
        client.post(
            f"/v1/attendance/{att_id}/override",
            json={"reason": "Phone battery died; DPR verified in register."},
            headers=ravi,
        ).status_code
        == 403
    )
    res = client.post(
        f"/v1/attendance/{att_id}/override",
        json={"reason": "Phone battery died; DPR verified in register."},
        headers=admin,
    )
    assert res.status_code == 200
    assert res.json()["status"] == "admin_corrected"
    assert res.json()["overrideReason"]


def test_outside_geofence_rejected(client):
    h = login(client, SUPERVISOR)
    far = {"latitude": 30.9, "longitude": 76.9, "accuracy": 10, "mocked": False}
    res = client.post("/v1/attendance/check-in", json={"coords": far}, headers=h)
    assert res.status_code == 422
    assert res.json()["detail"]["code"] == "OUTSIDE_GEOFENCE"
