# Site Execution App

React Native (Expo) + TypeScript app for Android and iOS, with a FastAPI service behind it.
Built against `site-execution-app-delivery-plan.md` — this is the **W1–W2 foundation plus an
end-to-end vertical slice** of all seven requirements, now running against a real HTTP API.

## Run it

Two processes: the API and the app.

```bash
# 1. API — http://127.0.0.1:8000/docs
cd backend
python -m venv .venv
./.venv/Scripts/python -m pip install -r requirements.txt      # Windows
# source .venv/bin/activate && pip install -r requirements.txt  # macOS / Linux
./.venv/Scripts/python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

```bash
# 2. App
npm install
EXPO_PUBLIC_API_BASE_URL=http://192.168.x.x:8000 npm start
```

`EXPO_PUBLIC_API_BASE_URL` is only required for a physical phone (use your machine's LAN IP;
the server must be started with `--host 0.0.0.0`). Without it the app targets
`http://10.0.2.2:8000` on the Android emulator and `http://localhost:8000` on the iOS simulator.
Copy `.env.example` to `.env` to set it once.

Android and iOS both run through Expo Go; no Mac needed for iOS during development.

```bash
npm run typecheck  # tsc --noEmit
```

## Demo accounts

Password for all: `demo1234`

| Phone | Role | What you see |
|---|---|---|
| 98765 43210 | Supervisor (Ravi) | Check-in, DPR, receipts, handovers, defects |
| 98765 43211 | Engineer (Aman) | Same, plus a checklist already submitted |
| 99999 00000 | Admin (Simarjit) | Team summary, all DPRs, defect assignment/close |

The login screen fills these in with one tap. The Profile screen re-seeds the server dataset.

## Requirements → screens

| # | Requirement | Where |
|---|---|---|
| 1 | Geofenced check-in/out | Home + Attendance tab, `AttendanceSheet`, `POST /v1/attendance/check-in` |
| 2 | Daily progress report to the owner | Report tab, `DPRFormScreen`, `POST /v1/dprs` |
| 3 | DPR-gated check-out | `POST /v1/attendance/check-out` rejects without a DPR for the same user/site/date |
| 4 | Vehicle receiving documents | Documents → Receipts, `ReceiptFormScreen` (engineer/supervisor only) |
| 5 | Material handover + acknowledgement | Documents → Handovers, receiver acknowledges in-app |
| 6 | Quality & tracking checklists | Documents → Checklists, templated item-by-item runner |
| 7 | Defect tracking with photos | Defects tab, severity, due date, event timeline, assignment |

## Design system

`src/theme/index.ts` — light canvas with a navy hero and a single amber accent, 16pt gutters,
48pt touch targets, one shared card/button/input/badge kit in `src/components/ui.tsx`. Chosen for
outdoor readability and one-handed use on site.

## Structure

```
App.tsx
src/
  api/
    config.ts       API base URL (EXPO_PUBLIC_API_BASE_URL)
    http.ts         fetch wrapper: bearer token, ApiError mapping, photo uploads
    backend.ts      one function per endpoint — the app's only data entry point
    types.ts        domain model (mirrors the API payloads)
  components/       ui kit, photo picker, geofence check-in sheet
  lib/              dates, haversine distance, status/tone maps
  navigation/       root stack + 5 tabs, typed routes
  screens/          auth, home, attendance, dpr, documents, defects, profile
  store/            AppContext: session, snapshot, mutations, derived state
  theme/            tokens
backend/
  app/
    main.py         routes
    models.py       SQLAlchemy tables
    schemas.py      request/response models (camelCase on the wire)
    rules.py        geofence + work-date maths, API error shape
    security.py     pbkdf2 passwords, HMAC bearer tokens
    seed.py         demo site, users, three days of history
```

## Server-enforced rules

The app never decides these locally — `backend/` does, so no client can bypass them:

- geofence radius, GPS accuracy limit (100 m), mock-location rejection
- one attendance record per user per work date
- check-out blocked unless a DPR exists for that user/site/date
- engineer/supervisor-only vehicle receiving
- admin-only assign / reject / close on defects
- every defect status change appends an event with actor and timestamp
- idempotent creates keyed on `X-Client-Uuid`

Errors come back as `{"detail": {"code", "message"}}`; the client throws `ApiError` with that
code and the screens display the message unchanged.

## Known limitations of this build

- Photos/PDFs are uploaded to local disk (`backend/uploads`) by default and served only via the
  authenticated `GET /v1/media/{name}` endpoint (records store relative paths); set `S3_BUCKET`
  (+ region/endpoint) to store in S3-compatible object storage with presigned downloads instead.
- Admins can create sites, team users (and deactivate them) and checklist templates from
  Profile → Site admin. Data visibility is still scoped to the signed-in user's own site.
- Offline use: the last snapshot is cached on-device and mutations (check-in/out, DPR, receipts,
  handovers, checklists, defects) queue in an outbox with stable idempotency UUIDs and replay on
  reconnect. Queued check-ins/DPRs keep their original capture timestamp.
- In-app notifications inbox exists (bell on Home). Expo push is wired best-effort (device tokens
  register on sign-in; the server nudges via the Expo push service) but needs a physical
  dev/release build with an EAS `projectId` — Expo Go cannot receive remote push. The daily
  email digest is not wired.
- Alembic is configured (`backend/migrations/`): run `alembic upgrade head` for production;
  local demo still boots via `create_all` + seed (unique indexes are repaired in-place for
  older SQLite files). No token refresh/revocation (30-day stateless tokens, login rate-limited).
- Web works for development/preview (`npm run web`, `react-dom` + `react-native-web` installed;
  `npx expo export --platform web` bundles cleanly). The production target remains Android/iOS —
  on web the token falls back to AsyncStorage and push registration is a no-op.
- Plain HTTP for local development; set `EXPO_PUBLIC_API_BASE_URL` to an HTTPS URL for any
  deployed/release build (see `eas.json` profiles). Release builds also need store accounts.

## Troubleshooting

| Symptom | Cause |
|---|---|
| “Can’t reach the site server” | API not running, wrong `EXPO_PUBLIC_API_BASE_URL`, or phone not on the same Wi-Fi |
| Login returns `NETWORK` on a physical device | Server started without `--host 0.0.0.0` |
| `OUTSIDE_GEOFENCE` while on site | GPS accuracy is high but position is off — wait for a better fix; radius is 250 m |
| App opens on the login screen after a server restart | Sessions are fine; the token may be from a previous `SECRET_KEY`. Sign in again |
