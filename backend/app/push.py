"""Best-effort Expo push notifications.

The in-app notification inbox is the source of truth; push is a nudge on top. Failures are
swallowed (logged to stderr) so a push outage can never break a DPR/defect request.
Uses only the stdlib HTTP client — no extra runtime dependency.
"""

import json
import sys
import urllib.request

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import DeviceToken

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


def build_expo_messages(tokens: list[str], title: str, body: str, data: dict | None = None) -> list[dict]:
    return [
        {
            "to": token,
            "sound": "default",
            "title": title,
            "body": body,
            "data": data or {},
        }
        for token in tokens
        if token.startswith("ExponentPushToken[") or token.startswith("ExpoPushToken[")
    ]


def send_push(db: Session, user_id: str, title: str, body: str, data: dict | None = None) -> int:
    """Send to every registered device for the user. Returns messages attempted (0 if none)."""
    try:
        tokens = db.scalars(
            select(DeviceToken.token).where(DeviceToken.user_id == user_id)
        ).all()
        messages = build_expo_messages(list(tokens), title, body, data)
        if not messages:
            return 0
        payload = json.dumps(messages).encode()
        req = urllib.request.Request(
            EXPO_PUSH_URL,
            data=payload,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as res:  # noqa: S310 - fixed Expo URL
            res.read()
        return len(messages)
    except Exception as exc:  # best-effort by design
        print(f"push send failed for {user_id}: {exc}", file=sys.stderr)
        return 0
