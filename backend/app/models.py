from sqlalchemy import JSON, Boolean, Float, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    role: Mapped[str] = mapped_column(String(20))
    site_id: Mapped[str] = mapped_column(String(64))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    password_hash: Mapped[str] = mapped_column(String(200))


class Site(Base):
    __tablename__ = "sites"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    code: Mapped[str] = mapped_column(String(32))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    radius_m: Mapped[int] = mapped_column(Integer)
    timezone: Mapped[str] = mapped_column(String(64))


class Attendance(Base):
    __tablename__ = "attendance"
    __table_args__ = (UniqueConstraint("user_id", "work_date", name="uq_attendance_user_date"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    site_id: Mapped[str] = mapped_column(String(64))
    work_date: Mapped[str] = mapped_column(String(10), index=True)
    check_in_at: Mapped[str] = mapped_column(String(40))
    check_out_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    check_in_coords: Mapped[dict] = mapped_column(JSON)
    check_out_coords: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    distance_m: Mapped[int] = mapped_column(Integer)
    source: Mapped[str] = mapped_column(String(20), default="online")
    status: Mapped[str] = mapped_column(String(20), default="open")
    override_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    client_uuid: Mapped[str] = mapped_column(String(80), unique=True)


class DPR(Base):
    __tablename__ = "dprs"
    # One live DPR per user/site/day; corrections upsert and bump revision_no.
    __table_args__ = (UniqueConstraint("user_id", "site_id", "work_date", name="uq_dpr_user_site_date"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    site_id: Mapped[str] = mapped_column(String(64))
    work_date: Mapped[str] = mapped_column(String(10), index=True)
    work_done: Mapped[str] = mapped_column(String(4000))
    manpower: Mapped[dict] = mapped_column(JSON)
    material_used: Mapped[str] = mapped_column(String(2000))
    issues: Mapped[str] = mapped_column(String(2000))
    weather: Mapped[str] = mapped_column(String(40))
    photos: Mapped[list] = mapped_column(JSON)
    submitted_at: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(20), default="submitted")
    revision_no: Mapped[int] = mapped_column(Integer, default=1)
    client_uuid: Mapped[str] = mapped_column(String(80), unique=True)


class VehicleReceipt(Base):
    __tablename__ = "receipts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    site_id: Mapped[str] = mapped_column(String(64))
    vehicle_no: Mapped[str] = mapped_column(String(40))
    challan_no: Mapped[str] = mapped_column(String(40))
    lr_no: Mapped[str] = mapped_column(String(40))
    supplier: Mapped[str] = mapped_column(String(160))
    material: Mapped[str] = mapped_column(String(160))
    qty: Mapped[float] = mapped_column(Float)
    uom: Mapped[str] = mapped_column(String(20))
    invoice_no: Mapped[str] = mapped_column(String(60))
    gate: Mapped[str] = mapped_column(String(40))
    received_at: Mapped[str] = mapped_column(String(40))
    received_by: Mapped[str] = mapped_column(String(64))
    photos: Mapped[list] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20), default="active")
    client_uuid: Mapped[str] = mapped_column(String(80), unique=True)


class Handover(Base):
    __tablename__ = "handovers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    site_id: Mapped[str] = mapped_column(String(64))
    from_user_id: Mapped[str] = mapped_column(String(64), index=True)
    to_party_name: Mapped[str] = mapped_column(String(120))
    to_party_company: Mapped[str] = mapped_column(String(120))
    to_user_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    items: Mapped[list] = mapped_column(JSON)
    photos: Mapped[list] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20), default="pending_ack")
    acknowledged_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    ack_method: Mapped[str | None] = mapped_column(String(10), nullable=True)
    notes: Mapped[str] = mapped_column(String(2000))
    created_at: Mapped[str] = mapped_column(String(40))
    client_uuid: Mapped[str] = mapped_column(String(80), unique=True)


class Checklist(Base):
    __tablename__ = "checklists"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    template_id: Mapped[str] = mapped_column(String(64))
    template_name: Mapped[str] = mapped_column(String(160))
    site_id: Mapped[str] = mapped_column(String(64))
    location: Mapped[str] = mapped_column(String(160))
    activity: Mapped[str] = mapped_column(String(160))
    assigned_to: Mapped[str] = mapped_column(String(64), index=True)
    items: Mapped[list] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20), default="submitted")
    submitted_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    client_uuid: Mapped[str] = mapped_column(String(80), unique=True)


class ChecklistTemplate(Base):
    __tablename__ = "checklist_templates"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    type: Mapped[str] = mapped_column(String(40))
    items: Mapped[list] = mapped_column(JSON)


class Defect(Base):
    __tablename__ = "defects"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True)
    site_id: Mapped[str] = mapped_column(String(64))
    reported_by: Mapped[str] = mapped_column(String(64))
    assigned_to: Mapped[str | None] = mapped_column(String(64), nullable=True)
    material: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(String(4000))
    severity: Mapped[str] = mapped_column(String(20))
    category: Mapped[str] = mapped_column(String(40))
    location: Mapped[str] = mapped_column(String(160))
    supplier: Mapped[str] = mapped_column(String(160))
    due_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="open")
    photos: Mapped[list] = mapped_column(JSON)
    events: Mapped[list] = mapped_column(JSON)
    created_at: Mapped[str] = mapped_column(String(40))
    client_uuid: Mapped[str] = mapped_column(String(80), unique=True)


class DeviceToken(Base):
    __tablename__ = "device_tokens"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    token: Mapped[str] = mapped_column(String(255), unique=True)
    platform: Mapped[str] = mapped_column(String(20))  # android | ios
    created_at: Mapped[str] = mapped_column(String(40))


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    type: Mapped[str] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(String(600))
    read_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40))
