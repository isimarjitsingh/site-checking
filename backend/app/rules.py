"""Server-side business rules. Mirrors what the RN app previously enforced locally."""

import math
import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from .config import ACCURACY_LIMIT_M
from .schemas import Coords


def api_error(status_code: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def now_iso() -> str:
    """ISO-8601 with milliseconds, matching `new Date().toISOString()`."""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4()}"


def _tz(tz_name: str):
    try:
        return ZoneInfo(tz_name)
    except Exception:  # unknown tz string — fall back to UTC rather than 500
        return timezone.utc


def site_today(tz_name: str) -> str:
    return datetime.now(_tz(tz_name)).date().isoformat()


def parse_iso(value: str | None) -> datetime | None:
    """Parse an ISO timestamp captured on-device (offline queue replay)."""
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def work_date_for(tz_name: str, captured_iso: str | None) -> str:
    """Site-tz calendar date for a captured timestamp, else today in site tz."""
    dt = parse_iso(captured_iso)
    if dt:
        return dt.astimezone(_tz(tz_name)).date().isoformat()
    return site_today(tz_name)


def iso_z(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> int:
    """Haversine, rounded to metres — same maths as `distanceMeters` in the app."""
    r = 6_371_000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    h = math.sin(d_lat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(d_lon / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(h)))


def check_coords(site, coords: Coords) -> int:
    """Rejects mock fixes, poor accuracy and positions outside the geofence. Returns distance in m."""
    if coords.mocked:
        raise api_error(
            422,
            "MOCK_LOCATION",
            "Mock location detected. Turn off any fake-GPS app and try again.",
        )
    if coords.accuracy is not None and coords.accuracy > ACCURACY_LIMIT_M:
        raise api_error(
            422,
            "LOW_ACCURACY",
            f"GPS accuracy is ±{round(coords.accuracy)} m. Step into the open and try again.",
        )
    distance = distance_m(site.latitude, site.longitude, coords.latitude, coords.longitude)
    if distance > site.radius_m:
        raise api_error(
            422,
            "OUTSIDE_GEOFENCE",
            f"You are {distance} m from {site.name}. Check-in is allowed within {site.radius_m} m.",
        )
    return distance
