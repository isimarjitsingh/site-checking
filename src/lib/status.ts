import type {
  DefectSeverity,
  DefectStatus,
  DprStatus,
  HandoverStatus,
  ReceiptStatus,
} from '../api/types';
import type { Tone } from '../components/ui';

export const defectStatusMeta: Record<DefectStatus, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'danger' },
  assigned: { label: 'Assigned', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
  rejected: { label: 'Rejected', tone: 'neutral' },
};

export const severityMeta: Record<DefectSeverity, { label: string; tone: Tone }> = {
  blocker: { label: 'Blocker', tone: 'danger' },
  high: { label: 'High', tone: 'danger' },
  medium: { label: 'Medium', tone: 'warning' },
  low: { label: 'Low', tone: 'neutral' },
};

export const dprStatusMeta: Record<DprStatus, { label: string; tone: Tone }> = {
  submitted: { label: 'Submitted', tone: 'info' },
  needs_revision: { label: 'Needs revision', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
};

export const handoverStatusMeta: Record<HandoverStatus, { label: string; tone: Tone }> = {
  pending_ack: { label: 'Awaiting ack', tone: 'warning' },
  acknowledged: { label: 'Acknowledged', tone: 'success' },
  disputed: { label: 'Disputed', tone: 'danger' },
};

export const receiptStatusMeta: Record<ReceiptStatus, { label: string; tone: Tone }> = {
  active: { label: 'Received', tone: 'success' },
  void: { label: 'Void', tone: 'neutral' },
};
