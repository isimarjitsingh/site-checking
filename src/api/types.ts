export type Role = 'admin' | 'engineer' | 'supervisor' | 'staff';

export interface User {
  id: string;
  name: string;
  phone: string;
  role: Role;
  siteId: string;
  active: boolean;
}

export interface Site {
  id: string;
  name: string;
  code: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  timezone: string;
}

export interface Coords {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  mocked: boolean;
}

export type AttendanceStatus = 'open' | 'closed' | 'admin_corrected';

export interface Attendance {
  id: string;
  userId: string;
  siteId: string;
  workDate: string; // YYYY-MM-DD, site timezone
  checkInAt: string; // ISO
  checkOutAt: string | null;
  checkInCoords: Coords;
  checkOutCoords: Coords | null;
  distanceM: number;
  source: 'online' | 'offline_sync';
  status: AttendanceStatus;
  overrideReason: string | null;
  clientUuid: string;
}

export type DprStatus = 'submitted' | 'needs_revision' | 'approved';

export interface DPR {
  id: string;
  userId: string;
  siteId: string;
  workDate: string;
  workDone: string;
  manpower: Record<string, number>;
  materialUsed: string;
  issues: string;
  weather: string;
  photos: string[];
  submittedAt: string;
  status: DprStatus;
  revisionNo: number;
  clientUuid: string;
}

export type ReceiptStatus = 'active' | 'void';

export interface VehicleReceipt {
  id: string;
  siteId: string;
  vehicleNo: string;
  challanNo: string;
  lrNo: string;
  supplier: string;
  material: string;
  qty: number;
  uom: string;
  invoiceNo: string;
  gate: string;
  receivedAt: string;
  receivedBy: string;
  photos: string[];
  status: ReceiptStatus;
  clientUuid: string;
}

export type HandoverStatus = 'pending_ack' | 'acknowledged' | 'disputed';

export interface HandoverItem {
  id: string;
  material: string;
  qty: number;
  uom: string;
}

export interface Handover {
  id: string;
  siteId: string;
  fromUserId: string;
  toPartyName: string;
  toPartyCompany: string;
  toUserId: string | null;
  items: HandoverItem[];
  photos: string[];
  status: HandoverStatus;
  acknowledgedAt: string | null;
  ackMethod: 'in_app' | 'otp' | null;
  notes: string;
  createdAt: string;
  clientUuid: string;
}

export type ChecklistResult = 'pass' | 'fail' | 'na';

export interface ChecklistItem {
  id: string;
  seq: number;
  description: string;
  result: ChecklistResult | null;
  remark: string;
  photo: string | null;
}

export interface ChecklistTemplate {
  id: string;
  name: string;
  type: string;
  items: { seq: number; description: string }[];
}

export interface Checklist {
  id: string;
  templateId: string;
  templateName: string;
  siteId: string;
  location: string;
  activity: string;
  assignedTo: string;
  items: ChecklistItem[];
  status: 'draft' | 'submitted' | 'reviewed';
  submittedAt: string | null;
  clientUuid: string;
}

export type DefectSeverity = 'low' | 'medium' | 'high' | 'blocker';
export type DefectStatus = 'open' | 'assigned' | 'in_progress' | 'resolved' | 'closed' | 'rejected';

export interface DefectEvent {
  id: string;
  fromStatus: DefectStatus | null;
  toStatus: DefectStatus;
  actorId: string;
  note: string;
  at: string;
}

export interface Defect {
  id: string;
  code: string;
  siteId: string;
  reportedBy: string;
  assignedTo: string | null;
  material: string;
  description: string;
  severity: DefectSeverity;
  category: string;
  location: string;
  supplier: string;
  dueDate: string | null;
  status: DefectStatus;
  photos: string[];
  events: DefectEvent[];
  createdAt: string;
  clientUuid: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface Snapshot {
  site: Site;
  attendance: Attendance[];
  dprs: DPR[];
  receipts: VehicleReceipt[];
  handovers: Handover[];
  checklists: Checklist[];
  defects: Defect[];
  templates: ChecklistTemplate[];
  notifications: Notification[];
  users: User[];
  today: string;
}

export interface Session {
  token: string;
  user: User;
}
