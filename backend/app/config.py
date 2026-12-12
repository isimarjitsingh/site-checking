import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{(BASE_DIR / 'site.db').as_posix()}")

# Signing secret for bearer tokens. Override in any real deployment.
SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-me")
APP_ENV = os.getenv("APP_ENV", "development")
if APP_ENV == "production" and SECRET_KEY == "dev-only-change-me":
    raise RuntimeError("SECRET_KEY must be set in production (refusing dev default).")
TOKEN_TTL_DAYS = int(os.getenv("TOKEN_TTL_DAYS", "30"))

# Geofence policy from the design: reject mock locations and fixes worse than this.
ACCURACY_LIMIT_M = 100

UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads")))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(15 * 1024 * 1024)))

# Object storage: when S3_BUCKET is set, uploads go to S3-compatible storage and media
# downloads redirect to a short-lived presigned URL. Otherwise the local UPLOAD_DIR is used.
S3_BUCKET = os.getenv("S3_BUCKET", "")
S3_REGION = os.getenv("S3_REGION", "auto")
S3_ENDPOINT_URL = os.getenv("S3_ENDPOINT_URL") or None
S3_PRESIGN_SECONDS = int(os.getenv("S3_PRESIGN_SECONDS", "300"))

# Lets the demo account re-seed the database from the Profile screen. Turn off for production.
ALLOW_DEMO_RESET = os.getenv("ALLOW_DEMO_RESET", "1") not in {"0", "false", "False"}
