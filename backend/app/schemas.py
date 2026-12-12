"""Wire models. Field names are snake_case in SQL, camelCase on the wire (the RN client types)."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class WireModel(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
        populate_by_name=True,
        alias_generator=to_camel,
    )


# ------------------------------- shared ---------------------------------


class Coords(WireModel):
    latitude: float
    longitude: float
    accuracy: float | None = None
    mocked: bool = False


class UserOut(WireModel):
    id: str
    name: str
    phone: str
    role: str
    site_id: str
    active: bool


class SiteOut(WireModel):
    id: str
    name: str
    code: str
    latitude: float
    longitude: float
    radius_m: int
    timezone: str


# ------------------------------ attendance ------------------------------


class AttendanceOut(WireModel):
    id: str
    user_id: str
    site_id: str
    work_date: str
    check_in_at: str
    check_out_at: str | None
    check_in_coords: Coords
    check_out_coords: Coords | None
    distance_m: int
    source: str
    status: str
    override_reason: str | None
    client_uuid: str


# --------------------------------- DPR ----------------------------------


class DprOut(WireModel):
    id: str
    user_id: str
    site_id: str
    work_date: str
    work_done: str
    manpower: dict[str, int]
    material_used: str
    issues: str
    weather: str
    photos: list[str]
    submitted_at: str
    status: str
    revision_no: int
    client_uuid: str


# ---------------------------- vehicle receipts --------------------------


class ReceiptOut(WireModel):
    id: str
    site_id: str
    vehicle_no: str
    challan_no: str
    lr_no: str
    supplier: str
    material: str
    qty: float
    uom: str
    invoice_no: str
    gate: str
    received_at: str
    received_by: str
    photos: list[str]
    status: str
    client_uuid: str


# ------------------------------- handovers ------------------------------


class HandoverItem(WireModel):
    id: str | None = None
    material: str
    qty: float
    uom: str


class HandoverOut(WireModel):
    id: str
    site_id: str
    from_user_id: str
    to_party_name: str
    to_party_company: str
    to_user_id: str | None
    items: list[HandoverItem]
    photos: list[str]
    status: str
    acknowledged_at: str | None
    ack_method: str | None
    notes: str
    created_at: str
    client_uuid: str


# ------------------------------ checklists ------------------------------


class ChecklistItem(WireModel):
    id: str | None = None
    seq: int
    description: str
    result: str | None
    remark: str = ""
    photo: str | None = None


class ChecklistOut(WireModel):
    id: str
    template_id: str
    template_name: str
    site_id: str
    location: str
    activity: str
    assigned_to: str
    items: list[ChecklistItem]
    status: str
    submitted_at: str | None
    client_uuid: str


class TemplateOut(WireModel):
    id: str
    name: str
    type: str
    items: list[dict]


# -------------------------------- defects -------------------------------


class DefectEvent(WireModel):
    id: str
    from_status: str | None
    to_status: str
    actor_id: str
    note: str
    at: str


class DefectOut(WireModel):
    id: str
    code: str
    site_id: str
    reported_by: str
    assigned_to: str | None
    material: str
    description: str
    severity: str
    category: str
    location: str
    supplier: str
    due_date: str | None
    status: str
    photos: list[str]
    events: list[DefectEvent]
    created_at: str
    client_uuid: str


# ----------------------------- notifications ----------------------------


class NotificationOut(WireModel):
    id: str
    user_id: str
    type: str
    title: str
    body: str
    read_at: str | None
    created_at: str


# ------------------------------- snapshot -------------------------------


class Snapshot(WireModel):
    site: SiteOut
    attendance: list[AttendanceOut]
    dprs: list[DprOut]
    receipts: list[ReceiptOut]
    handovers: list[HandoverOut]
    checklists: list[ChecklistOut]
    defects: list[DefectOut]
    templates: list[TemplateOut]
    notifications: list[NotificationOut]
    users: list[UserOut]
    today: str


class SessionOut(WireModel):
    token: str
    user: UserOut


# -------------------------------- inputs --------------------------------


class LoginIn(WireModel):
    phone: str
    password: str


class CheckInIn(WireModel):
    coords: Coords
    client_uuid: str | None = None
    captured_at: str | None = None  # device time when the tap happened (offline replay)


class CheckOutIn(WireModel):
    coords: Coords
    captured_at: str | None = None


class OverrideIn(WireModel):
    reason: str = ""
    captured_at: str | None = None


class DprIn(WireModel):
    work_done: str
    manpower: dict[str, int] = Field(default_factory=dict)
    material_used: str = ""
    issues: str = ""
    weather: str = "Clear"
    photos: list[str] = Field(default_factory=list)
    client_uuid: str | None = None
    captured_at: str | None = None
    work_date: str | None = None  # explicit date for offline replay across midnight


class DprReviewIn(WireModel):
    status: Literal["approved", "needs_revision"]
    note: str = ""


class ReceiptIn(WireModel):
    vehicle_no: str
    challan_no: str
    lr_no: str = ""
    supplier: str = ""
    material: str
    qty: float = 0
    uom: str = "Nos"
    invoice_no: str = ""
    gate: str = ""
    photos: list[str] = Field(default_factory=list)
    captured_at: str | None = None


class HandoverIn(WireModel):
    to_user_id: str | None = None
    to_party_name: str
    to_party_company: str = ""
    items: list[HandoverItem]
    notes: str = ""
    photos: list[str] = Field(default_factory=list)
    captured_at: str | None = None


class AckIn(WireModel):
    method: Literal["in_app"] = "in_app"  # OTP is not verified server-side yet; never client-assert it


class ChecklistIn(WireModel):
    template_id: str
    template_name: str
    location: str
    activity: str = ""
    items: list[ChecklistItem]
    captured_at: str | None = None


class DefectIn(WireModel):
    material: str = ""
    description: str
    severity: Literal["low", "medium", "high", "blocker"] = "medium"
    category: str = "Other"
    location: str = ""
    supplier: str = ""
    photos: list[str] = Field(default_factory=list)
    captured_at: str | None = None


class SiteIn(WireModel):
    name: str
    code: str
    latitude: float
    longitude: float
    radius_m: int = 250
    timezone: str = "Asia/Kolkata"


class UserIn(WireModel):
    name: str
    phone: str
    password: str
    role: Literal["admin", "engineer", "supervisor", "staff"]
    site_id: str | None = None  # defaults to the admin's own site


class TemplateIn(WireModel):
    name: str
    type: str = "quality"
    items: list[str] = Field(min_length=1)  # one checklist question per string


class DeviceTokenIn(WireModel):
    token: str
    platform: Literal["android", "ios"]


class DefectStatusIn(WireModel):
    status: Literal["open", "assigned", "in_progress", "resolved", "closed", "rejected"]
    note: str = ""
    assigned_to: str | None = None  # required when status == "assigned"
    due_date: str | None = None
    photos: list[str] = Field(default_factory=list)  # proof photos, required to resolve
