# Site Execution API

FastAPI + SQLAlchemy service behind the React Native app. SQLite by default; point
`DATABASE_URL` at Postgres for anything beyond local work (the models only use portable types,
JSON columns included).

## Run

```bash
cd backend
python -m venv .venv
./.venv/Scripts/python -m pip install -r requirements.txt      # Windows
# source .venv/bin/activate && pip install -r requirements.txt  # macOS / Linux

./.venv/Scripts/python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

`--host 0.0.0.0` matters for physical phones: they reach the API over your LAN IP, not
`localhost`. First start creates `site.db` and seeds the demo site, users and three days of
history. Interactive docs: <http://127.0.0.1:8000/docs>.

## Point the app at it

Set the base URL before starting Expo, then restart the dev server:

```bash
EXPO_PUBLIC_API_BASE_URL=http://192.168.x.x:8000 npm start
```

Without the variable the app falls back to `http://10.0.2.2:8000` on Android (the emulator's
alias for the host) and `http://localhost:8000` elsewhere.

Demo logins (password `demo1234`): `9876543210` supervisor, `9876543211` engineer,
`9999900000` admin, `9876543212` staff.

## Endpoints

| Method | Path | Notes |
|---|---|---|
| POST | `/v1/auth/login` | phone + password → `{token, user}` |
| GET | `/v1/snapshot` | everything that screen needs, filtered by role |
| GET | `/v1/site` | the caller's site (geofence centre + radius) |
| POST | `/v1/attendance/check-in` | geofence, accuracy and mock-location checks |
| POST | `/v1/attendance/check-out` | rejected until a DPR exists for that user/date |
| POST | `/v1/dprs` | one per submission; notifies site admins |
| POST | `/v1/receipts` | engineer / supervisor / admin only; `X-Client-Uuid` idempotent |
| POST | `/v1/handovers` | notifies the receiving user |
| POST | `/v1/handovers/{id}/ack` | receiver (or admin) acknowledges |
| POST | `/v1/checklists` | every item needs pass/fail/NA |
| POST | `/v1/defects` | opens with an event log entry |
| POST | `/v1/defects/{id}/status` | assign/reject/close are admin-only |
| POST | `/v1/notifications/{id}/read` | |
| POST | `/v1/uploads` | multipart photo → absolute URL under `/uploads` |
| POST | `/v1/demo/reset` | re-seeds; admin session, disabled by `ALLOW_DEMO_RESET=0` |

Errors are `{"detail": {"code": "...", "message": "..."}}`; the app surfaces `message` and
branches on `code` (`DPR_REQUIRED`, `OUTSIDE_GEOFENCE`, `MOCK_LOCATION`, `ALREADY_CHECKED_IN`, …).

## Configuration

| Env var | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `sqlite:///backend/site.db` | SQLAlchemy URL |
| `SECRET_KEY` | `dev-only-change-me` | HMAC key for bearer tokens — set this in any deployment |
| `UPLOAD_DIR` | `backend/uploads` | where receipt/defect photos are written |
| `ALLOW_DEMO_RESET` | `1` | allow the in-app demo reset endpoint |

## Not built yet

- The schema has no migrations: tables are created from the models at startup (`create_all`).
  Add Alembic before the first shared/staging database.
- Photos are served from local disk; production should swap in S3-compatible object storage.
- No push notifications — the notification rows exist, but delivery (FCM/APNs) and the daily
  owner email are still to be done.
- Tokens are stateless with a 30-day TTL; there is no refresh or revocation list.
