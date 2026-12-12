"""Site Execution API.

One module of routes over the domain in `models.py`. Response shapes match the React
Native client's TypeScript types exactly, so the app talks to this instead of its old
on-device store.
"""

import time
import uuid as uuidlib
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import ALLOW_DEMO_RESET, MAX_UPLOAD_BYTES
from .db import Base, SessionLocal, engine, get_db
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
from .push import send_push
from .storage import local_path, presigned_url, save_file
from .rules import api_error, check_coords, iso_z, new_id, now_iso, parse_iso, site_today, work_date_for
from .schemas import (
    AckIn,
    AttendanceOut,
    CheckInIn,
    CheckOutIn,
    ChecklistIn,
    ChecklistOut,
    DefectIn,
    DefectOut,
    DefectStatusIn,
    DeviceTokenIn,
    DprIn,
    DprOut,
    DprReviewIn,
    HandoverIn,
    HandoverOut,
    LoginIn,
    NotificationOut,
    OverrideIn,
    ReceiptIn,
    ReceiptOut,
    SessionOut,
    SiteIn,
    SiteOut,
    Snapshot,
    TemplateIn,
    UserIn,
    UserOut,
)
from .security import hash_password, issue_token, read_token, verify_password
from .seed import seed

admin_only_statuses = {"assigned", "closed", "rejected"}

# Allowed defect transitions (old -> new). "closed"/"rejected" are terminal.
DEFECT_TRANSITIONS: dict[str, set[str]] = {
    "open": {"assigned", "rejected", "in_progress"},
    "assigned": {"in_progress", "resolved", "open"},
    "in_progress": {"resolved", "assigned"},
    "resolved": {"closed", "in_progress"},
    "closed": set(),
    "rejected": {"open"},
}

SNAPSHOT_LIMIT = 500

_login_attempts: dict[str, deque[float]] = defaultdict(deque)


def _rate_limited(phone: str) -> bool:
    now = time.time()
    hits = _login_attempts[phone]
    while hits and hits[0] < now - 900:
        hits.popleft()
    if len(hits) >= 10:
        return True
    hits.append(now)
    return False


def _ensure_unique_indexes() -> None:
    """For pre-existing SQLite DBs: dedupe then add the unique indexes the models now declare.

    Fresh databases get the constraints via create_all; this only repairs older site.db files.
    """
    if engine.dialect.name != "sqlite":
        return
    with engine.begin() as conn:
        conn.execute(
            text(
                "DELETE FROM attendance WHERE rowid NOT IN "
                "(SELECT MIN(rowid) FROM attendance GROUP BY user_id, work_date)"
            )
        )
        conn.execute(
            text(
                "DELETE FROM dprs WHERE rowid NOT IN "
                "(SELECT MIN(rowid) FROM dprs GROUP BY user_id, site_id, work_date)"
            )
        )
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_user_date "
                "ON attendance(user_id, work_date)"
            )
        )
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_dpr_user_site_date "
                "ON dprs(user_id, site_id, work_date)"
            )
        )


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    _ensure_unique_indexes()
    with SessionLocal() as db:
        from .seed import ensure_seeded

        ensure_seeded(db)
    yield


app = FastAPI(title="Site Execution API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
# NOTE: uploads are NOT served publicly. Files live in UPLOAD_DIR and are served only via the
# authenticated GET /v1/media/{name} endpoint below (records store relative paths).


# ------------------------------- helpers --------------------------------


def current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise api_error(401, "UNAUTHENTICATED", "Sign in again to continue.")
    user_id = read_token(authorization.split(" ", 1)[1].strip())
    if not user_id:
        raise api_error(401, "SESSION_EXPIRED", "Your session has expired. Sign in again.")
    user = db.get(User, user_id)
    if not user or not user.active:
        raise api_error(401, "SESSION_EXPIRED", "Your session has expired. Sign in again.")
    return user


def site_for(db: Session, user: User) -> Site:
    site = db.get(Site, user.site_id)
    if not site:
        raise api_error(409, "SITE_NOT_FOUND", "Your account is not linked to a site.")
    return site


def notify(db: Session, user_id: str, kind: str, title: str, body: str) -> None:
    db.add(
        Notification(
            id=new_id("ntf"),
            user_id=user_id,
            type=kind,
            title=title,
            body=body,
            read_at=None,
            created_at=now_iso(),
        )
    )
    # Best-effort push nudge (never blocks/fails the originating request).
    send_push(db, user_id, title, body, data={"type": kind})


def todays_attendance(db: Session, user: User, site: Site) -> Attendance | None:
    return db.scalars(
        select(Attendance).where(
            Attendance.user_id == user.id,
            Attendance.work_date == site_today(site.timezone),
        )
    ).first()


def attendance_for_date(db: Session, user: User, work_date: str) -> Attendance | None:
    return db.scalars(
        select(Attendance).where(
            Attendance.user_id == user.id,
            Attendance.work_date == work_date,
        )
    ).first()


def open_attendance(db: Session, user: User) -> Attendance | None:
    """The user's still-open record, whatever date it started (night shifts crossing midnight)."""
    return db.scalars(
        select(Attendance)
        .where(Attendance.user_id == user.id, Attendance.check_out_at.is_(None))
        .order_by(Attendance.check_in_at.desc())
    ).first()


def stamp(captured_at: str | None) -> str:
    """Server time now, or the device capture time for offline-queued records."""
    dt = parse_iso(captured_at)
    return iso_z(dt) if dt else now_iso()


# -------------------------------- health --------------------------------


@app.get("/v1/health")
def health() -> dict:
    return {"status": "ok", "time": now_iso()}


# --------------------------------- auth ---------------------------------


@app.post("/v1/auth/login", response_model=SessionOut)
def login(payload: LoginIn, db: Session = Depends(get_db)) -> SessionOut:
    phone = "".join(payload.phone.split())
    if _rate_limited(phone):
        raise api_error(429, "RATE_LIMITED", "Too many sign-in attempts. Wait a few minutes and try again.")
    user = db.scalars(select(User).where(User.phone == phone)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise api_error(401, "INVALID_CREDENTIALS", "Phone number or password is incorrect.")
    if not user.active:
        raise api_error(403, "ACCOUNT_INACTIVE", "Your account is inactive. Contact the site admin.")
    _login_attempts.pop(phone, None)
    return SessionOut(token=issue_token(user.id), user=UserOut.model_validate(user))


# ------------------------------- snapshot -------------------------------


@app.get("/v1/snapshot", response_model=Snapshot)
def snapshot(
    db: Session = Depends(get_db), actor: User = Depends(current_user)
) -> Snapshot:
    site = site_for(db, actor)
    is_admin = actor.role == "admin"

    # Site-scoped and bounded: never ship another site's records or unbounded history.
    attendance = db.scalars(
        select(Attendance)
        .where(
            (Attendance.user_id == actor.id) if not is_admin else (Attendance.site_id == site.id)
        )
        .order_by(Attendance.check_in_at.desc())
        .limit(SNAPSHOT_LIMIT)
    ).all()
    dprs = db.scalars(
        select(DPR)
        .where((DPR.user_id == actor.id) if not is_admin else (DPR.site_id == site.id))
        .order_by(DPR.submitted_at.desc())
        .limit(SNAPSHOT_LIMIT)
    ).all()
    receipts = db.scalars(
        select(VehicleReceipt)
        .where(VehicleReceipt.site_id == site.id)
        .order_by(VehicleReceipt.received_at.desc())
        .limit(SNAPSHOT_LIMIT)
    ).all()
    if is_admin:
        handovers = db.scalars(
            select(Handover)
            .where(Handover.site_id == site.id)
            .order_by(Handover.created_at.desc())
            .limit(SNAPSHOT_LIMIT)
        ).all()
        checklists = db.scalars(
            select(Checklist)
            .where(Checklist.site_id == site.id)
            .order_by(Checklist.submitted_at.desc())
            .limit(SNAPSHOT_LIMIT)
        ).all()
    else:
        handovers = db.scalars(
            select(Handover)
            .where(
                Handover.site_id == site.id,
                (Handover.from_user_id == actor.id) | (Handover.to_user_id == actor.id),
            )
            .order_by(Handover.created_at.desc())
            .limit(SNAPSHOT_LIMIT)
        ).all()
        checklists = db.scalars(
            select(Checklist)
            .where(Checklist.site_id == site.id, Checklist.assigned_to == actor.id)
            .order_by(Checklist.submitted_at.desc())
            .limit(SNAPSHOT_LIMIT)
        ).all()
    defects = db.scalars(
        select(Defect)
        .where(Defect.site_id == site.id)
        .order_by(Defect.created_at.desc())
        .limit(SNAPSHOT_LIMIT)
    ).all()
    templates = db.scalars(select(ChecklistTemplate)).all()
    notifications = db.scalars(
        select(Notification)
        .where(Notification.user_id == actor.id)
        .order_by(Notification.created_at.desc())
        .limit(SNAPSHOT_LIMIT)
    ).all()
    users = db.scalars(select(User).where(User.site_id == site.id).order_by(User.name)).all()

    payload = {
        "site": SiteOut.model_validate(site).model_dump(by_alias=True),
        "attendance": [AttendanceOut.model_validate(a).model_dump(by_alias=True) for a in attendance],
        "dprs": [DprOut.model_validate(d).model_dump(by_alias=True) for d in dprs],
        "receipts": [ReceiptOut.model_validate(r).model_dump(by_alias=True) for r in receipts],
        "handovers": [HandoverOut.model_validate(h).model_dump(by_alias=True) for h in handovers],
        "checklists": [ChecklistOut.model_validate(c).model_dump(by_alias=True) for c in checklists],
        "defects": [DefectOut.model_validate(d).model_dump(by_alias=True) for d in defects],
        "templates": [
            {"id": t.id, "name": t.name, "type": t.type, "items": t.items} for t in templates
        ],
        "notifications": [
            NotificationOut.model_validate(n).model_dump(by_alias=True) for n in notifications
        ],
        "users": [UserOut.model_validate(u).model_dump(by_alias=True) for u in users],
        "today": site_today(site.timezone),
    }
    return Snapshot.model_validate(payload)


@app.get("/v1/site", response_model=SiteOut)
def my_site(db: Session = Depends(get_db), actor: User = Depends(current_user)) -> SiteOut:
    return SiteOut.model_validate(site_for(db, actor))


# ------------------------------ attendance ------------------------------


@app.post("/v1/attendance/check-in", response_model=AttendanceOut)
def check_in(
    payload: CheckInIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> AttendanceOut:
    site = site_for(db, actor)
    # Idempotent replay: same client_uuid returns the original row (retry after timeout).
    if payload.client_uuid:
        existing = db.scalars(
            select(Attendance).where(Attendance.client_uuid == payload.client_uuid)
        ).first()
        if existing:
            return AttendanceOut.model_validate(existing)
    work_date = work_date_for(site.timezone, payload.captured_at)
    if attendance_for_date(db, actor, work_date):
        raise api_error(409, "ALREADY_CHECKED_IN", "You have already checked in for today.")
    distance = check_coords(site, payload.coords)
    captured = parse_iso(payload.captured_at)
    record = Attendance(
        id=new_id("att"),
        user_id=actor.id,
        site_id=site.id,
        work_date=work_date,
        check_in_at=iso_z(captured) if captured else now_iso(),
        check_out_at=None,
        check_in_coords=payload.coords.model_dump(),
        check_out_coords=None,
        distance_m=distance,
        source="offline_sync" if captured else "online",
        status="open",
        override_reason=None,
        client_uuid=payload.client_uuid or new_id("cu"),
    )
    db.add(record)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = attendance_for_date(db, actor, work_date)
        if existing and existing.client_uuid == record.client_uuid:
            return AttendanceOut.model_validate(existing)
        raise api_error(409, "ALREADY_CHECKED_IN", "You have already checked in for today.")
    db.refresh(record)
    return AttendanceOut.model_validate(record)


@app.post("/v1/attendance/check-out", response_model=AttendanceOut)
def check_out(
    payload: CheckOutIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> AttendanceOut:
    site = site_for(db, actor)
    # Resolve the open record even if the shift crossed midnight (its work_date is yesterday).
    record = open_attendance(db, actor)
    if not record:
        raise api_error(409, "NOT_CHECKED_IN", "No open check-in found. Check in first.")
    if record.status == "admin_corrected" and record.check_out_at:
        return AttendanceOut.model_validate(record)
    has_dpr = db.scalars(
        select(DPR).where(
            DPR.user_id == actor.id,
            DPR.work_date == record.work_date,
            DPR.status != "needs_revision",
        )
    ).first()
    if not has_dpr:
        raise api_error(
            409, "DPR_REQUIRED", "Submit today’s Daily Progress Report before checking out."
        )
    check_coords(site, payload.coords)  # validates fence/accuracy; check-in distance is preserved
    record.check_out_at = stamp(payload.captured_at)
    record.check_out_coords = payload.coords.model_dump()
    record.status = "closed"
    db.commit()
    db.refresh(record)
    return AttendanceOut.model_validate(record)


@app.post("/v1/attendance/{attendance_id}/override", response_model=AttendanceOut)
def override_checkout(
    attendance_id: str,
    payload: OverrideIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> AttendanceOut:
    """Admin override: close an open attendance without a DPR, with a mandatory reason."""
    if actor.role != "admin":
        raise api_error(403, "FORBIDDEN", "Only the admin can override check-out.")
    if len(payload.reason.strip()) < 4:
        raise api_error(422, "VALIDATION", "Give a reason for overriding check-out (min 4 characters).")
    record = db.get(Attendance, attendance_id)
    if not record:
        raise api_error(404, "NOT_FOUND", "Attendance record not found.")
    if record.site_id != actor.site_id:
        raise api_error(403, "FORBIDDEN", "This record belongs to another site.")
    if record.check_out_at:
        raise api_error(409, "ALREADY_CHECKED_OUT", "This attendance is already closed.")
    record.check_out_at = stamp(payload.captured_at)
    record.status = "admin_corrected"
    record.override_reason = payload.reason.strip()
    notify(
        db,
        record.user_id,
        "attendance_override",
        "Check-out overridden by admin",
        f"Your {record.work_date} attendance was closed without a DPR: {record.override_reason}",
    )
    db.commit()
    db.refresh(record)
    return AttendanceOut.model_validate(record)


# --------------------------------- DPR ----------------------------------


@app.post("/v1/dprs", response_model=DprOut)
def submit_dpr(
    payload: DprIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> DprOut:
    site = site_for(db, actor)
    if not payload.work_done.strip():
        raise api_error(422, "VALIDATION", "Describe the work completed today.")
    if sum(v for v in payload.manpower.values() if v > 0) == 0:
        raise api_error(422, "VALIDATION", "Add today's manpower — at least one worker.")

    # Idempotent replay of the same submission attempt.
    if payload.client_uuid:
        existing = db.scalars(
            select(DPR).where(DPR.client_uuid == payload.client_uuid)
        ).first()
        if existing:
            return DprOut.model_validate(existing)

    work_date = payload.work_date or work_date_for(site.timezone, payload.captured_at)
    submitted_at = stamp(payload.captured_at)

    # One live DPR per user/site/day: a correction upserts and bumps the revision counter.
    record = db.scalars(
        select(DPR).where(
            DPR.user_id == actor.id, DPR.site_id == site.id, DPR.work_date == work_date
        )
    ).first()
    is_revision = record is not None
    if record is None:
        record = DPR(
            id=new_id("dpr"),
            user_id=actor.id,
            site_id=site.id,
            work_date=work_date,
            work_done="",
            manpower={},
            material_used="",
            issues="",
            weather="Clear",
            photos=[],
            submitted_at=submitted_at,
            status="submitted",
            revision_no=1,
            client_uuid=payload.client_uuid or new_id("cu"),
        )
        db.add(record)
    record.work_done = payload.work_done.strip()
    record.manpower = payload.manpower
    record.material_used = payload.material_used.strip()
    record.issues = payload.issues.strip()
    record.weather = payload.weather
    record.photos = payload.photos
    record.submitted_at = submitted_at
    record.status = "submitted"
    if is_revision:
        record.revision_no = (record.revision_no or 1) + 1
        if payload.client_uuid:
            record.client_uuid = payload.client_uuid
    for owner in db.scalars(select(User).where(User.role == "admin", User.site_id == site.id)):
        notify(
            db,
            owner.id,
            "dpr_submitted",
            "DPR submitted" if not is_revision else "DPR corrected",
            f"{actor.name} {'corrected' if is_revision else 'submitted'} the DPR for {work_date}.",
        )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalars(
            select(DPR).where(
                DPR.user_id == actor.id, DPR.site_id == site.id, DPR.work_date == work_date
            )
        ).first()
        if existing:
            return DprOut.model_validate(existing)
        raise
    db.refresh(record)
    return DprOut.model_validate(record)


@app.post("/v1/dprs/{dpr_id}/review", response_model=DprOut)
def review_dpr(
    dpr_id: str,
    payload: DprReviewIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> DprOut:
    """Admin (owner) review: approve, or send back as needs_revision (which re-locks check-out)."""
    if actor.role != "admin":
        raise api_error(403, "FORBIDDEN", "Only the project owner/admin can review a DPR.")
    record = db.get(DPR, dpr_id)
    if not record:
        raise api_error(404, "NOT_FOUND", "DPR not found.")
    if record.site_id != actor.site_id:
        raise api_error(403, "FORBIDDEN", "This DPR belongs to another site.")
    record.status = payload.status
    notify(
        db,
        record.user_id,
        "dpr_reviewed",
        "DPR approved" if payload.status == "approved" else "DPR needs revision",
        payload.note.strip()
        or (
            f"Your DPR for {record.work_date} was approved by {actor.name}."
            if payload.status == "approved"
            else f"Your DPR for {record.work_date} needs revision — check-out is locked until corrected."
        ),
    )
    db.commit()
    db.refresh(record)
    return DprOut.model_validate(record)


# ---------------------------- vehicle receipts --------------------------


@app.post("/v1/receipts", response_model=ReceiptOut)
def create_receipt(
    payload: ReceiptIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    client_uuid: str | None = Header(default=None, alias="X-Client-Uuid"),
) -> ReceiptOut:
    if actor.role not in {"engineer", "supervisor", "admin"}:
        raise api_error(
            403, "FORBIDDEN", "Only site engineers and supervisors can record vehicle receiving."
        )
    key = client_uuid or idempotency_key
    if key:
        existing = db.scalars(
            select(VehicleReceipt).where(VehicleReceipt.client_uuid == key)
        ).first()
        if existing:
            return ReceiptOut.model_validate(existing)
    if not payload.vehicle_no.strip() or not payload.challan_no.strip() or not payload.material.strip():
        raise api_error(
            422, "VALIDATION", "Vehicle number, challan number and material are required."
        )
    record = VehicleReceipt(
        id=new_id("rcp"),
        site_id=actor.site_id,
        vehicle_no=payload.vehicle_no.strip(),
        challan_no=payload.challan_no.strip(),
        lr_no=payload.lr_no.strip(),
        supplier=payload.supplier.strip(),
        material=payload.material.strip(),
        qty=payload.qty,
        uom=payload.uom,
        invoice_no=payload.invoice_no.strip(),
        gate=payload.gate.strip(),
        received_at=stamp(payload.captured_at),
        received_by=actor.id,
        photos=payload.photos,
        status="active",
        client_uuid=key or new_id("cu"),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return ReceiptOut.model_validate(record)


@app.post("/v1/receipts/{receipt_id}/void", response_model=ReceiptOut)
def void_receipt(
    receipt_id: str,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> ReceiptOut:
    """Admin-only void (never delete): the entry stays for audit with status=void."""
    if actor.role != "admin":
        raise api_error(403, "FORBIDDEN", "Only the admin can void a vehicle receipt.")
    record = db.get(VehicleReceipt, receipt_id)
    if not record:
        raise api_error(404, "NOT_FOUND", "Receipt not found.")
    if record.site_id != actor.site_id:
        raise api_error(403, "FORBIDDEN", "This receipt belongs to another site.")
    record.status = "void"
    db.commit()
    db.refresh(record)
    return ReceiptOut.model_validate(record)


# ------------------------------ handovers -------------------------------


@app.post("/v1/handovers", response_model=HandoverOut)
def create_handover(
    payload: HandoverIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
    client_uuid: str | None = Header(default=None, alias="X-Client-Uuid"),
) -> HandoverOut:
    if client_uuid:
        existing = db.scalars(
            select(Handover).where(Handover.client_uuid == client_uuid)
        ).first()
        if existing:
            return HandoverOut.model_validate(existing)
    if not payload.to_party_name.strip():
        raise api_error(422, "VALIDATION", "Name the person receiving the material.")
    if not payload.items:
        raise api_error(422, "VALIDATION", "Add at least one material line.")

    record = Handover(
        id=new_id("hnd"),
        site_id=actor.site_id,
        from_user_id=actor.id,
        to_party_name=payload.to_party_name.strip(),
        to_party_company=payload.to_party_company.strip(),
        to_user_id=payload.to_user_id,
        items=[
            {
                "id": item.id or new_id("hi"),
                "material": item.material,
                "qty": item.qty,
                "uom": item.uom,
            }
            for item in payload.items
        ],
        photos=payload.photos,
        status="pending_ack",
        acknowledged_at=None,
        ack_method=None,
        notes=payload.notes.strip(),
        created_at=stamp(payload.captured_at),
        client_uuid=client_uuid or new_id("cu"),
    )
    db.add(record)
    if payload.to_user_id:
        notify(
            db,
            payload.to_user_id,
            "handover_pending",
            "Handover awaiting acknowledgement",
            f"{actor.name} handed over {len(payload.items)} material line(s) to you.",
        )
    db.commit()
    db.refresh(record)
    return HandoverOut.model_validate(record)


@app.post("/v1/handovers/{handover_id}/ack", response_model=HandoverOut)
def acknowledge_handover(
    handover_id: str,
    payload: AckIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> HandoverOut:
    handover = db.get(Handover, handover_id)
    if not handover:
        raise api_error(404, "NOT_FOUND", "Handover not found.")
    if handover.to_user_id != actor.id and actor.role != "admin":
        raise api_error(
            403, "FORBIDDEN", "Only the receiving person can acknowledge this handover."
        )
    if handover.status == "acknowledged":
        return HandoverOut.model_validate(handover)  # idempotent replay
    if handover.status != "pending_ack":
        raise api_error(409, "INVALID_STATE", f"Cannot acknowledge a handover in status '{handover.status}'.")
    handover.status = "acknowledged"
    handover.acknowledged_at = now_iso()
    handover.ack_method = "in_app"
    db.commit()
    db.refresh(handover)
    return HandoverOut.model_validate(handover)


# ------------------------------ checklists ------------------------------


@app.post("/v1/checklists", response_model=ChecklistOut)
def submit_checklist(
    payload: ChecklistIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
    client_uuid: str | None = Header(default=None, alias="X-Client-Uuid"),
) -> ChecklistOut:
    if client_uuid:
        existing = db.scalars(
            select(Checklist).where(Checklist.client_uuid == client_uuid)
        ).first()
        if existing:
            return ChecklistOut.model_validate(existing)
    if not payload.items:
        raise api_error(422, "VALIDATION", "This checklist has no items to submit.")
    unanswered = [item for item in payload.items if not item.result]
    if unanswered:
        raise api_error(
            422,
            "VALIDATION",
            f"{len(unanswered)} item(s) still need a Pass, Fail or NA result.",
        )
    if not payload.location.strip():
        raise api_error(422, "VALIDATION", "Enter the location this checklist covers.")

    record = Checklist(
        id=new_id("chk"),
        template_id=payload.template_id,
        template_name=payload.template_name,
        site_id=actor.site_id,
        location=payload.location.strip(),
        activity=payload.activity.strip(),
        assigned_to=actor.id,
        items=[
            {
                "id": item.id or new_id("ci"),
                "seq": item.seq,
                "description": item.description,
                "result": item.result,
                "remark": item.remark,
                "photo": item.photo,
            }
            for item in payload.items
        ],
        status="submitted",
        submitted_at=stamp(payload.captured_at),
        client_uuid=client_uuid or new_id("cu"),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return ChecklistOut.model_validate(record)


# -------------------------------- defects -------------------------------


@app.post("/v1/defects", response_model=DefectOut)
def create_defect(
    payload: DefectIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
    client_uuid: str | None = Header(default=None, alias="X-Client-Uuid"),
) -> DefectOut:
    if client_uuid:
        existing = db.scalars(select(Defect).where(Defect.client_uuid == client_uuid)).first()
        if existing:
            return DefectOut.model_validate(existing)
    if not payload.description.strip():
        raise api_error(422, "VALIDATION", "Describe the defect you found.")

    highest = db.scalars(select(Defect.code)).all()
    seq = max([int(code.rsplit("-", 1)[-1]) for code in highest if code.rsplit("-", 1)[-1].isdigit()] + [0]) + 1
    now = stamp(payload.captured_at)
    record = Defect(
        id=new_id("def"),
        code=f"DEF-{now[:4]}-{seq:04d}",
        site_id=actor.site_id,
        reported_by=actor.id,
        assigned_to=None,
        material=payload.material.strip(),
        description=payload.description.strip(),
        severity=payload.severity,
        category=payload.category,
        location=payload.location.strip(),
        supplier=payload.supplier.strip(),
        due_date=None,
        status="open",
        photos=payload.photos,
        events=[
            {
                "id": new_id("de"),
                "fromStatus": None,
                "toStatus": "open",
                "actorId": actor.id,
                "note": "Reported from site.",
                "at": now,
            }
        ],
        created_at=now,
        client_uuid=client_uuid or new_id("cu"),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return DefectOut.model_validate(record)


@app.post("/v1/defects/{defect_id}/status", response_model=DefectOut)
def set_defect_status(
    defect_id: str,
    payload: DefectStatusIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> DefectOut:
    defect = db.get(Defect, defect_id)
    if not defect:
        raise api_error(404, "NOT_FOUND", "Defect not found.")
    if defect.site_id != actor.site_id:
        raise api_error(403, "FORBIDDEN", "This defect belongs to another site.")
    if payload.status in admin_only_statuses and actor.role != "admin":
        raise api_error(403, "FORBIDDEN", "Only the admin can assign, reject or close a defect.")
    # Non-admins may only progress defects assigned to them (or reopen ones they reported).
    if (
        actor.role != "admin"
        and payload.status == "resolved"
        and defect.assigned_to != actor.id
    ):
        raise api_error(403, "FORBIDDEN", "Only the assigned person (or admin) can resolve this defect.")
    allowed = DEFECT_TRANSITIONS.get(defect.status, set())
    if payload.status not in allowed:
        raise api_error(
            409,
            "INVALID_STATE",
            f"Cannot move a defect from '{defect.status}' to '{payload.status}'.",
        )
    if payload.status == "assigned":
        if not payload.assigned_to:
            raise api_error(422, "VALIDATION", "Choose who should resolve this defect.")
        assignee = db.get(User, payload.assigned_to)
        if not assignee or not assignee.active or assignee.site_id != defect.site_id:
            raise api_error(422, "VALIDATION", "The assignee is not an active member of this site.")
        defect.assigned_to = assignee.id
    if payload.status == "resolved":
        merged_photos = list(defect.photos or []) + list(payload.photos or [])
        if not merged_photos:
            raise api_error(422, "VALIDATION", "Attach a proof photo showing the fix before resolving.")
        defect.photos = merged_photos
    if payload.due_date:
        defect.due_date = payload.due_date
    if payload.photos and payload.status != "resolved":
        defect.photos = list(defect.photos or []) + list(payload.photos)
    previous = defect.status
    defect.status = payload.status
    defect.events = [
        *defect.events,
        {
            "id": new_id("de"),
            "fromStatus": previous,
            "toStatus": payload.status,
            "actorId": actor.id,
            "note": payload.note,
            "at": now_iso(),
        },
    ]
    if payload.status == "assigned" and defect.assigned_to:
        notify(
            db,
            defect.assigned_to,
            "defect_assigned",
            f"Defect {defect.code} assigned to you",
            payload.note.strip() or defect.description,
        )
    db.commit()
    db.refresh(defect)
    return DefectOut.model_validate(defect)


# ----------------------------- notifications ----------------------------


@app.post("/v1/notifications/{notification_id}/read", status_code=204)
def mark_notification_read(
    notification_id: str,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> Response:
    record = db.get(Notification, notification_id)
    if record and record.user_id == actor.id and not record.read_at:
        record.read_at = now_iso()
        db.commit()
    return Response(status_code=204)


# -------------------------------- uploads -------------------------------


def _sniff(head: bytes) -> tuple[str, str] | None:
    """Identify a file by magic bytes — never trust the client's Content-Type or filename."""
    if head.startswith(b"\xff\xd8\xff"):
        return (".jpg", "image/jpeg")
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return (".png", "image/png")
    if head.startswith(b"RIFF") and head[8:12] == b"WEBP":
        return (".webp", "image/webp")
    if head.startswith(b"%PDF-"):
        return (".pdf", "application/pdf")
    if len(head) >= 12 and head[4:8] == b"ftyp" and head[8:12] in {b"heic", b"heif", b"mif1", b"msf1"}:
        return (".heic", "image/heic")
    return None


@app.post("/v1/uploads")
def upload_photo(
    file: UploadFile = File(...),
    actor: User = Depends(current_user),
) -> dict:
    """Store an image/PDF and return its *relative* path (host is resolved by the client)."""
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise api_error(413, "FILE_TOO_LARGE", "Files must be under 15 MB.")
    sniffed = _sniff(data[:16])
    if not sniffed:
        raise api_error(
            422, "VALIDATION", "Only photos (JPG/PNG/WebP/HEIC) and PDFs can be attached."
        )
    suffix, content_type = sniffed
    name = f"{uuidlib.uuid4().hex}{suffix}"
    save_file(name, data, content_type)
    return {"url": f"/v1/media/{name}"}


@app.get("/v1/media/{name}")
def serve_media(
    name: str,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> Response:
    """Authenticated media download (photos/PDFs are private to signed-in site users).

    Local disk: streamed directly. S3: redirect to a short-lived presigned URL.
    """
    if "/" in name or "\\" in name or name.count(".") != 1:
        raise HTTPException(status_code=404, detail="Not found")
    signed = presigned_url(name)
    if signed:
        return RedirectResponse(signed, status_code=307)
    path = local_path(name)
    if path is None:
        raise HTTPException(status_code=404, detail="Not found")
    media_types = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".heic": "image/heic",
        ".pdf": "application/pdf",
    }
    return FileResponse(path, media_type=media_types.get(path.suffix.lower(), "application/octet-stream"))


# ------------------------------ admin CRUD ------------------------------


def _require_admin(actor: User) -> None:
    if actor.role != "admin":
        raise api_error(403, "FORBIDDEN", "Only the admin can manage sites, users and templates.")


@app.get("/v1/admin/sites", response_model=list[SiteOut])
def list_sites(db: Session = Depends(get_db), actor: User = Depends(current_user)) -> list[SiteOut]:
    _require_admin(actor)
    sites = db.scalars(select(Site).order_by(Site.name)).all()
    return [SiteOut.model_validate(s) for s in sites]


@app.post("/v1/admin/sites", response_model=SiteOut, status_code=201)
def create_site(
    payload: SiteIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> SiteOut:
    _require_admin(actor)
    if not payload.name.strip() or not payload.code.strip():
        raise api_error(422, "VALIDATION", "Site name and code are required.")
    if not (-90 <= payload.latitude <= 90) or not (-180 <= payload.longitude <= 180):
        raise api_error(422, "VALIDATION", "Latitude must be -90..90 and longitude -180..180.")
    if not (25 <= payload.radius_m <= 5000):
        raise api_error(422, "VALIDATION", "Geofence radius must be between 25 and 5000 metres.")
    if db.scalars(select(Site).where(Site.code == payload.code.strip())).first():
        raise api_error(409, "DUPLICATE", "A site with this code already exists.")
    record = Site(
        id=new_id("site"),
        name=payload.name.strip(),
        code=payload.code.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        radius_m=payload.radius_m,
        timezone=payload.timezone.strip() or "Asia/Kolkata",
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return SiteOut.model_validate(record)


@app.get("/v1/admin/users", response_model=list[UserOut])
def list_users(
    site_id: str | None = None,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> list[UserOut]:
    _require_admin(actor)
    users = db.scalars(
        select(User)
        .where(User.site_id == (site_id or actor.site_id))
        .order_by(User.name)
    ).all()
    return [UserOut.model_validate(u) for u in users]


@app.post("/v1/admin/users", response_model=UserOut, status_code=201)
def create_user(
    payload: UserIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> UserOut:
    _require_admin(actor)
    phone = "".join(payload.phone.split())
    if not payload.name.strip():
        raise api_error(422, "VALIDATION", "Name is required.")
    if len(phone) < 10:
        raise api_error(422, "VALIDATION", "Enter a valid 10-digit mobile number.")
    if len(payload.password) < 6:
        raise api_error(422, "VALIDATION", "Password must be at least 6 characters.")
    site_id = payload.site_id or actor.site_id
    if not db.get(Site, site_id):
        raise api_error(422, "VALIDATION", "Target site does not exist.")
    if db.scalars(select(User).where(User.phone == phone)).first():
        raise api_error(409, "DUPLICATE", "A user with this phone number already exists.")
    record = User(
        id=new_id("u"),
        name=payload.name.strip(),
        phone=phone,
        role=payload.role,
        site_id=site_id,
        active=True,
        password_hash=hash_password(payload.password),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return UserOut.model_validate(record)


@app.post("/v1/admin/users/{user_id}/deactivate", response_model=UserOut)
def deactivate_user(
    user_id: str,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> UserOut:
    _require_admin(actor)
    if user_id == actor.id:
        raise api_error(422, "VALIDATION", "You cannot deactivate your own account.")
    record = db.get(User, user_id)
    if not record:
        raise api_error(404, "NOT_FOUND", "User not found.")
    record.active = False
    db.commit()
    db.refresh(record)
    return UserOut.model_validate(record)


@app.post("/v1/admin/templates", status_code=201)
def create_template(
    payload: TemplateIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> dict:
    _require_admin(actor)
    descriptions = [d.strip() for d in payload.items if d.strip()]
    if not payload.name.strip() or not descriptions:
        raise api_error(422, "VALIDATION", "Template name and at least one check are required.")
    record = ChecklistTemplate(
        id=new_id("tpl"),
        name=payload.name.strip(),
        type=payload.type.strip() or "quality",
        items=[{"seq": i + 1, "description": d} for i, d in enumerate(descriptions)],
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return {"id": record.id, "name": record.name, "type": record.type, "items": record.items}


# ------------------------------- push devices ------------------------------


@app.post("/v1/devices/token", status_code=204)
def register_device_token(
    payload: DeviceTokenIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> Response:
    record = db.scalars(
        select(DeviceToken).where(DeviceToken.token == payload.token)
    ).first()
    if record:
        record.user_id = actor.id
        record.platform = payload.platform
    else:
        db.add(
            DeviceToken(
                id=new_id("dev"),
                user_id=actor.id,
                token=payload.token,
                platform=payload.platform,
                created_at=now_iso(),
            )
        )
    db.commit()
    return Response(status_code=204)


@app.delete("/v1/devices/token", status_code=204)
def unregister_device_token(
    payload: DeviceTokenIn,
    db: Session = Depends(get_db),
    actor: User = Depends(current_user),
) -> Response:
    rows = db.scalars(
        select(DeviceToken).where(
            DeviceToken.token == payload.token, DeviceToken.user_id == actor.id
        )
    ).all()
    for row in rows:
        db.delete(row)
    db.commit()
    return Response(status_code=204)


# ------------------------------- demo data ------------------------------


@app.post("/v1/demo/reset", status_code=204)
def reset_demo_data(
    db: Session = Depends(get_db), actor: User = Depends(current_user)
) -> Response:
    if not ALLOW_DEMO_RESET:
        raise api_error(403, "FORBIDDEN", "Demo reset is disabled on this server.")
    if actor.role != "admin":
        raise api_error(403, "FORBIDDEN", "Only the admin can reset the demo data.")
    seed(db)
    return Response(status_code=204)
