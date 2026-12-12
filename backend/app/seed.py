"""Demo dataset: one site, four users, three days of history.

Same records the app used to ship inside its device database, so the screens show
something real on first launch.
"""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import (
    Attendance,
    Checklist,
    ChecklistTemplate,
    DPR,
    Defect,
    DeviceToken,
    Handover,
    Notification,
    Site,
    User,
    VehicleReceipt,
)
from .security import hash_password

PASSWORD = "demo1234"
SITE_ID = "site-sky-b"
SITE_TZ = "Asia/Kolkata"


def iso(days_ago: int, hour: int, minute: int = 0) -> str:
    tz = ZoneInfo(SITE_TZ)
    moment = datetime.now(tz) - timedelta(days=days_ago)
    moment = moment.replace(hour=hour, minute=minute, second=0, microsecond=0)
    return moment.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def clear(db: Session) -> None:
    for model in (
        DeviceToken,
        Notification,
        Defect,
        Checklist,
        Handover,
        VehicleReceipt,
        DPR,
        Attendance,
        ChecklistTemplate,
        User,
        Site,
    ):
        db.query(model).delete()
    db.commit()


def seed(db: Session) -> None:
    clear(db)

    site = Site(
        id=SITE_ID,
        name="Skyline Tower — Block B",
        code="SKY-B",
        latitude=30.704649,
        longitude=76.717873,
        radius_m=250,
        timezone=SITE_TZ,
    )
    db.add(site)

    password_hash = hash_password(PASSWORD)
    users = [
        User(
            id="u-admin",
            name="Simarjit Singh",
            phone="9999900000",
            role="admin",
            site_id=SITE_ID,
            active=True,
            password_hash=password_hash,
        ),
        User(
            id="u-ravi",
            name="Ravi Kumar",
            phone="9876543210",
            role="supervisor",
            site_id=SITE_ID,
            active=True,
            password_hash=password_hash,
        ),
        User(
            id="u-aman",
            name="Aman Singh",
            phone="9876543211",
            role="engineer",
            site_id=SITE_ID,
            active=True,
            password_hash=password_hash,
        ),
        User(
            id="u-harpreet",
            name="Harpreet Kaur",
            phone="9876543212",
            role="staff",
            site_id=SITE_ID,
            active=True,
            password_hash=password_hash,
        ),
    ]
    db.add_all(users)
    db.flush()

    for days in (1, 2, 3):
        date = (datetime.now(ZoneInfo(SITE_TZ)) - timedelta(days=days)).date().isoformat()
        for user in [u for u in users if u.role != "admin"]:
            out_minute = 20 if user.id == "u-aman" else 12
            db.add(
                Attendance(
                    id=f"att-{days}-{user.id}",
                    user_id=user.id,
                    site_id=SITE_ID,
                    work_date=date,
                    check_in_at=iso(days, 7, 58),
                    check_out_at=iso(days, 18, out_minute),
                    check_in_coords={
                        "latitude": site.latitude + 0.0004,
                        "longitude": site.longitude - 0.0003,
                        "accuracy": 12,
                        "mocked": False,
                    },
                    check_out_coords={
                        "latitude": site.latitude + 0.0002,
                        "longitude": site.longitude - 0.0001,
                        "accuracy": 18,
                        "mocked": False,
                    },
                    distance_m=58,
                    source="online",
                    status="closed",
                    override_reason=None,
                    client_uuid=f"seed-{days}-{user.id}",
                )
            )
            work_done = (
                "Block B: column shuttering completed for grid C1–C6. Steel reinforcement tied for "
                "8 columns. Slab reinforcement layout started on level 3."
                if days == 1
                else "Level 3 slab: reinforcement binding continued. Electrical conduits laid in slab "
                "area 2. Concrete pump line shifted to the north face."
            )
            db.add(
                DPR(
                    id=f"dpr-{days}-{user.id}",
                    user_id=user.id,
                    site_id=SITE_ID,
                    work_date=date,
                    work_done=work_done,
                    manpower={"Mason": 6, "Helper": 12, "Steel fixer": 8, "Carpenter": 4},
                    material_used="TMT bars 1.6 MT, binding wire 12 kg, plywood 18 sheets",
                    issues=(
                        "Cement bags from the morning lot were damp on arrival." if days == 1 else ""
                    ),
                    weather="Clear",
                    photos=[],
                    submitted_at=iso(days, 18, 10),
                    status="approved" if days == 1 else "submitted",
                    revision_no=1,
                    client_uuid=f"seed-dpr-{days}-{user.id}",
                )
            )

    concrete_items = [
        "Formwork cleaned, oiled and free from gaps",
        "Reinforcement spacing, cover blocks and laps verified",
        "Insert / sleeve positions checked against drawing",
        "Shuttering supports and props tightened",
        "Concrete grade and slump test record available",
        "Vibrator available and working on site",
        "Power supply / generator backup arranged",
        "Pour sequence and construction joint marked",
        "Curing arrangement ready (water / compound)",
        "Safety barricading and access route in place",
    ]
    shuttering_items = [
        "Centre line and levels transferred to the slab",
        "Props plumb and base plates supported",
        "Reinforcement as per approved bar bending schedule",
        "Cover blocks placed at required spacing",
        "Opening and cutout sizes verified",
        "Debris cleared before inspection",
    ]
    safety_items = [
        "Edge protection and guard rails installed",
        "Safety harnesses available and used",
        "Scaffolding tagged and inspected",
        "First aid box stocked",
        "Fire extinguishers within expiry",
        "Housekeeping and waste segregation done",
    ]

    templates = [
        ("tpl-concrete", "Concrete pour checklist", "quality", concrete_items),
        ("tpl-shuttering", "Shuttering & reinforcement", "quality", shuttering_items),
        ("tpl-safety", "Safety inspection", "safety", safety_items),
    ]
    for template_id, name, kind, items in templates:
        db.add(
            ChecklistTemplate(
                id=template_id,
                name=name,
                type=kind,
                items=[{"seq": i + 1, "description": text} for i, text in enumerate(items)],
            )
        )

    db.add_all(
        [
            VehicleReceipt(
                id="rcp-1",
                site_id=SITE_ID,
                vehicle_no="PB 65 AK 4021",
                challan_no="CH-10482",
                lr_no="LR-90412",
                supplier="Ambuja Cement — Mohali depot",
                material="OPC 53 grade cement",
                qty=320,
                uom="Bags",
                invoice_no="INV-2026-8841",
                gate="Gate 2",
                received_at=iso(1, 9, 20),
                received_by="u-ravi",
                photos=[],
                status="active",
                client_uuid="seed-rcp-1",
            ),
            VehicleReceipt(
                id="rcp-2",
                site_id=SITE_ID,
                vehicle_no="PB 11 CF 9087",
                challan_no="CH-10490",
                lr_no="LR-90577",
                supplier="Jindal Steel — Ludhiana",
                material="TMT bars Fe500D 12mm",
                qty=2.4,
                uom="MT",
                invoice_no="INV-2026-8852",
                gate="Gate 1",
                received_at=iso(0, 8, 45),
                received_by="u-aman",
                photos=[],
                status="active",
                client_uuid="seed-rcp-2",
            ),
        ]
    )

    db.add_all(
        [
            Handover(
                id="hnd-1",
                site_id=SITE_ID,
                from_user_id="u-aman",
                to_party_name="Ravi Kumar",
                to_party_company="Site Execution",
                to_user_id="u-ravi",
                items=[
                    {"id": "hi-1", "material": "OPC 53 grade cement", "qty": 40, "uom": "Bags"},
                    {"id": "hi-2", "material": "Binding wire 18 gauge", "qty": 6, "uom": "Kg"},
                ],
                photos=[],
                status="pending_ack",
                acknowledged_at=None,
                ack_method=None,
                notes="Issued for grid C1–C6 column casting.",
                created_at=iso(0, 11, 15),
                client_uuid="seed-hnd-1",
            ),
            Handover(
                id="hnd-2",
                site_id=SITE_ID,
                from_user_id="u-ravi",
                to_party_name="Harpreet Kaur",
                to_party_company="Site Execution",
                to_user_id="u-harpreet",
                items=[{"id": "hi-3", "material": "Shuttering plywood 12mm", "qty": 18, "uom": "Nos"}],
                photos=[],
                status="acknowledged",
                acknowledged_at=iso(1, 15, 40),
                ack_method="otp",
                notes="Returned from level 2 after de-shuttering.",
                created_at=iso(1, 15, 5),
                client_uuid="seed-hnd-2",
            ),
        ]
    )

    db.add(
        Checklist(
            id="chk-1",
            template_id="tpl-concrete",
            template_name="Concrete pour checklist",
            site_id=SITE_ID,
            location="Block B · Level 3 · Grid C1–C6",
            activity="Column casting",
            assigned_to="u-aman",
            items=[
                {
                    "id": f"ci-{i + 1}",
                    "seq": i + 1,
                    "description": text,
                    "result": "fail" if i + 1 == 4 else "pass",
                    "remark": (
                        "One prop base plate is loose near C4. Re-tightening before pour."
                        if i + 1 == 4
                        else ""
                    ),
                    "photo": None,
                }
                for i, text in enumerate(concrete_items)
            ],
            status="submitted",
            submitted_at=iso(1, 16, 20),
            client_uuid="seed-chk-1",
        )
    )

    db.add_all(
        [
            Defect(
                id="def-1",
                code="DEF-2026-0142",
                site_id=SITE_ID,
                reported_by="u-ravi",
                assigned_to="u-aman",
                material="OPC 53 grade cement",
                description=(
                    "Six cement bags from challan CH-10482 were damp and partially set on arrival. "
                    "Cannot be used for structural work."
                ),
                severity="high",
                category="Material defect",
                location="Block B · Gate 2 store",
                supplier="Ambuja Cement — Mohali depot",
                due_date=iso(-1, 18, 0),
                status="assigned",
                photos=[],
                events=[
                    {
                        "id": "de-1",
                        "fromStatus": None,
                        "toStatus": "open",
                        "actorId": "u-ravi",
                        "note": "Reported from site.",
                        "at": iso(1, 9, 45),
                    },
                    {
                        "id": "de-2",
                        "fromStatus": "open",
                        "toStatus": "assigned",
                        "actorId": "u-admin",
                        "note": "Assigned to site engineer for replacement with supplier.",
                        "at": iso(1, 10, 30),
                    },
                ],
                created_at=iso(1, 9, 45),
                client_uuid="seed-def-1",
            ),
            Defect(
                id="def-2",
                code="DEF-2026-0141",
                site_id=SITE_ID,
                reported_by="u-aman",
                assigned_to=None,
                material="TMT bars Fe500D 12mm",
                description=(
                    "Two bundles delivered on challan CH-10490 show surface rust and one bundle has "
                    "bent bars."
                ),
                severity="medium",
                category="Material defect",
                location="Block B · Level 3 slab",
                supplier="Jindal Steel — Ludhiana",
                due_date=None,
                status="open",
                photos=[],
                events=[
                    {
                        "id": "de-3",
                        "fromStatus": None,
                        "toStatus": "open",
                        "actorId": "u-aman",
                        "note": "Reported from site.",
                        "at": iso(0, 8, 55),
                    }
                ],
                created_at=iso(0, 8, 55),
                client_uuid="seed-def-2",
            ),
            Defect(
                id="def-3",
                code="DEF-2026-0139",
                site_id=SITE_ID,
                reported_by="u-harpreet",
                assigned_to="u-ravi",
                material="Shuttering plywood 12mm",
                description=(
                    "Plywood sheets delaminated after second use; surface finish affected on level 2."
                ),
                severity="low",
                category="Workmanship",
                location="Block B · Level 2",
                supplier="Local vendor",
                due_date=None,
                status="resolved",
                photos=[],
                events=[
                    {
                        "id": "de-4",
                        "fromStatus": None,
                        "toStatus": "open",
                        "actorId": "u-harpreet",
                        "note": "Reported from site.",
                        "at": iso(3, 14, 10),
                    },
                    {
                        "id": "de-5",
                        "fromStatus": "open",
                        "toStatus": "assigned",
                        "actorId": "u-admin",
                        "note": "Assigned to supervisor.",
                        "at": iso(3, 15, 0),
                    },
                    {
                        "id": "de-6",
                        "fromStatus": "assigned",
                        "toStatus": "resolved",
                        "actorId": "u-ravi",
                        "note": "Sheets replaced from the new lot. Balance stock returned to vendor.",
                        "at": iso(2, 17, 30),
                    },
                ],
                created_at=iso(3, 14, 10),
                client_uuid="seed-def-3",
            ),
        ]
    )

    db.add_all(
        [
            Notification(
                id="ntf-1",
                user_id="u-ravi",
                type="dpr_reminder",
                title="DPR not submitted",
                body="Submit today’s progress report to check out from Skyline Tower — Block B.",
                read_at=None,
                created_at=iso(0, 18, 30),
            ),
            Notification(
                id="ntf-2",
                user_id="u-ravi",
                type="handover_pending",
                title="Handover awaiting your acknowledgement",
                body="Aman Singh issued 40 bags of cement to you.",
                read_at=None,
                created_at=iso(0, 11, 15),
            ),
        ]
    )

    db.commit()


def ensure_seeded(db: Session) -> None:
    if db.scalar(select(func.count()).select_from(User)) == 0:
        seed(db)
