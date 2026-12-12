import { request, setToken, uploadPhotos } from './http';
import {
  Attendance,
  Checklist,
  ChecklistItem,
  Coords,
  DPR,
  Defect,
  DefectSeverity,
  DefectStatus,
  Handover,
  HandoverItem,
  Session,
  Site,
  Snapshot,
  User,
  VehicleReceipt,
} from './types';
import { uuid } from '../lib/utils';

/**
 * Client for the FastAPI service in `backend/`.
 *
 * Every screen goes through `src/store/AppContext.tsx` → these functions, which map 1:1 onto
 * the REST endpoints. Server-side rules (geofence, DPR-gated check-out, role permissions,
 * idempotency) live in `backend/app/rules.py` and `backend/app/main.py`; this file only
 * transports payloads and surfaces `ApiError` codes the UI already displays.
 */

export { ApiError } from './http';
export { API_BASE_URL } from './config';

export const MANPOWER_TRADES = [
  'Mason',
  'Helper',
  'Carpenter',
  'Steel fixer',
  'Electrician',
  'Plumber',
];

export const WEATHER_OPTIONS = ['Clear', 'Cloudy', 'Rain', 'Windy', 'Extreme heat'];

export const RECEIPT_UOMS = ['Nos', 'Bags', 'MT', 'Cu.m', 'Sq.m', 'Ltr'];

export const DEFECT_CATEGORIES = [
  'Material defect',
  'Workmanship',
  'Drawing mismatch',
  'Safety',
  'Delay',
  'Other',
];

/* ------------------------------- auth ---------------------------------- */

export async function login(phone: string, password: string): Promise<Session> {
  const session = await request<Session>('/v1/auth/login', {
    method: 'POST',
    body: { phone, password },
  });
  await setToken(session.token);
  return session;
}

/** Drops the local bearer token. The server token is stateless, so this is client-side only. */
export async function logout(): Promise<void> {
  await setToken(null);
}

/* ----------------------------- snapshot -------------------------------- */

export async function getSnapshot(): Promise<Snapshot> {
  return request<Snapshot>('/v1/snapshot');
}

export async function siteOf(): Promise<Site> {
  return request<Site>('/v1/site');
}

/* ---------------------------- attendance ------------------------------- */

export async function checkIn(
  coords: Coords,
  clientUuid: string = uuid(),
  capturedAt?: string,
): Promise<Attendance> {
  return request<Attendance>('/v1/attendance/check-in', {
    method: 'POST',
    body: { coords, clientUuid, capturedAt },
  });
}

export async function checkOut(coords: Coords, capturedAt?: string): Promise<Attendance> {
  return request<Attendance>('/v1/attendance/check-out', {
    method: 'POST',
    body: { coords, capturedAt },
  });
}

/** Admin: close an open attendance without a DPR, with a mandatory reason (audited). */
export async function overrideCheckout(attendanceId: string, reason: string): Promise<Attendance> {
  return request<Attendance>(`/v1/attendance/${attendanceId}/override`, {
    method: 'POST',
    body: { reason },
  });
}

/* -------------------------------- DPR ---------------------------------- */

export interface DprInput {
  workDone: string;
  manpower: Record<string, number>;
  materialUsed: string;
  issues: string;
  weather: string;
  photos: string[];
  capturedAt?: string;
}

export async function submitDpr(
  input: DprInput,
  clientUuid: string = uuid(),
): Promise<DPR> {
  const photos = await uploadPhotos(input.photos);
  return request<DPR>('/v1/dprs', {
    method: 'POST',
    body: { ...input, photos, clientUuid },
  });
}

/** Admin (owner) review of a submitted DPR. */
export async function reviewDpr(
  dprId: string,
  status: 'approved' | 'needs_revision',
  note = '',
): Promise<DPR> {
  return request<DPR>(`/v1/dprs/${dprId}/review`, {
    method: 'POST',
    body: { status, note },
  });
}

/* ---------------------------- vehicle receipts -------------------------- */

export type ReceiptInput = Omit<
  VehicleReceipt,
  'id' | 'siteId' | 'receivedAt' | 'receivedBy' | 'status' | 'clientUuid'
> & { capturedAt?: string };

export async function createReceipt(
  input: ReceiptInput,
  clientUuid: string,
): Promise<VehicleReceipt> {
  const photos = await uploadPhotos(input.photos);
  return request<VehicleReceipt>('/v1/receipts', {
    method: 'POST',
    body: { ...input, photos },
    headers: { 'X-Client-Uuid': clientUuid },
  });
}

/** Admin-only void (entries are never deleted, only voided). */
export async function voidReceipt(receiptId: string): Promise<VehicleReceipt> {
  return request<VehicleReceipt>(`/v1/receipts/${receiptId}/void`, { method: 'POST' });
}

/* ------------------------------ handovers ------------------------------- */

export interface HandoverInput {
  toUserId: string | null;
  toPartyName: string;
  toPartyCompany: string;
  items: HandoverItem[];
  notes: string;
  photos: string[];
  capturedAt?: string;
}

export async function createHandover(
  input: HandoverInput,
  clientUuid: string,
): Promise<Handover> {
  const photos = await uploadPhotos(input.photos);
  return request<Handover>('/v1/handovers', {
    method: 'POST',
    body: { ...input, photos },
    headers: { 'X-Client-Uuid': clientUuid },
  });
}

export async function acknowledgeHandover(
  handoverId: string,
  method: 'in_app' | 'otp',
): Promise<Handover> {
  return request<Handover>(`/v1/handovers/${handoverId}/ack`, {
    method: 'POST',
    body: { method },
  });
}

/* ------------------------------ checklists ------------------------------ */

export interface ChecklistInput {
  templateId: string;
  templateName: string;
  location: string;
  activity: string;
  items: {
    seq: number;
    description: string;
    result: 'pass' | 'fail' | 'na';
    remark: string;
    photo: string | null;
  }[];
  capturedAt?: string;
}

export async function submitChecklist(
  input: ChecklistInput,
  clientUuid: string,
): Promise<Checklist> {
  const items: ChecklistItem[] = await Promise.all(
    input.items.map(async (item) => ({
      id: `${clientUuid}-${item.seq}`,
      seq: item.seq,
      description: item.description,
      result: item.result,
      remark: item.remark,
      photo: item.photo ? (await uploadPhotos([item.photo]))[0] : null,
    })),
  );
  return request<Checklist>('/v1/checklists', {
    method: 'POST',
    body: { ...input, items },
    headers: { 'X-Client-Uuid': clientUuid },
  });
}

/* ------------------------------- defects -------------------------------- */

export interface DefectInput {
  material: string;
  description: string;
  severity: DefectSeverity;
  category: string;
  location: string;
  supplier: string;
  photos: string[];
  capturedAt?: string;
}

export async function createDefect(
  input: DefectInput,
  clientUuid: string,
): Promise<Defect> {
  const photos = await uploadPhotos(input.photos);
  return request<Defect>('/v1/defects', {
    method: 'POST',
    body: { ...input, photos },
    headers: { 'X-Client-Uuid': clientUuid },
  });
}

export interface DefectStatusExtra {
  assignedTo?: string;
  dueDate?: string;
  /** Local photo URIs — uploaded first; the server stores the returned paths. */
  photos?: string[];
}

export async function setDefectStatus(
  defectId: string,
  toStatus: DefectStatus,
  note: string,
  extra: DefectStatusExtra = {},
): Promise<Defect> {
  const photos = extra.photos ? await uploadPhotos(extra.photos) : undefined;
  return request<Defect>(`/v1/defects/${defectId}/status`, {
    method: 'POST',
    body: { status: toStatus, note, assignedTo: extra.assignedTo, dueDate: extra.dueDate, photos },
  });
}

/* ------------------------------- misc ----------------------------------- */

export async function markNotificationRead(notificationId: string): Promise<void> {
  await request<void>(`/v1/notifications/${notificationId}/read`, { method: 'POST' });
}

/* ------------------------------- admin CRUD ------------------------------ */

export interface SiteInput {
  name: string;
  code: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  timezone: string;
}

export async function listSites(): Promise<Site[]> {
  return request<Site[]>('/v1/admin/sites');
}

export async function createSite(input: SiteInput): Promise<Site> {
  return request<Site>('/v1/admin/sites', { method: 'POST', body: input });
}

export interface UserInput {
  name: string;
  phone: string;
  password: string;
  role: User['role'];
  siteId?: string;
}

export async function listAdminUsers(siteId?: string): Promise<User[]> {
  const q = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
  return request<User[]>(`/v1/admin/users${q}`);
}

export async function createUser(input: UserInput): Promise<User> {
  return request<User>('/v1/admin/users', { method: 'POST', body: input });
}

export async function deactivateUser(userId: string): Promise<User> {
  return request<User>(`/v1/admin/users/${userId}/deactivate`, { method: 'POST' });
}

export interface TemplateInput {
  name: string;
  type: string;
  items: string[];
}

export async function createTemplate(input: TemplateInput): Promise<unknown> {
  return request<unknown>('/v1/admin/templates', { method: 'POST', body: input });
}

/* ------------------------------- push devices ---------------------------- */

export async function registerDeviceToken(token: string, platform: 'android' | 'ios'): Promise<void> {
  await request<void>('/v1/devices/token', { method: 'POST', body: { token, platform } });
}

export async function unregisterDeviceToken(token: string, platform: 'android' | 'ios'): Promise<void> {
  await request<void>('/v1/devices/token', { method: 'DELETE', body: { token, platform } });
}

/** Demo-only: re-seeds the server database. Requires an admin session. */
export async function resetDemoData(): Promise<void> {
  await request<void>('/v1/demo/reset', { method: 'POST' });
}
