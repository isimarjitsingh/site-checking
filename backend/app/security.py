"""Bearer tokens (HMAC-signed, stateless) and password hashing (stdlib pbkdf2)."""

import base64
import hashlib
import hmac
import secrets
import time

from .config import SECRET_KEY, TOKEN_TTL_DAYS

_ITERATIONS = 200_000


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), _ITERATIONS)
    return f"{salt}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, expected = stored.split("$", 1)
    except ValueError:
        return False
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), _ITERATIONS)
    return hmac.compare_digest(digest.hex(), expected)


def _sign(payload: str) -> str:
    mac = hmac.new(SECRET_KEY.encode(), payload.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(mac).decode().rstrip("=")


def issue_token(user_id: str) -> str:
    expires = int(time.time()) + TOKEN_TTL_DAYS * 86_400
    payload = f"{user_id}.{expires}"
    return f"{payload}.{_sign(payload)}"


def read_token(token: str) -> str | None:
    """Returns the user id for a valid, unexpired token, else None."""
    parts = token.split(".")
    if len(parts) != 3:
        return None
    user_id, expires, signature = parts
    payload = f"{user_id}.{expires}"
    if not hmac.compare_digest(signature, _sign(payload)):
        return None
    if int(expires) < int(time.time()):
        return None
    return user_id
