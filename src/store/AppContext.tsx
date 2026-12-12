import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import React from 'react';
import * as api from '../api/backend';
import { setUnauthorizedHandler } from '../api/http';
import { Attendance, Coords, DPR, DefectStatus, Snapshot, User } from '../api/types';
import { registerPushToken, unregisterPushToken } from '../lib/push';
import { uuid, workDate } from '../lib/utils';

const SESSION_KEY = '@site/session/v1';
const SNAPSHOT_KEY = '@site/snapshot/v1';
const OUTBOX_KEY = '@site/outbox/v1';

type OutboxKind =
  | 'checkIn'
  | 'checkOut'
  | 'dpr'
  | 'receipt'
  | 'handover'
  | 'ackHandover'
  | 'checklist'
  | 'defect'
  | 'defectStatus';

interface QueuedOp {
  id: string;
  kind: OutboxKind;
  payload: unknown;
  clientUuid: string;
  capturedAt: string;
}

interface AppContextValue {
  user: User | null;
  snapshot: Snapshot | null;
  booting: boolean;
  refreshing: boolean;
  /** Mutations waiting for connectivity (offline outbox). */
  pendingCount: number;
  signIn: (phone: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  flushOutbox: () => Promise<void>;
  checkIn: (coords: Coords) => Promise<Attendance>;
  checkOut: (coords: Coords) => Promise<Attendance>;
  overrideCheckout: (attendanceId: string, reason: string) => Promise<void>;
  submitDpr: (input: api.DprInput) => Promise<DPR>;
  reviewDpr: (id: string, status: 'approved' | 'needs_revision', note?: string) => Promise<void>;
  addReceipt: (input: api.ReceiptInput) => Promise<void>;
  voidReceipt: (id: string) => Promise<void>;
  addHandover: (input: api.HandoverInput) => Promise<void>;
  ackHandover: (id: string, method: 'in_app' | 'otp') => Promise<void>;
  submitChecklist: (input: api.ChecklistInput) => Promise<void>;
  reportDefect: (input: api.DefectInput) => Promise<void>;
  setDefectStatus: (
    id: string,
    status: DefectStatus,
    note: string,
    extra?: api.DefectStatusExtra,
  ) => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  resetDemo: () => Promise<void>;
  // derived
  /** Work date as the server defines it (site timezone), not the device clock. */
  today: string;
  todayAttendance: Attendance | null;
  todayDpr: DPR | null;
  canCheckOut: boolean;
  unreadNotifications: number;
}

const AppContext = React.createContext<AppContextValue | null>(null);

function isQueueable(e: unknown): boolean {
  return e instanceof api.ApiError && (e.code === 'NETWORK' || e.code === 'UPLOAD_FAILED');
}

async function executeOp(op: QueuedOp): Promise<void> {
  const p = op.payload as Record<string, unknown>;
  switch (op.kind) {
    case 'checkIn':
      await api.checkIn(p.coords as Coords, op.clientUuid, op.capturedAt);
      break;
    case 'checkOut':
      await api.checkOut(p.coords as Coords, op.capturedAt);
      break;
    case 'dpr':
      await api.submitDpr(
        { ...(p.input as api.DprInput), capturedAt: op.capturedAt },
        op.clientUuid,
      );
      break;
    case 'receipt':
      await api.createReceipt(
        { ...(p.input as api.ReceiptInput), capturedAt: op.capturedAt },
        op.clientUuid,
      );
      break;
    case 'handover':
      await api.createHandover(
        { ...(p.input as api.HandoverInput), capturedAt: op.capturedAt },
        op.clientUuid,
      );
      break;
    case 'ackHandover':
      await api.acknowledgeHandover(p.id as string, 'in_app');
      break;
    case 'checklist':
      await api.submitChecklist(
        { ...(p.input as api.ChecklistInput), capturedAt: op.capturedAt },
        op.clientUuid,
      );
      break;
    case 'defect':
      await api.createDefect(
        { ...(p.input as api.DefectInput), capturedAt: op.capturedAt },
        op.clientUuid,
      );
      break;
    case 'defectStatus':
      await api.setDefectStatus(
        p.id as string,
        p.status as DefectStatus,
        p.note as string,
        (p.extra as api.DefectStatusExtra | undefined) ?? {},
      );
      break;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null);
  const [snapshot, setSnapshot] = React.useState<Snapshot | null>(null);
  const [booting, setBooting] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [pendingCount, setPendingCount] = React.useState(0);
  const outboxRef = React.useRef<QueuedOp[]>([]);
  const userRef = React.useRef<User | null>(null);
  const pushTokenRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    userRef.current = user;
  }, [user]);

  const persistOutbox = React.useCallback(async () => {
    setPendingCount(outboxRef.current.length);
    try {
      await AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(outboxRef.current));
    } catch {
      // storage full/unavailable — the in-memory queue still works this session
    }
  }, []);

  const enqueue = React.useCallback(
    async (op: QueuedOp) => {
      if (!outboxRef.current.some((o) => o.id === op.id)) {
        outboxRef.current = [...outboxRef.current, op];
        await persistOutbox();
      }
    },
    [persistOutbox],
  );

  const applySnapshot = React.useCallback((next: Snapshot) => {
    setSnapshot(next);
    void AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next)).catch(() => undefined);
  }, []);

  const load = React.useCallback(async () => {
    const next = await api.getSnapshot();
    applySnapshot(next);
  }, [applySnapshot]);

  const flushOutbox = React.useCallback(async () => {
    if (outboxRef.current.length === 0) return;
    let progressed = false;
    while (outboxRef.current.length > 0) {
      const op = outboxRef.current[0];
      try {
        await executeOp(op);
        outboxRef.current = outboxRef.current.slice(1);
        progressed = true;
      } catch (e) {
        const code = e instanceof api.ApiError ? e.code : 'NETWORK';
        // Terminal rejections can never succeed on retry — drop rather than block the queue.
        if (
          ['VALIDATION', 'FORBIDDEN', 'NOT_FOUND', 'ALREADY_CHECKED_IN', 'ALREADY_CHECKED_OUT', 'INVALID_STATE'].includes(
            code,
          )
        ) {
          outboxRef.current = outboxRef.current.slice(1);
          progressed = true;
          continue;
        }
        break; // still offline / server unreachable — retry on next reconnect
      }
    }
    await persistOutbox();
    if (progressed) {
      try {
        await load();
      } catch {
        // synced but refresh failed; cached snapshot remains visible
      }
    }
  }, [load, persistOutbox]);

  // Global 401 → sign out everywhere (registered once).
  React.useEffect(() => {
    setUnauthorizedHandler(() => {
      void (async () => {
        await AsyncStorage.multiRemove([SESSION_KEY, SNAPSHOT_KEY, OUTBOX_KEY]).catch(
          () => undefined,
        );
        outboxRef.current = [];
        setPendingCount(0);
        setUser(null);
        setSnapshot(null);
      })();
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Reconnect → flush the offline outbox, then refresh.
  React.useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      if (state.isConnected && userRef.current) {
        void flushOutbox().then(() => load().catch(() => undefined));
      }
    });
    return unsub;
  }, [flushOutbox, load]);

  React.useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(SESSION_KEY);
        const rawOutbox = await AsyncStorage.getItem(OUTBOX_KEY);
        if (rawOutbox) {
          try {
            outboxRef.current = JSON.parse(rawOutbox) as QueuedOp[];
            setPendingCount(outboxRef.current.length);
          } catch {
            outboxRef.current = [];
          }
        }
        if (raw) {
          const session = JSON.parse(raw) as { user: User };
          // Show the last cached snapshot immediately; replace it when the server answers.
          const cached = await AsyncStorage.getItem(SNAPSHOT_KEY);
          if (cached) {
            try {
              setSnapshot(JSON.parse(cached) as Snapshot);
            } catch {
              // corrupted cache — ignore, fresh load below
            }
          }
          setUser(session.user);
          try {
            const next = await api.getSnapshot();
            applySnapshot(next);
            void registerPushToken().then((t) => {
              pushTokenRef.current = t;
            });
          } catch (e) {
            const code = e instanceof api.ApiError ? e.code : 'NETWORK';
            const expired = code === 'SESSION_EXPIRED' || code === 'UNAUTHENTICATED' || code.startsWith('HTTP_401');
            if (expired) {
              await AsyncStorage.multiRemove([SESSION_KEY, SNAPSHOT_KEY, OUTBOX_KEY]);
              outboxRef.current = [];
              setPendingCount(0);
              setUser(null);
              setSnapshot(null);
              await api.logout();
            }
            // NETWORK and friends: keep the cached session + snapshot (offline use).
          }
          void flushOutbox();
        }
      } catch {
        await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
      } finally {
        setBooting(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearLocal = React.useCallback(async () => {
    await AsyncStorage.multiRemove([SESSION_KEY, SNAPSHOT_KEY, OUTBOX_KEY]).catch(
      () => undefined,
    );
    outboxRef.current = [];
    setPendingCount(0);
  }, []);

  const signIn = React.useCallback(
    async (phone: string, password: string) => {
      const session = await api.login(phone, password);
      await clearLocal();
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
      setUser(session.user);
      userRef.current = session.user;
      await load();
      pushTokenRef.current = await registerPushToken();
    },
    [clearLocal, load],
  );

  const signOut = React.useCallback(async () => {
    await unregisterPushToken(pushTokenRef.current).catch(() => undefined);
    pushTokenRef.current = null;
    await clearLocal();
    await api.logout();
    setUser(null);
    userRef.current = null;
    setSnapshot(null);
  }, [clearLocal]);

  const refresh = React.useCallback(async () => {
    if (!userRef.current) return;
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  /**
   * Runs a mutation with a stable client UUID + capture timestamp. On network failure the
   * operation is queued in the offline outbox and replayed verbatim on reconnect, so a retry
   * can never create a duplicate server-side.
   */
  const attemptRecord = React.useCallback(
    async <T,>(kind: OutboxKind, payload: unknown, fn: (uuid: string, capturedAt: string) => Promise<T>): Promise<T> => {
      if (!userRef.current) throw new api.ApiError('NO_SESSION', 'Sign in first.');
      const clientUuid = uuid();
      const capturedAt = new Date().toISOString();
      try {
        const result = await fn(clientUuid, capturedAt);
        try {
          await load();
        } catch {
          // mutation saved; a failed refresh must not look like a failure to the user
        }
        return result;
      } catch (e) {
        if (isQueueable(e)) {
          await enqueue({ id: clientUuid, kind, payload, clientUuid, capturedAt });
          throw new api.ApiError(
            'QUEUED',
            'No connection — saved on this device and will sync automatically when you are back online.',
          );
        }
        throw e;
      }
    },
    [enqueue, load],
  );

  const attemptVoid = React.useCallback(
    async (kind: OutboxKind, payload: unknown, fn: (uuid: string, capturedAt: string) => Promise<unknown>) => {
      if (!userRef.current) throw new api.ApiError('NO_SESSION', 'Sign in first.');
      const clientUuid = uuid();
      const capturedAt = new Date().toISOString();
      try {
        await fn(clientUuid, capturedAt);
      } catch (e) {
        if (isQueueable(e)) {
          await enqueue({ id: clientUuid, kind, payload, clientUuid, capturedAt });
          return; // queued — screens report it as saved; the pending badge shows the truth
        }
        throw e;
      }
      try {
        await load();
      } catch {
        // saved server-side; refresh failure is not a user-visible failure
      }
    },
    [enqueue, load],
  );

  const guard = React.useCallback(
    async (fn: () => Promise<unknown>) => {
      if (!userRef.current) throw new api.ApiError('NO_SESSION', 'Sign in first.');
      await fn();
      try {
        await load();
      } catch {
        // saved; refresh is best-effort
      }
    },
    [load],
  );

  const checkIn = React.useCallback(
    (coords: Coords) =>
      attemptRecord('checkIn', { coords }, (id, capturedAt) => api.checkIn(coords, id, capturedAt)),
    [attemptRecord],
  );

  const checkOut = React.useCallback(
    (coords: Coords) =>
      attemptRecord('checkOut', { coords }, (_id, capturedAt) => api.checkOut(coords, capturedAt)),
    [attemptRecord],
  );

  const submitDpr = React.useCallback(
    (input: api.DprInput) =>
      attemptRecord('dpr', { input }, (id, capturedAt) =>
        api.submitDpr({ ...input, capturedAt }, id),
      ),
    [attemptRecord],
  );

  const addReceipt = React.useCallback(
    (input: api.ReceiptInput) =>
      attemptVoid('receipt', { input }, (id, capturedAt) =>
        api.createReceipt({ ...input, capturedAt }, id),
      ),
    [attemptVoid],
  );

  const addHandover = React.useCallback(
    (input: api.HandoverInput) =>
      attemptVoid('handover', { input }, (id, capturedAt) =>
        api.createHandover({ ...input, capturedAt }, id),
      ),
    [attemptVoid],
  );

  const ackHandover = React.useCallback(
    (id: string, _method: 'in_app' | 'otp') =>
      attemptVoid('ackHandover', { id }, () => api.acknowledgeHandover(id, 'in_app')),
    [attemptVoid],
  );

  const submitChecklistRecord = React.useCallback(
    (input: api.ChecklistInput) =>
      attemptVoid('checklist', { input }, (id, capturedAt) =>
        api.submitChecklist({ ...input, capturedAt }, id),
      ),
    [attemptVoid],
  );

  const reportDefect = React.useCallback(
    (input: api.DefectInput) =>
      attemptVoid('defect', { input }, (id, capturedAt) =>
        api.createDefect({ ...input, capturedAt }, id),
      ),
    [attemptVoid],
  );

  const setDefectStatus = React.useCallback(
    (id: string, status: DefectStatus, note: string, extra?: api.DefectStatusExtra) =>
      attemptVoid('defectStatus', { id, status, note, extra }, () =>
        api.setDefectStatus(id, status, note, extra),
      ),
    [attemptVoid],
  );

  const overrideCheckout = React.useCallback(
    (attendanceId: string, reason: string) =>
      guard(() => api.overrideCheckout(attendanceId, reason)),
    [guard],
  );

  const reviewDpr = React.useCallback(
    (id: string, status: 'approved' | 'needs_revision', note?: string) =>
      guard(() => api.reviewDpr(id, status, note)),
    [guard],
  );

  const voidReceipt = React.useCallback(
    (id: string) => guard(() => api.voidReceipt(id)),
    [guard],
  );

  const markRead = React.useCallback(
    async (id: string) => {
      if (!userRef.current) return;
      await api.markNotificationRead(id);
      await load().catch(() => undefined);
    },
    [load],
  );

  const markAllRead = React.useCallback(async () => {
    const unread = (snapshot?.notifications ?? []).filter((n) => !n.readAt);
    for (const n of unread) {
      await api.markNotificationRead(n.id).catch(() => undefined);
    }
    await load().catch(() => undefined);
  }, [load, snapshot]);

  const resetDemo = React.useCallback(async () => {
    await api.resetDemoData();
    await signOut();
  }, [signOut]);

  const today = snapshot?.today ?? workDate();

  const todayAttendance = React.useMemo(() => {
    if (!snapshot) return null;
    return (
      snapshot.attendance.find(
        (a) => a.workDate === today && (!user || a.userId === user.id),
      ) ?? null
    );
  }, [snapshot, today, user]);

  const todayDpr = React.useMemo(() => {
    if (!snapshot) return null;
    return (
      snapshot.dprs.find((d) => d.workDate === today && (!user || d.userId === user.id)) ?? null
    );
  }, [snapshot, today, user]);

  const unreadNotifications = React.useMemo(
    () => (snapshot?.notifications ?? []).filter((n) => !n.readAt).length,
    [snapshot],
  );

  const value: AppContextValue = {
    user,
    snapshot,
    booting,
    refreshing,
    pendingCount,
    signIn,
    signOut,
    refresh,
    flushOutbox,
    checkIn,
    checkOut,
    overrideCheckout,
    submitDpr,
    reviewDpr,
    addReceipt,
    voidReceipt,
    addHandover,
    ackHandover,
    submitChecklist: submitChecklistRecord,
    reportDefect,
    setDefectStatus,
    markRead,
    markAllRead,
    resetDemo,
    today,
    todayAttendance,
    todayDpr,
    canCheckOut: Boolean(todayDpr && todayDpr.status !== 'needs_revision'),
    unreadNotifications,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = React.useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
