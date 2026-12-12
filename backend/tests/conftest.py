import os
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

_tmp = tempfile.mkdtemp(prefix="siteexec-tests-")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp, 'test.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-secret-key"
os.environ["APP_ENV"] = "development"
os.environ["UPLOAD_DIR"] = str(Path(_tmp, "uploads"))
os.environ["ALLOW_DEMO_RESET"] = "1"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed  # noqa: E402

Base.metadata.create_all(engine)


@pytest.fixture(autouse=True)
def fresh_seed():
    # Runs before `client` (autouse), so tables must exist already — created above.
    with SessionLocal() as db:
        seed(db)
    yield


@pytest.fixture()
def client(fresh_seed):
    with TestClient(app) as c:
        yield c


def login(client: TestClient, phone: str) -> dict:
    res = client.post("/v1/auth/login", json={"phone": phone, "password": "demo1234"})
    assert res.status_code == 200, res.text
    token = res.json()["token"]
    return {"Authorization": f"Bearer {token}"}


SUPERVISOR = "9876543210"  # Ravi
ENGINEER = "9876543211"  # Aman
STAFF = "9876543212"  # Harpreet
ADMIN = "9999900000"  # Simarjit

SITE_COORDS = {
    "latitude": 30.704649,
    "longitude": 76.717873,
    "accuracy": 10,
    "mocked": False,
}
