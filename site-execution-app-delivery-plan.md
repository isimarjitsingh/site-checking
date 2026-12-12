# Site Execution App — Week-by-Week Delivery Plan

Companion to `site-execution-app-system-design-v2.md`. This expands section 9 (Build plan) into
tasks, milestones, exit criteria and dependencies.

---

## 1. Plan assumptions (read this first)

The 11-week schedule holds only under these assumptions. Each one you cannot meet pushes the date:

| Assumption | Impact if false |
|---|---|
| Team = 1 backend, 1 React Native, 1 React/dashboard (part-time from W4), QA part-time from W5 | Solo developer: **add ~8–10 weeks**, not 3–4 |
| Client answers the 4 blocking questions before W3 | Each unanswered day slips the gate test by a day |
| At least one real site's coordinates, radius and staff list available by W2 | Check-in cannot be tested on real geometry |
| Store accounts (Apple Developer, Google Play) exist or are applied for in W1 | **Adds 2–4 weeks**, cannot be compressed |
| Concrete checklist form provided by client by end of W5 | Week 7 slips by the delay |
| Push credentials (FCM/APNs/Expo) and SMS provider by W7 | Notifications slip to W8+ |

**Calendar example**, assuming a Monday 14 Dec 2026 start:

| Week | Dates | Note |
|---|---|---|
| 1 | 14–18 Dec | |
| 2 | 21–25 Dec | Christmas week — expect ~70% capacity |
| 3 | 28 Dec–1 Jan | New Year week — expect ~60% capacity |
| 4 | 4–8 Jan | |
| 5 | 11–15 Jan | |
| 6 | 18–22 Jan | |
| 7 | 25–29 Jan | |
| 8 | 1–5 Feb | |
| 9 | 8–12 Feb | Code freeze for pilot |
| 10 | 15–19 Feb | **Pilot week** |
| 11 | 22–26 Feb | Rollout |
| 12–13 | Mar | Hypercare (outside the original 11 weeks) |

If the festive weeks cannot be staffed, either start 4 Jan 2027 or add one buffer week — do **not**
compress W9–W11, which is where all the risk lives. With the calendar below, the realistic launch
window is **last week of Feb 2027**.

---

## 2. Dependency graph

```
Client decisions (Q1–Q4) ──┐
Store accounts ────────────┼─► W1–2 Foundations ──► W3–4 Attendance + DPR + gate
S3 bucket / domain / email ┘         │                        │
                                     │                        ▼
                                     │                 W5–6 Receipts + Handovers
                                     │                        │
SMS provider (OTP) ──────────────────┼────────────────────────┤
Checklist form from client ──────────┼────────────────────────┴─► W7 Checklists
FCM/APNs + Expo ─────────────────────┼──────────────────────────► W8 Defects + Dashboard
                                     │
Real site geofences + staff list ────┴──► W3 test data ──► W10 Pilot ──► W11 Launch
```

**Critical path:** decisions → schema → attendance/DPR/gate → offline sync → pilot → store review.
Vehicle receipts, handovers and checklists are parallelizable only if the team supports it; in a
2-person build they are sequential and the weeks are a floor, not a target.

---

## 3. Week-by-week detail

### Week 1 — Foundations (backend + app shell)

| Task | Owner |
|---|---|
| PostgreSQL schema from §4 of the design, as versioned migrations | Backend |
| `users`, `sites`, `site_members`, `audit_log` — plus the permission module | Backend |
| Login, refresh, token rotation; `/v1` routing and error envelope | Backend |
| App shell: navigation, session storage, API client with retry hooks | RN |
| Dashboard shell, login screen, staff + site CRUD screens | React |
| Create S3 bucket (private), domain, TLS; open store accounts | DevOps |
| Push client decisions 1–4 to the client in writing | PM |

**Exit criteria:** admin can create a site with coordinates and a staff member; that staff member
logs in on a physical device and sees an empty home screen.

### Week 2 — Roles, uploads, notification plumbing → **M1: Foundations**

| Task | Owner |
|---|---|
| `files` table + `upload-url` / `confirm` / signed-URL endpoints with authorization | Backend |
| `device_tokens`, `notifications` tables + register endpoint | Backend |
| `defect_events`, `vehicle_receipts`, `handovers`, `checklists` migrations (structure only) | Backend |
| Gate: permission matrix enforced server-side for every route | Backend |
| App: profile, site list, offline storage layer choice proven with a spike | RN |
| Dashboard: user/site management complete, role guards | React |

**M1 exit criteria:** every table from the design exists as a migration; a file uploads end-to-end
and is readable only by its owning site; privileges verified by a negative test per role
(staff calling an admin endpoint gets 403).

### Week 3 — Attendance

| Task | Owner |
|---|---|
| `attendance` with `work_date`, unique constraint, explicit GPS columns | Backend |
| Distance/accuracy/mock validation + rejected-attempt logging | Backend |
| Offline queue with `client_uuid` + idempotency on check-in | Backend + RN |
| Check-in screen: GPS, accuracy feedback, geofence error messages | RN |
| Site timezone handling; night-shift decision implemented (**depends on client Q2**) | Backend |

**Exit criteria:** check-in succeeds inside the radius, is rejected outside it, and a check-in made
in airplane mode syncs exactly once when the network returns (verified by replaying the same
request three times and counting rows).

### Week 4 — DPR and the check-out gate → **M2: Attendance + DPR core**

| Task | Owner |
|---|---|
| `dprs` keyed on `(user_id, site_id, work_date)`, revisions, review states | Backend |
| Check-out endpoint with the gate + admin override + exception queue + audit row | Backend |
| DPR screen: work done, manpower, material, issues, photos, draft/save | RN |
| Check-out screen with the block message naming the action | RN |
| Attendance list + override screen + exception queue | React |
| **Internal demo to client** at end of week | PM |

**M2 exit criteria:** a user with no DPR cannot check out; the message explains why; the admin can
override with a reason and the action appears in the audit log and exception queue.

This is the milestone where the client sees real value. Use it to lock Q1 and Q2 in practice, not
on paper.

### Week 5 — Vehicle receiving

| Task | Owner |
|---|---|
| `vehicle_receipts` endpoints, role check (engineer/supervisor only), void flow | Backend |
| Receipt screen: vehicle, challan, LR, supplier, material, qty/uom, 4 photo slots | RN |
| Receipts list with filters (date, supplier, vehicle) | React |
| Push for "new receipt" to admin (if push credentials are ready) | Backend |

**Depends on:** SMS not needed yet; S3 from W1; **client Q10** (PO reconciliation) before week end.

### Week 6 — Handovers → **M3: Documents**

| Task | Owner |
|---|---|
| `handovers` with from/to party, line items, status machine | Backend |
| Acknowledgement endpoint: in-app confirm + OTP to receiver's phone | Backend |
| SMS provider integrated, OTP template approved, cost per handover estimated | DevOps |
| Handover create screen + acknowledgement screen for the receiving party | RN |
| Pending-acknowledgement list on the dashboard | React |

**M3 exit criteria:** a handover created by A is acknowledged by B via OTP, the acknowledgement is
visible to both, and an unacknowledged handover older than the threshold appears on the dashboard.

**Depends on:** SMS provider (new dependency, lead time 2–5 days), **client Q7**.

### Week 7 — Checklists and inspection reports

| Task | Owner |
|---|---|
| `checklist_templates`, `checklists`, `checklist_items` + endpoints | Backend |
| Concrete checklist template seeded from the client's real form | Backend |
| Offline checklist runner: pass/fail/NA, remark, per-item photo, submit | RN |
| Template management (admin) + review screen | React |
| `documents` narrowed to inspection reports with structured metadata | Backend |

**Depends on:** the client's actual concrete checklist form by end of week 5 (**client Q4**). If that
does not arrive, ship inspection-report uploads only and move templated checklists past launch —
decide on the Friday, do not absorb the slip silently.

### Week 8 — Defects, dashboard, notifications, exports → **M4: Feature complete**

| Task | Owner |
|---|---|
| `defects` with code, severity, due date, links to receipts/materials | Backend |
| `defect_events` on every transition; resolved requires proof photo | Backend |
| Defect screens: report with photos + location, list, detail, status actions | RN |
| Assignment + close + overdue flags on dashboard | React |
| Scheduled jobs: DPR cutoff reminder, DPR cutoff+30, handbook overdue, daily 21:00 digest | Backend |
| CSV/PDF export for attendance, DPR, defects | Backend |

**M4 exit criteria:** all seven requirements demonstrable end-to-end on a device and in the
dashboard; the daily digest email arrives with real data.

### Week 9 — Hardening → **M5: Release candidate (code freeze)**

| Task | Owner |
|---|---|
| Offline conflict rules, retry/backoff, sync-status UI per item | RN + Backend |
| Photo compression and size caps verified on low-end Android | RN |
| Security pass: negative tests per role, signed-URL authorization, rate limits, EXIF strip | Backend |
| Load sanity: 100 concurrent check-ins at 8 a.m. | Backend |
| Restore-from-backup drill (a backup that has never been restored is not a backup) | DevOps |
| Full regression run; store submission assets (screenshots, privacy policy, data-safety form) | QA + PM |

**M5 exit criteria:** zero known data-loss paths in sync; every P1 bug closed; app builds submitted
to internal testing tracks on both stores.

### Week 10 — Pilot (one site, 5–10 real users) — **M6a**

| Task | Owner |
|---|---|
| Onboard one site: real staff, real geofence, one engineer, one supervisor | PM |
| Watch every check-in/check-out live for the first two days | All |
| Daily 15-minute call with site staff; log every friction point | PM |
| Fix: GPS accuracy on real devices, message wording, missing fields, slow uploads | Dev |
| Measure: check-in success %, DPR compliance %, sync failures, upload failures | QA |

**Pilot go/no-go to continue to rollout** (all must hold):
1. Check-in success rate ≥ 98% of attempts on the real site.
2. Zero duplicate attendance records or duplicate DPRs from retries.
3. Zero lost uploads across a full offline/online cycle.
4. At least one full day where check-out was blocked and then correctly unblocked by a DPR.
5. Staff can complete check-in + DPR unassisted after one demonstration.

If any fails, **extend the pilot a week** and move rollout. Do not launch on a failed criterion.

### Week 11 — Rollout — **M6b: Launch**

| Task | Owner |
|---|---|
| Fix pilot P1s; final regression | All |
| Roll out remaining sites in batches (one site per day, not all at once) | PM |
| Staff onboarding material: 1-page check-in/DPR guide in local language if needed | PM |
| Production monitoring: error tracking, sync-failure alert, backup verification | DevOps |
| Store release to production after review passes | PM |

### Weeks 12–13 — Hypercare (recommended, outside the original 11 weeks)

Daily triage of field issues, usage report against the dashboard tiles, and a written handover
document. Budget this; the first two weeks after launch generate more support load than the pilot.

---

## 4. Milestone summary

| ID | Milestone | End of | Gate |
|---|---|---|---|
| M0 | Client decisions 1–4 answered in writing | before W3 | Blocks gate logic and schema |
| M1 | Foundations: schema, auth, roles, uploads, admin CRUD | W2 | Negative permission tests pass |
| M2 | Attendance + DPR + check-out gate | W4 | Gate + override + audit demonstrated |
| M3 | Vehicle receipts + handovers with acknowledgement | W6 | OTP acknowledgement end-to-end |
| M4 | Feature complete: checklists, defects, dashboard, notifications, exports | W8 | All 7 requirements demoable |
| M5 | Release candidate, code freeze | W9 | Zero P1s, restore drill done, store builds live |
| M6a | Pilot exit | W10 | 5 go/no-go criteria above |
| M6b | Rollout complete | W11 | Batched rollout, monitoring live |
| M7 | Hypercare exit | W13 | Support ticket rate declining, handover doc delivered |

---

## 5. Hard dependencies and owners

| Dependency | Needed by | Owner | If late |
|---|---|---|---|
| Answers to Q1 (DPR cardinality), Q2 (sessions/day, night shift), Q3 (offline check-in), Q4 (checklists) | W3 start | Client | Gate logic is guesswork; rework in W4 |
| Apple/Google developer accounts | W1 | Client/PM | Launch slips 2–4 weeks, unrecoverable |
| Site coordinates, radius, staff list, roles | W2 | Client | W3 testing on fake geometry only |
| S3 bucket + credentials, domain, SPF/DKIM for sender domain | W1 | DevOps | Uploads and digest cannot be tested |
| SMS provider + OTP template approval | W5 | DevOps | W6 handover acknowledgement slips |
| Concrete checklist form | end of W5 | Client | W7 templated tier cut or slipped |
| FCM/APNs/Expo push credentials | W7 | DevOps | W8 notifications slip |
| Pilot site staff availability | W10 | Client | Pilot meaninglessly small |

---

## 6. Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Store review rejection (data-safety form, privacy policy, background location justification) | Medium | High | Submit to internal track W9; write privacy policy W8; avoid background location entirely in v1 |
| Client decisions arrive late | High | High | Send written question list in W1; treat unanswered at W3 as "proceed with v2 recommendation, confirm later" |
| GPS accuracy on real sites worse than assumed | Medium | Medium | Accuracy threshold configurable; rejected attempts logged as exceptions, not discarded |
| Photo upload volume burns staff mobile data | Medium | Medium | Compression cap, Wi-Fi-only option, show queued size |
| Low-end Android devices crash the checklist runner | Medium | Medium | Test on one low-end device from W7 |
| Offline duplicates despite idempotency | Low | High | Replay tests in W3 and W9; server-side upsert on `client_uuid` |
| SMS OTP cost per handover surprises the client | Low | Low | Estimate volume in W6, get approval before enabling |
| Pilot site does not cooperate | Medium | High | Name the site and a champion in W2, not W9 |
| Scope creep ("can it also do payroll/BOQ?") | High | High | De-scope list below, agreed in W1 |

### De-scope order, if the schedule slips

Cut from the bottom, in this order, and say so out loud:

1. Templated checklists (keep inspection-report uploads).
2. OTP acknowledgement on handovers (keep in-app confirm).
3. PDF exports (keep CSV).
4. Defect severity/due-date SLA flags (keep the event log).
5. Vehicle receipt PO reconciliation.

Never cut: the check-out gate, idempotency, offline check-in, or the audit log.

---

## 7. Definition of done (applies to every week)

- Migrations reviewed and reversible.
- Permission negative test written for every new endpoint.
- Works on one low-end Android device and one iPhone.
- Offline path exercised for anything that can be queued.
- New scheduled jobs have an alert if they fail to run.
- Changelog entry, and the client-visible behaviour described in one sentence.
