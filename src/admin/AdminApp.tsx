import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  DocumentSnapshot,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Activity,
  Award,
  Ban,
  Check,
  Clock,
  Copy,
  Crosshair,
  Download,
  Flag,
  Lock,
  LogIn,
  LogOut,
  MailCheck,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Monitor,
  Trash2,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  getIpPrefixTargets,
  ipPatternToDocId,
  sanitizeDeviceId,
  sanitizeIp,
} from '../lib/ipUtils';

const BOOTSTRAPPED_ADMIN_EMAIL = 'danieru.hakka@gmail.com';
const PAGE_SIZE = 50;

interface AccessLogItem {
  id: string;
  createdAtMs: number;
  dateKey: string;
  hour: number;
  deviceType: 'pc' | 'mobile';
  touchEnabled: boolean;
  viewport: string;
  language: string;
  pagePath: string;
  sessionId: string;
  ip: string;
  deviceId: string;
}

interface ClearRecordItem {
  id: string;
  createdAtMs: number;
  timeSec: number;
  score: number;
  kills: number;
  totalEnemies: number;
  treasures: number;
  totalTreasures: number;
  deviceType: 'pc' | 'mobile';
  touchEnabled: boolean;
  rbMode: boolean;
  sessionId: string;
  ip: string;
  deviceId: string;
  note: string;
}

interface BanGateItem {
  banned: boolean;
  updatedAtMs: number;
}

interface IpMarkItem {
  ip: string;
  marked: boolean;
  label: string;
  note: string;
  updatedAtMs: number;
}

interface DeviceMarkItem {
  deviceId: string;
  marked: boolean;
  label: string;
  note: string;
  updatedAtMs: number;
}

function toMillis(ts: unknown, fallbackMs = 0): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return fallbackMs;
}

function formatDateTime(ms: number): string {
  if (!ms) return '—';
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${y}/${m}/${day} ${hh}:${mm}:${ss}`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return m > 0 ? `${m}分${s}秒 (${sec.toFixed(1)}s)` : `${sec.toFixed(1)}秒`;
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows
    .map((cols) =>
      cols
        .map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
    .join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function mapAccessDoc(d: QueryDocumentSnapshot | DocumentSnapshot): AccessLogItem {
  const data = d.data() || {};
  const clientMs = typeof data.clientTimestampMs === 'number' ? data.clientTimestampMs : 0;
  return {
    id: d.id,
    createdAtMs: toMillis(data.createdAt, clientMs),
    dateKey: String(data.dateKey ?? ''),
    hour: Number(data.hour ?? 0),
    deviceType: data.deviceType === 'mobile' ? 'mobile' : 'pc',
    touchEnabled: Boolean(data.touchEnabled),
    viewport: String(data.viewport ?? ''),
    language: String(data.language ?? ''),
    pagePath: String(data.pagePath ?? '/'),
    sessionId: String(data.sessionId ?? ''),
    ip: String(data.ip ?? '—'),
    deviceId: String(data.deviceId ?? '—'),
  };
}

function mapClearDoc(d: QueryDocumentSnapshot | DocumentSnapshot): ClearRecordItem {
  const data = d.data() || {};
  return {
    id: d.id,
    createdAtMs: toMillis(data.createdAt, 0),
    timeSec: Number(data.timeSec ?? 0),
    score: Number(data.score ?? 0),
    kills: Number(data.kills ?? 0),
    totalEnemies: Number(data.totalEnemies ?? 0),
    treasures: Number(data.treasures ?? 0),
    totalTreasures: Number(data.totalTreasures ?? 0),
    deviceType: data.deviceType === 'mobile' ? 'mobile' : 'pc',
    touchEnabled: Boolean(data.touchEnabled),
    rbMode: Boolean(data.rbMode),
    sessionId: String(data.sessionId ?? ''),
    ip: String(data.ip ?? '—'),
    deviceId: String(data.deviceId ?? '—'),
    note: String(data.note ?? ''),
  };
}

function isActionableIp(ip: string): boolean {
  return Boolean(ip && ip !== '—' && ip !== 'unknown' && /^[0-9a-fA-F.:/*_-]{3,64}$/.test(ip));
}

function isActionableDeviceId(deviceId: string): boolean {
  return Boolean(
    deviceId &&
      deviceId !== '—' &&
      deviceId !== 'dev_unknown' &&
      /^[a-zA-Z0-9_-]{8,64}$/.test(deviceId)
  );
}

function isIpPattern(ipOrPattern: string): boolean {
  return ipOrPattern.includes('*') || ipOrPattern.includes('/');
}

function getEffectiveIpBanStatus(
  ip: string,
  ipBans: Record<string, BanGateItem>
): { banned: boolean; matchedLabel: string | null } {
  if (!isActionableIp(ip)) return { banned: false, matchedLabel: null };
  if (isIpPattern(ip)) {
    const key = ipPatternToDocId(ip);
    return {
      banned: Boolean(ipBans[key]?.banned),
      matchedLabel: ipBans[key]?.banned ? '帯域アク禁' : null,
    };
  }
  const targets = getIpPrefixTargets(ip);
  if (targets.exactKey !== 'ip_unknown' && ipBans[targets.exactKey]?.banned) {
    return { banned: true, matchedLabel: 'アク禁' };
  }
  if (targets.narrow && ipBans[targets.narrow.key]?.banned) {
    return { banned: true, matchedLabel: '広域禁(/24)' };
  }
  if (targets.wide && ipBans[targets.wide.key]?.banned) {
    return { banned: true, matchedLabel: '広域禁(/16)' };
  }
  return { banned: false, matchedLabel: null };
}

export default function AdminApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  const [tab, setTab] = useState<'clears' | 'access' | 'ips'>('clears');
  const [ipSubTab, setIpSubTab] = useState<'ips' | 'devices'>('ips');
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [totalAccessCount, setTotalAccessCount] = useState<number>(0);
  const [todayAccessCount, setTodayAccessCount] = useState<number>(0);
  const [totalClearCount, setTotalClearCount] = useState<number>(0);

  const [accessLogs, setAccessLogs] = useState<AccessLogItem[]>([]);
  const [accessLastDoc, setAccessLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [accessHasMore, setAccessHasMore] = useState(false);
  const [dateFilter, setDateFilter] = useState<string>('');

  const [clearRecords, setClearRecords] = useState<ClearRecordItem[]>([]);
  const [clearLastDoc, setClearLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [clearHasMore, setClearHasMore] = useState(false);
  const [clearSort, setClearSort] = useState<'fastest' | 'newest'>('fastest');

  const [ipBans, setIpBans] = useState<Record<string, BanGateItem>>({});
  const [ipMarks, setIpMarks] = useState<Record<string, IpMarkItem>>({});
  const [deviceBans, setDeviceBans] = useState<Record<string, BanGateItem>>({});
  const [deviceMarks, setDeviceMarks] = useState<Record<string, DeviceMarkItem>>({});
  const [ipSearch, setIpSearch] = useState('');
  const [ipFilterMode, setIpFilterMode] = useState<'all' | 'marked' | 'banned'>('all');
  const [manualIpInput, setManualIpInput] = useState('');
  const [ipBusyKey, setIpBusyKey] = useState<string | null>(null);

  const [trackedIp, setTrackedIp] = useState<string | null>(null);
  const [trackedDeviceId, setTrackedDeviceId] = useState<string | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedAccessLogs, setTrackedAccessLogs] = useState<AccessLogItem[]>([]);
  const [trackedClearRecords, setTrackedClearRecords] = useState<ClearRecordItem[]>([]);
  const [markFlagInput, setMarkFlagInput] = useState(true);
  const [markLabelInput, setMarkLabelInput] = useState('');
  const [markNoteInput, setMarkNoteInput] = useState('');
  const [markSavedNotice, setMarkSavedNotice] = useState<string | null>(null);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteVal, setEditingNoteVal] = useState<string>('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdminUser(false);
        setAuthReady(true);
        return;
      }

      if (
        nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL &&
        nextUser.emailVerified
      ) {
        setIsAdminUser(true);
        setAuthReady(true);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAdminUser(adminSnap.exists());
      } catch {
        setIsAdminUser(false);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const fetchCounts = useCallback(async () => {
    const todayKey = getTodayDateKey();
    try {
      const [accessAgg, todayAgg, clearAgg] = await Promise.all([
        getCountFromServer(collection(db, 'accessLogs')),
        getCountFromServer(
          query(collection(db, 'accessLogs'), where('dateKey', '==', todayKey))
        ),
        getCountFromServer(collection(db, 'clearRecords')),
      ]);
      setTotalAccessCount(accessAgg.data().count);
      setTodayAccessCount(todayAgg.data().count);
      setTotalClearCount(clearAgg.data().count);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'accessLogs');
    }
  }, []);

  const fetchAccessLogs = useCallback(
    async (reset: boolean, activeDateFilter: string) => {
      const path = 'accessLogs';
      try {
        const baseRef = collection(db, path);
        const q = activeDateFilter
          ? query(baseRef, where('dateKey', '==', activeDateFilter), limit(100))
          : reset || !accessLastDoc
            ? query(baseRef, orderBy('createdAt', 'desc'), limit(PAGE_SIZE))
            : query(
                baseRef,
                orderBy('createdAt', 'desc'),
                startAfter(accessLastDoc),
                limit(PAGE_SIZE)
              );

        const snap = await getDocs(q);
        let mapped = snap.docs.map(mapAccessDoc);
        if (activeDateFilter) {
          mapped = mapped.sort((a, b) => b.createdAtMs - a.createdAtMs);
        }

        if (reset) {
          setAccessLogs(mapped);
        } else {
          setAccessLogs((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...mapped.filter((x) => !seen.has(x.id))];
          });
        }
        setAccessLastDoc(snap.docs[snap.docs.length - 1] ?? null);
        setAccessHasMore(!activeDateFilter && snap.docs.length === PAGE_SIZE);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    },
    [accessLastDoc]
  );

  const fetchClearRecords = useCallback(
    async (reset: boolean, sortMode: 'fastest' | 'newest') => {
      const path = 'clearRecords';
      try {
        const baseRef = collection(db, path);
        const sortField = sortMode === 'fastest' ? 'timeSec' : 'createdAt';
        const sortDir = sortMode === 'fastest' ? 'asc' : 'desc';

        const q =
          reset || !clearLastDoc
            ? query(baseRef, orderBy(sortField, sortDir), limit(PAGE_SIZE))
            : query(
                baseRef,
                orderBy(sortField, sortDir),
                startAfter(clearLastDoc),
                limit(PAGE_SIZE)
              );

        const snap = await getDocs(q);
        const mapped = snap.docs.map(mapClearDoc);

        if (reset) {
          setClearRecords(mapped);
        } else {
          setClearRecords((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...mapped.filter((x) => !seen.has(x.id))];
          });
        }
        setClearLastDoc(snap.docs[snap.docs.length - 1] ?? null);
        setClearHasMore(snap.docs.length === PAGE_SIZE);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    },
    [clearLastDoc]
  );

  const fetchIpControls = useCallback(async () => {
    try {
      const [banSnap, markSnap, devBanSnap, devMarkSnap] = await Promise.all([
        getDocs(query(collection(db, 'ipBans'), limit(200))),
        getDocs(query(collection(db, 'ipMarks'), limit(200))),
        getDocs(query(collection(db, 'deviceBans'), limit(200))),
        getDocs(query(collection(db, 'deviceMarks'), limit(200))),
      ]);
      const nextBans: Record<string, BanGateItem> = {};
      for (const d of banSnap.docs) {
        const data = d.data() || {};
        nextBans[d.id] = {
          banned: Boolean(data.banned),
          updatedAtMs: toMillis(data.updatedAt, 0),
        };
      }
      const nextMarks: Record<string, IpMarkItem> = {};
      for (const d of markSnap.docs) {
        const data = d.data() || {};
        nextMarks[d.id] = {
          ip: String(data.ip ?? ''),
          marked: Boolean(data.marked),
          label: String(data.label ?? ''),
          note: String(data.note ?? ''),
          updatedAtMs: toMillis(data.updatedAt, 0),
        };
      }
      const nextDevBans: Record<string, BanGateItem> = {};
      for (const d of devBanSnap.docs) {
        const data = d.data() || {};
        nextDevBans[d.id] = {
          banned: Boolean(data.banned),
          updatedAtMs: toMillis(data.updatedAt, 0),
        };
      }
      const nextDevMarks: Record<string, DeviceMarkItem> = {};
      for (const d of devMarkSnap.docs) {
        const data = d.data() || {};
        nextDevMarks[d.id] = {
          deviceId: String(data.deviceId ?? d.id),
          marked: Boolean(data.marked),
          label: String(data.label ?? ''),
          note: String(data.note ?? ''),
          updatedAtMs: toMillis(data.updatedAt, 0),
        };
      }
      setIpBans(nextBans);
      setIpMarks(nextMarks);
      setDeviceBans(nextDevBans);
      setDeviceMarks(nextDevMarks);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'ipMarks');
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (!authReady || !isAdminUser) return;
    setLoading(true);
    setActionError(null);
    try {
      await Promise.all([
        fetchCounts(),
        fetchAccessLogs(true, dateFilter),
        fetchClearRecords(true, clearSort),
        fetchIpControls(),
      ]);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, [authReady, isAdminUser, fetchCounts, fetchAccessLogs, fetchClearRecords, fetchIpControls, dateFilter, clearSort]);

  useEffect(() => {
    if (authReady && isAdminUser) {
      void loadAll();
    }
  }, [authReady, isAdminUser, clearSort, dateFilter]);

  const formatAuthError = (error: unknown): string => {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation'
    ) {
      return 'Firebase Console の Authentication → Sign-in method で「メール / パスワード」を有効にしてください。';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'メールアドレスまたはパスワードが正しくありません。';
    }
    if (code === 'auth/email-already-in-use') {
      return 'このメールアドレスは既に登録されています。「ログイン」タブからお試しください。';
    }
    if (code === 'auth/weak-password') {
      return 'パスワードは6文字以上で入力してください。';
    }
    return error instanceof Error ? error.message : '認証に失敗しました';
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim();
    if (!email || !passwordInput) {
      setAuthError('メールアドレスとパスワードを入力してください。');
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      if (authMode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email, passwordInput);
        await sendEmailVerification(cred.user);
        setAuthInfo('確認メールを送信しました。メール内のリンクを開いて認証を完了してください。');
      } else {
        await signInWithEmailAndPassword(auth, email, passwordInput);
      }
    } catch (error) {
      setAuthError(formatAuthError(error));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthInfo('確認メールを再送信しました。受信トレイ（迷惑メールフォルダ含む）をご確認ください。');
    } catch (error) {
      setAuthError(formatAuthError(error));
    } finally {
      setAuthBusy(false);
    }
  };

  const [copiedUid, setCopiedUid] = useState(false);

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      setAuthError('クリップボードへのコピーに失敗しました。手動で選択してコピーしてください。');
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      if (refreshed.email === BOOTSTRAPPED_ADMIN_EMAIL && refreshed.emailVerified) {
        setIsAdminUser(true);
        return;
      }
      const adminSnap = await getDoc(doc(db, 'admins', refreshed.uid));
      if (adminSnap.exists()) {
        setIsAdminUser(true);
      } else {
        setIsAdminUser(false);
        setAuthError(
          'まだ確認または admins ドキュメントの登録が反映されていません。Firestore 側で作成済みの場合はデータベース名と UID をご確認ください。'
        );
      }
    } catch (error) {
      setAuthError(formatAuthError(error));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setAccessLogs([]);
      setClearRecords([]);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDeleteAccess = async (id: string) => {
    const path = `accessLogs/${id}`;
    setActionError(null);
    try {
      await deleteDoc(doc(db, 'accessLogs', id));
      setAccessLogs((prev) => prev.filter((item) => item.id !== id));
      setTotalAccessCount((c) => Math.max(0, c - 1));
      setConfirmDeleteKey(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleDeleteClear = async (id: string) => {
    const path = `clearRecords/${id}`;
    setActionError(null);
    try {
      await deleteDoc(doc(db, 'clearRecords', id));
      setClearRecords((prev) => prev.filter((item) => item.id !== id));
      setTotalClearCount((c) => Math.max(0, c - 1));
      setConfirmDeleteKey(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSaveNote = async (record: ClearRecordItem) => {
    const cleanNote = editingNoteVal.trim().slice(0, 120);
    const path = `clearRecords/${record.id}`;
    setActionError(null);
    try {
      await updateDoc(doc(db, 'clearRecords', record.id), {
        note: cleanNote,
      });
      setClearRecords((prev) =>
        prev.map((r) => (r.id === record.id ? { ...r, note: cleanNote } : r))
      );
      setEditingNoteId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleToggleIpBan = async (rawIpOrPattern: string) => {
    if (!user || !isActionableIp(rawIpOrPattern)) return;
    const key = ipPatternToDocId(rawIpOrPattern);
    if (key === 'ip_unknown') return;
    const currentlyBanned = Boolean(ipBans[key]?.banned);
    setIpBusyKey(key);
    setActionError(null);
    try {
      await setDoc(doc(db, 'ipBans', key), {
        banned: !currentlyBanned,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      setIpBans((prev) => ({
        ...prev,
        [key]: { banned: !currentlyBanned, updatedAtMs: Date.now() },
      }));
      if (!ipMarks[key]) {
        await setDoc(doc(db, 'ipMarks', key), {
          ip: rawIpOrPattern,
          marked: false,
          label: isIpPattern(rawIpOrPattern) ? '広域アク禁' : '',
          note: '',
          updatedAt: serverTimestamp(),
          updatedBy: user.uid,
        });
        setIpMarks((prev) => ({
          ...prev,
          [key]: {
            ip: rawIpOrPattern,
            marked: false,
            label: isIpPattern(rawIpOrPattern) ? '広域アク禁' : '',
            note: '',
            updatedAtMs: Date.now(),
          },
        }));
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setIpBusyKey(null);
    }
  };

  const handleToggleIpMarkQuick = async (rawIpOrPattern: string) => {
    if (!user || !isActionableIp(rawIpOrPattern)) return;
    const key = ipPatternToDocId(rawIpOrPattern);
    if (key === 'ip_unknown') return;
    const existingMark = ipMarks[key];
    const nextMarked = !(existingMark?.marked ?? false);
    setIpBusyKey(key);
    setActionError(null);
    try {
      await setDoc(doc(db, 'ipMarks', key), {
        ip: rawIpOrPattern,
        marked: nextMarked,
        label: existingMark?.label ?? '',
        note: existingMark?.note ?? '',
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      setIpMarks((prev) => ({
        ...prev,
        [key]: {
          ip: rawIpOrPattern,
          marked: nextMarked,
          label: existingMark?.label ?? '',
          note: existingMark?.note ?? '',
          updatedAtMs: Date.now(),
        },
      }));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setIpBusyKey(null);
    }
  };

  const handleToggleDeviceBan = async (rawDeviceId: string) => {
    if (!user || !isActionableDeviceId(rawDeviceId)) return;
    const devId = sanitizeDeviceId(rawDeviceId);
    if (devId === 'dev_unknown') return;
    const currentlyBanned = Boolean(deviceBans[devId]?.banned);
    setIpBusyKey(devId);
    setActionError(null);
    try {
      await setDoc(doc(db, 'deviceBans', devId), {
        banned: !currentlyBanned,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      setDeviceBans((prev) => ({
        ...prev,
        [devId]: { banned: !currentlyBanned, updatedAtMs: Date.now() },
      }));
      if (!deviceMarks[devId]) {
        await setDoc(doc(db, 'deviceMarks', devId), {
          deviceId: devId,
          marked: false,
          label: '',
          note: '',
          updatedAt: serverTimestamp(),
          updatedBy: user.uid,
        });
        setDeviceMarks((prev) => ({
          ...prev,
          [devId]: {
            deviceId: devId,
            marked: false,
            label: '',
            note: '',
            updatedAtMs: Date.now(),
          },
        }));
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setIpBusyKey(null);
    }
  };

  const handleToggleDeviceMarkQuick = async (rawDeviceId: string) => {
    if (!user || !isActionableDeviceId(rawDeviceId)) return;
    const devId = sanitizeDeviceId(rawDeviceId);
    if (devId === 'dev_unknown') return;
    const existingMark = deviceMarks[devId];
    const nextMarked = !(existingMark?.marked ?? false);
    setIpBusyKey(devId);
    setActionError(null);
    try {
      await setDoc(doc(db, 'deviceMarks', devId), {
        deviceId: devId,
        marked: nextMarked,
        label: existingMark?.label ?? '',
        note: existingMark?.note ?? '',
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      setDeviceMarks((prev) => ({
        ...prev,
        [devId]: {
          deviceId: devId,
          marked: nextMarked,
          label: existingMark?.label ?? '',
          note: existingMark?.note ?? '',
          updatedAtMs: Date.now(),
        },
      }));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setIpBusyKey(null);
    }
  };

  const handleOpenTrackIp = async (rawIpOrPattern: string) => {
    if (!isActionableIp(rawIpOrPattern)) return;
    const key = ipPatternToDocId(rawIpOrPattern);
    const existingMark = ipMarks[key];
    setTrackedDeviceId(null);
    setTrackedIp(rawIpOrPattern);
    setMarkFlagInput(existingMark?.marked ?? true);
    setMarkLabelInput(existingMark?.label ?? '');
    setMarkNoteInput(existingMark?.note ?? '');
    setMarkSavedNotice(null);
    setTrackingLoading(true);
    setTrackedAccessLogs([]);
    setTrackedClearRecords([]);

    if (isIpPattern(rawIpOrPattern)) {
      const prefixBase = rawIpOrPattern.replace(/\*/g, '').replace(/::\/\d+$/, '');
      const accMatched = accessLogs
        .filter((a) => a.ip.startsWith(prefixBase))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      const clrMatched = clearRecords
        .filter((c) => c.ip.startsWith(prefixBase))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      setTrackedAccessLogs(accMatched);
      setTrackedClearRecords(clrMatched);
      setTrackingLoading(false);
      return;
    }

    try {
      const [accSnap, clrSnap] = await Promise.all([
        getDocs(query(collection(db, 'accessLogs'), where('ip', '==', rawIpOrPattern), limit(100))),
        getDocs(query(collection(db, 'clearRecords'), where('ip', '==', rawIpOrPattern), limit(50))),
      ]);
      const accList = accSnap.docs.map(mapAccessDoc).sort((a, b) => b.createdAtMs - a.createdAtMs);
      const clrList = clrSnap.docs.map(mapClearDoc).sort((a, b) => b.createdAtMs - a.createdAtMs);
      setTrackedAccessLogs(accList);
      setTrackedClearRecords(clrList);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleOpenTrackDevice = async (rawDeviceId: string) => {
    if (!isActionableDeviceId(rawDeviceId)) return;
    const devId = sanitizeDeviceId(rawDeviceId);
    const existingMark = deviceMarks[devId];
    setTrackedIp(null);
    setTrackedDeviceId(devId);
    setMarkFlagInput(existingMark?.marked ?? true);
    setMarkLabelInput(existingMark?.label ?? '');
    setMarkNoteInput(existingMark?.note ?? '');
    setMarkSavedNotice(null);
    setTrackingLoading(true);
    setTrackedAccessLogs([]);
    setTrackedClearRecords([]);

    try {
      const [accSnap, clrSnap] = await Promise.all([
        getDocs(query(collection(db, 'accessLogs'), where('deviceId', '==', devId), limit(100))),
        getDocs(query(collection(db, 'clearRecords'), where('deviceId', '==', devId), limit(50))),
      ]);
      const accList = accSnap.docs.map(mapAccessDoc).sort((a, b) => b.createdAtMs - a.createdAtMs);
      const clrList = clrSnap.docs.map(mapClearDoc).sort((a, b) => b.createdAtMs - a.createdAtMs);
      setTrackedAccessLogs(accList);
      setTrackedClearRecords(clrList);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleSaveIpMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !trackedIp || !isActionableIp(trackedIp)) return;
    const key = ipPatternToDocId(trackedIp);
    const cleanLabel = markLabelInput.trim().slice(0, 40);
    const cleanNote = markNoteInput.trim().slice(0, 200);
    setIpBusyKey(key);
    setMarkSavedNotice(null);
    setActionError(null);
    try {
      await setDoc(doc(db, 'ipMarks', key), {
        ip: trackedIp,
        marked: markFlagInput,
        label: cleanLabel,
        note: cleanNote,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      setIpMarks((prev) => ({
        ...prev,
        [key]: {
          ip: trackedIp,
          marked: markFlagInput,
          label: cleanLabel,
          note: cleanNote,
          updatedAtMs: Date.now(),
        },
      }));
      setMarkSavedNotice('マーク・追跡メモを保存しました。');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setIpBusyKey(null);
    }
  };

  const handleSaveDeviceMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !trackedDeviceId || !isActionableDeviceId(trackedDeviceId)) return;
    const devId = sanitizeDeviceId(trackedDeviceId);
    const cleanLabel = markLabelInput.trim().slice(0, 40);
    const cleanNote = markNoteInput.trim().slice(0, 200);
    setIpBusyKey(devId);
    setMarkSavedNotice(null);
    setActionError(null);
    try {
      await setDoc(doc(db, 'deviceMarks', devId), {
        deviceId: devId,
        marked: markFlagInput,
        label: cleanLabel,
        note: cleanNote,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      setDeviceMarks((prev) => ({
        ...prev,
        [devId]: {
          deviceId: devId,
          marked: markFlagInput,
          label: cleanLabel,
          note: cleanNote,
          updatedAtMs: Date.now(),
        },
      }));
      setMarkSavedNotice('端末マーク・追跡メモを保存しました。');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setIpBusyKey(null);
    }
  };

  const handleManualIpAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = manualIpInput.trim();
    const isRange = /^(\d{1,3}\.){2,3}\*(\.\*)?$/.test(raw) || /^[0-9a-fA-F:]+::\/(48|64)$/.test(raw);
    const target = isRange ? raw : sanitizeIp(raw);
    if (!isActionableIp(target)) {
      setActionError('有効なIPアドレスまたは範囲（例: 203.0.113.10 / 203.0.*.*）を入力してください');
      return;
    }
    setManualIpInput('');
    await handleOpenTrackIp(target);
  };

  const ipDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        ip: string;
        key: string;
        accessCount: number;
        clearCount: number;
        lastSeenMs: number;
        devices: Set<string>;
        deviceIds: Set<string>;
        banned: boolean;
        banLabel: string | null;
        marked: boolean;
        label: string;
        note: string;
      }
    >();

    const ensure = (ipOrPattern: string) => {
      const key = ipPatternToDocId(ipOrPattern);
      let entry = map.get(key);
      if (!entry) {
        const eff = getEffectiveIpBanStatus(ipOrPattern, ipBans);
        entry = {
          ip: ipOrPattern,
          key,
          accessCount: 0,
          clearCount: 0,
          lastSeenMs: 0,
          devices: new Set<string>(),
          deviceIds: new Set<string>(),
          banned: eff.banned,
          banLabel: eff.matchedLabel,
          marked: Boolean(ipMarks[key]?.marked),
          label: ipMarks[key]?.label ?? '',
          note: ipMarks[key]?.note ?? '',
        };
        map.set(key, entry);
      }
      return entry;
    };

    for (const a of accessLogs) {
      if (!isActionableIp(a.ip)) continue;
      const entry = ensure(a.ip);
      entry.accessCount += 1;
      if (a.createdAtMs > entry.lastSeenMs) entry.lastSeenMs = a.createdAtMs;
      entry.devices.add(a.deviceType === 'mobile' ? 'スマホ' : 'PC');
      if (isActionableDeviceId(a.deviceId)) entry.deviceIds.add(a.deviceId);
    }

    for (const c of clearRecords) {
      if (!isActionableIp(c.ip)) continue;
      const entry = ensure(c.ip);
      entry.clearCount += 1;
      if (c.createdAtMs > entry.lastSeenMs) entry.lastSeenMs = c.createdAtMs;
      entry.devices.add(c.deviceType === 'mobile' ? 'スマホ' : 'PC');
      if (isActionableDeviceId(c.deviceId)) entry.deviceIds.add(c.deviceId);
    }

    for (const [key, mark] of Object.entries(ipMarks)) {
      if (!isActionableIp(mark.ip)) continue;
      const entry = ensure(mark.ip);
      if (mark.updatedAtMs > entry.lastSeenMs && entry.lastSeenMs === 0) {
        entry.lastSeenMs = mark.updatedAtMs;
      }
      const eff = getEffectiveIpBanStatus(mark.ip, ipBans);
      entry.banned = Boolean(ipBans[key]?.banned) || eff.banned;
      entry.banLabel = eff.matchedLabel;
      entry.marked = mark.marked;
      entry.label = mark.label;
      entry.note = mark.note;
    }

    let list = Array.from(map.values());
    const q = ipSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (x) =>
          x.ip.toLowerCase().includes(q) ||
          x.label.toLowerCase().includes(q) ||
          x.note.toLowerCase().includes(q)
      );
    }
    if (ipFilterMode === 'marked') {
      list = list.filter((x) => x.marked);
    } else if (ipFilterMode === 'banned') {
      list = list.filter((x) => x.banned);
    }

    return list.sort((a, b) => {
      if (a.banned !== b.banned) return a.banned ? -1 : 1;
      if (a.marked !== b.marked) return a.marked ? -1 : 1;
      return b.lastSeenMs - a.lastSeenMs;
    });
  }, [accessLogs, clearRecords, ipMarks, ipBans, ipSearch, ipFilterMode]);

  const deviceDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        deviceId: string;
        accessCount: number;
        clearCount: number;
        lastSeenMs: number;
        ips: Set<string>;
        devices: Set<string>;
        banned: boolean;
        marked: boolean;
        label: string;
        note: string;
      }
    >();

    const ensure = (deviceId: string) => {
      let entry = map.get(deviceId);
      if (!entry) {
        entry = {
          deviceId,
          accessCount: 0,
          clearCount: 0,
          lastSeenMs: 0,
          ips: new Set<string>(),
          devices: new Set<string>(),
          banned: Boolean(deviceBans[deviceId]?.banned),
          marked: Boolean(deviceMarks[deviceId]?.marked),
          label: deviceMarks[deviceId]?.label ?? '',
          note: deviceMarks[deviceId]?.note ?? '',
        };
        map.set(deviceId, entry);
      }
      return entry;
    };

    for (const a of accessLogs) {
      if (!isActionableDeviceId(a.deviceId)) continue;
      const entry = ensure(a.deviceId);
      entry.accessCount += 1;
      if (a.createdAtMs > entry.lastSeenMs) entry.lastSeenMs = a.createdAtMs;
      if (isActionableIp(a.ip)) entry.ips.add(a.ip);
      entry.devices.add(a.deviceType === 'mobile' ? 'スマホ' : 'PC');
    }

    for (const c of clearRecords) {
      if (!isActionableDeviceId(c.deviceId)) continue;
      const entry = ensure(c.deviceId);
      entry.clearCount += 1;
      if (c.createdAtMs > entry.lastSeenMs) entry.lastSeenMs = c.createdAtMs;
      if (isActionableIp(c.ip)) entry.ips.add(c.ip);
      entry.devices.add(c.deviceType === 'mobile' ? 'スマホ' : 'PC');
    }

    for (const [devId, mark] of Object.entries(deviceMarks)) {
      if (!isActionableDeviceId(devId)) continue;
      const entry = ensure(devId);
      if (mark.updatedAtMs > entry.lastSeenMs && entry.lastSeenMs === 0) {
        entry.lastSeenMs = mark.updatedAtMs;
      }
      entry.banned = Boolean(deviceBans[devId]?.banned);
      entry.marked = mark.marked;
      entry.label = mark.label;
      entry.note = mark.note;
    }

    let list = Array.from(map.values());
    const q = ipSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (x) =>
          x.deviceId.toLowerCase().includes(q) ||
          x.label.toLowerCase().includes(q) ||
          x.note.toLowerCase().includes(q) ||
          Array.from(x.ips).some((ip) => ip.toLowerCase().includes(q))
      );
    }
    if (ipFilterMode === 'marked') {
      list = list.filter((x) => x.marked);
    } else if (ipFilterMode === 'banned') {
      list = list.filter((x) => x.banned);
    }

    return list.sort((a, b) => {
      if (a.banned !== b.banned) return a.banned ? -1 : 1;
      if (a.marked !== b.marked) return a.marked ? -1 : 1;
      return b.lastSeenMs - a.lastSeenMs;
    });
  }, [accessLogs, clearRecords, deviceMarks, deviceBans, ipSearch, ipFilterMode]);

  const bannedCount = useMemo(
    () =>
      Object.values(ipBans).filter((x) => x.banned).length +
      Object.values(deviceBans).filter((x) => x.banned).length,
    [ipBans, deviceBans]
  );
  const markedCount = useMemo(
    () =>
      Object.values(ipMarks).filter((x) => x.marked).length +
      Object.values(deviceMarks).filter((x) => x.marked).length,
    [ipMarks, deviceMarks]
  );

  const clearStats = useMemo(() => {
    if (clearRecords.length === 0) {
      return { bestSec: null as number | null, avgSec: null as number | null, bestScore: null as number | null };
    }
    let bestSec = Infinity;
    let sumSec = 0;
    let bestScore = 0;
    for (const r of clearRecords) {
      if (r.timeSec > 0 && r.timeSec < bestSec) bestSec = r.timeSec;
      sumSec += r.timeSec;
      if (r.score > bestScore) bestScore = r.score;
    }
    return {
      bestSec: Number.isFinite(bestSec) ? bestSec : null,
      avgSec: sumSec / clearRecords.length,
      bestScore,
    };
  }, [clearRecords]);

  const hourlyBars = useMemo(() => {
    const buckets = new Array<number>(24).fill(0);
    for (const item of accessLogs) {
      const h = Math.max(0, Math.min(23, Math.floor(item.hour)));
      buckets[h] += 1;
    }
    const maxCount = Math.max(1, ...buckets);
    return buckets.map((count, hour) => ({
      hour,
      count,
      pct: Math.round((count / maxCount) * 100),
    }));
  }, [accessLogs]);

  const dailySummary = useMemo(() => {
    const map = new Map<string, { total: number; pc: number; mobile: number }>();
    for (const item of accessLogs) {
      const key = item.dateKey || '不明';
      const cur = map.get(key) || { total: 0, pc: 0, mobile: 0 };
      cur.total += 1;
      if (item.deviceType === 'mobile') cur.mobile += 1;
      else cur.pc += 1;
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 7);
  }, [accessLogs]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-zinc-400">
        <div className="flex items-center gap-2 text-sm">
          <RefreshCw className="h-4 w-4 animate-spin text-amber-500" />
          認証状態を確認中...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 text-zinc-100">
        <div className="w-full max-w-md border border-zinc-800 bg-zinc-950 p-7 shadow-2xl">
          <div className="flex items-center gap-2.5 text-amber-400">
            <Lock className="h-5 w-5" />
            <span className="font-mono text-xs uppercase tracking-widest text-zinc-400">
              Restricted Console
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">
            DopadopaWarriors 管理画面
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            メールアドレスとパスワードでログインしてください。
          </p>

          <div className="mt-5 grid grid-cols-2 border border-zinc-800 bg-zinc-900/60 text-xs">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
                setAuthInfo(null);
              }}
              className={`cursor-pointer py-2 font-semibold transition ${
                authMode === 'login'
                  ? 'bg-amber-600/25 text-amber-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ログイン
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
                setAuthInfo(null);
              }}
              className={`cursor-pointer py-2 font-semibold transition ${
                authMode === 'register'
                  ? 'bg-amber-600/25 text-amber-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              初回パスワード登録
            </button>
          </div>

          {authError && (
            <div className="mt-4 border border-red-900 bg-red-950/50 px-3 py-2 text-xs leading-relaxed text-red-300">
              {authError}
            </div>
          )}
          {authInfo && (
            <div className="mt-4 border border-emerald-800 bg-emerald-950/40 px-3 py-2 text-xs leading-relaxed text-emerald-300">
              {authInfo}
            </div>
          )}

          <form onSubmit={(e) => void handleEmailAuth(e)} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                メールアドレス
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="admin@example.com"
                className="mt-1 w-full border border-zinc-800 bg-black px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300">
                パスワード
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="6文字以上"
                className="mt-1 w-full border border-zinc-800 bg-black px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="submit"
              disabled={authBusy}
              className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 border border-amber-500/70 bg-amber-600/20 px-4 py-2.5 text-sm font-semibold text-amber-200 transition hover:bg-amber-600/35 disabled:opacity-50"
            >
              {authMode === 'register' ? (
                <>
                  <UserPlus className="h-4 w-4" />
                  {authBusy ? '登録中...' : 'パスワードを登録する'}
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  {authBusy ? 'ログイン中...' : 'ログイン'}
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!isAdminUser) {
    const needsVerification =
      user.email === BOOTSTRAPPED_ADMIN_EMAIL && !user.emailVerified;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 text-zinc-100">
        <div className="w-full max-w-lg border border-zinc-800 bg-zinc-950 p-7 shadow-2xl">
          {needsVerification ? (
            <>
              <div className="flex items-center gap-2 text-amber-400">
                <MailCheck className="h-5 w-5" />
                <h1 className="text-lg font-bold">管理者承認（メール確認 または UID登録）</h1>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                <span className="font-mono text-zinc-200">{user.email}</span> の確認リンクを開けない場合は、Firebase Console の Firestore（データベース:{' '}
                <span className="font-mono text-zinc-200">ai-studio-hellbound3d-b07bb3bf-7f65-4ee7-9080-de0f4999087d</span>
                ）で <span className="font-mono text-amber-300">admins</span> コレクションを作成し、ドキュメントIDに下記の UID を追加するとメール確認なしで入れます。
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-red-400">
                <ShieldAlert className="h-5 w-5" />
                <h1 className="text-lg font-bold">アクセス権限がありません</h1>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                現在のアカウント（<span className="font-mono text-zinc-200">{user.email}</span>）には管理者権限が付与されていません。管理対象にする場合は Firestore の{' '}
                <span className="font-mono text-amber-300">admins</span> コレクションに下記の UID をドキュメントIDとして追加してください。
              </p>
            </>
          )}

          <div className="mt-4 flex items-center justify-between gap-2 border border-zinc-800 bg-black/80 px-3 py-2">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">あなたの UID</div>
              <div className="truncate font-mono text-xs text-zinc-200">{user.uid}</div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyUid(user.uid)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200 hover:border-amber-500"
            >
              {copiedUid ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copiedUid ? 'コピー済' : 'コピー'}
            </button>
          </div>

          {authError && (
            <div className="mt-3 border border-red-900 bg-red-950/50 px-3 py-2 text-xs leading-relaxed text-red-300">
              {authError}
            </div>
          )}
          {authInfo && (
            <div className="mt-3 border border-emerald-800 bg-emerald-950/40 px-3 py-2 text-xs leading-relaxed text-emerald-300">
              {authInfo}
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleRefreshVerification()}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-amber-500/70 bg-amber-600/20 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-600/35 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${authBusy ? 'animate-spin' : ''}`} />
              登録・確認後に再チェック
            </button>
            {needsVerification && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleResendVerification()}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-500 disabled:opacity-50"
              >
                確認メールを再送信
              </button>
            )}
            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignOut}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-400 hover:text-zinc-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              ログアウト
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-950/90 px-4 py-3.5 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-red-700/90 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-white">
                OPS
              </span>
              <h1 className="text-lg font-bold tracking-wide text-white">
                DopadopaWarriors 管理コンソール
              </h1>
            </div>
            <p className="mt-0.5 font-mono text-xs text-zinc-400">
              {user.email}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-500/70 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              更新
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={authBusy}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              ログアウト
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {actionError && (
          <div className="mb-4 border border-red-800 bg-red-950/40 p-3 font-mono text-xs text-red-300">
            {actionError}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="border border-zinc-800 bg-zinc-950 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>総アクセス数</span>
              <Activity className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-white">
              {totalAccessCount.toLocaleString()}
            </div>
            <div className="mt-1 font-mono text-[11px] text-zinc-500">
              本日: {todayAccessCount.toLocaleString()} 件
            </div>
          </div>

          <div className="border border-zinc-800 bg-zinc-950 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>総クリア回数</span>
              <Trophy className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-white">
              {totalClearCount.toLocaleString()}
            </div>
            <div className="mt-1 font-mono text-[11px] text-zinc-500">
              クリア率:{' '}
              {totalAccessCount > 0
                ? `${((totalClearCount / totalAccessCount) * 100).toFixed(1)}%`
                : '—'}
            </div>
          </div>

          <div className="border border-zinc-800 bg-zinc-950 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>最速クリアタイム</span>
              <Clock className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-cyan-300">
              {clearStats.bestSec !== null ? `${clearStats.bestSec.toFixed(1)}s` : '—'}
            </div>
            <div className="mt-1 font-mono text-[11px] text-zinc-500">
              平均:{' '}
              {clearStats.avgSec !== null ? `${clearStats.avgSec.toFixed(1)}s` : '—'}
            </div>
          </div>

          <div className="border border-zinc-800 bg-zinc-950 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>最高スコア</span>
              <Award className="h-4 w-4 text-rose-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-amber-300">
              {clearStats.bestScore !== null ? clearStats.bestScore.toLocaleString() : '—'}
            </div>
            <div className="mt-1 font-mono text-[11px] text-zinc-500">
              取得済み {clearRecords.length} 件内
            </div>
          </div>
        </section>

        {/* Access Breakdown Charts */}
        <section className="mt-5 grid gap-4 lg:grid-cols-3">
          <div className="border border-zinc-800 bg-zinc-950 p-4 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                時間帯別アクセス分布（読込済み {accessLogs.length} 件）
              </h2>
              <span className="font-mono text-[11px] text-zinc-500">0時〜23時</span>
            </div>
            <div className="mt-3 flex h-24 items-end gap-1">
              {hourlyBars.map((b) => (
                <div
                  key={b.hour}
                  title={`${b.hour}時: ${b.count}件`}
                  className="group relative flex flex-1 flex-col items-center justify-end"
                >
                  <div
                    className="w-full bg-amber-500/75 transition-all group-hover:bg-amber-400"
                    style={{ height: `${Math.max(b.count > 0 ? 10 : 2, b.pct)}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[10px] text-zinc-500">
              <span>00</span>
              <span>06</span>
              <span>12</span>
              <span>18</span>
              <span>23</span>
            </div>
          </div>

          <div className="border border-zinc-800 bg-zinc-950 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              日別サマリー（直近）
            </h2>
            <div className="mt-3 space-y-1.5">
              {dailySummary.length === 0 ? (
                <p className="text-xs text-zinc-500">データがありません</p>
              ) : (
                dailySummary.map(([day, info]) => (
                  <div
                    key={day}
                    className="flex items-center justify-between border-b border-zinc-900 pb-1 font-mono text-xs"
                  >
                    <span className="text-zinc-300">{day}</span>
                    <span className="text-zinc-400">
                      <strong className="text-white">{info.total}</strong> 件 (PC {info.pc} / SP {info.mobile})
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab('clears')}
              className={`cursor-pointer border px-4 py-1.5 text-xs font-semibold transition ${
                tab === 'clears'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              クリアタイム記録 ({totalClearCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('access')}
              className={`cursor-pointer border px-4 py-1.5 text-xs font-semibold transition ${
                tab === 'access'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              アクセス履歴・タイムスタンプ ({totalAccessCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('ips')}
              className={`cursor-pointer border px-4 py-1.5 text-xs font-semibold transition ${
                tab === 'ips'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              IP・端末追跡・アク禁管理 (マーク {markedCount} / 禁 {bannedCount})
            </button>
          </div>

          {tab === 'clears' ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex border border-zinc-800 bg-zinc-950 text-xs">
                <button
                  type="button"
                  onClick={() => setClearSort('fastest')}
                  className={`cursor-pointer px-3 py-1.5 ${
                    clearSort === 'fastest'
                      ? 'bg-zinc-800 font-semibold text-cyan-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  最速タイム順
                </button>
                <button
                  type="button"
                  onClick={() => setClearSort('newest')}
                  className={`cursor-pointer px-3 py-1.5 ${
                    clearSort === 'newest'
                      ? 'bg-zinc-800 font-semibold text-amber-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  新着順
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadCsv('dopadopawarriors_clear_records.csv', [
                    ['順位/No', 'タイムスタンプ', 'クリアタイム(秒)', 'スコア', '撃破', '総敵数', '宝', 'デバイス', 'ドパガキモード', 'IPアドレス', '端末ID', 'メモ'],
                    ...clearRecords.map((r, i) => [
                      String(i + 1),
                      formatDateTime(r.createdAtMs),
                      r.timeSec.toFixed(2),
                      String(r.score),
                      String(r.kills),
                      String(r.totalEnemies),
                      `${r.treasures}/${r.totalTreasures}`,
                      r.deviceType,
                      r.rbMode ? 'ON' : 'OFF',
                      r.ip,
                      r.deviceId,
                      r.note,
                    ]),
                  ])
                }
                className="inline-flex cursor-pointer items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </div>
          ) : tab === 'access' ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="日付で絞り込み"
                className="border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-xs text-zinc-200"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="cursor-pointer border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:text-white"
                >
                  全期間
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  downloadCsv('dopadopawarriors_access_logs.csv', [
                    ['タイムスタンプ', '日付', '時', 'IPアドレス', '端末ID', 'デバイス', 'タッチ操作', '画面サイズ', '言語', 'パス', 'セッションID'],
                    ...accessLogs.map((a) => [
                      formatDateTime(a.createdAtMs),
                      a.dateKey,
                      String(a.hour),
                      a.ip,
                      a.deviceId,
                      a.deviceType,
                      a.touchEnabled ? 'ON' : 'OFF',
                      a.viewport,
                      a.language,
                      a.pagePath,
                      a.sessionId,
                    ]),
                  ])
                }
                className="inline-flex cursor-pointer items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </div>
          ) : null}
        </div>

        {/* Table Content */}
        {tab === 'clears' ? (
          <section className="mt-4 overflow-x-auto border border-zinc-800 bg-zinc-950">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/80 font-mono text-[11px] text-zinc-400">
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">クリア日時</th>
                  <th className="px-3 py-2.5">クリアタイム</th>
                  <th className="px-3 py-2.5">スコア</th>
                  <th className="px-3 py-2.5">撃破 / 宝</th>
                  <th className="px-3 py-2.5">環境</th>
                  <th className="px-3 py-2.5">IP / 端末ID</th>
                  <th className="px-3 py-2.5">メモ</th>
                  <th className="px-3 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900">
                {clearRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-zinc-500">
                      クリアタイムの記録はまだありません。
                    </td>
                  </tr>
                ) : (
                  clearRecords.map((r, idx) => {
                    const ipKey = ipPatternToDocId(r.ip);
                    const effBan = getEffectiveIpBanStatus(r.ip, ipBans);
                    const mark = ipMarks[ipKey];
                    const actionable = isActionableIp(r.ip);
                    const devActionable = isActionableDeviceId(r.deviceId);
                    const devBanned = devActionable && Boolean(deviceBans[r.deviceId]?.banned);
                    const devMark = devActionable ? deviceMarks[r.deviceId] : undefined;
                    return (
                      <tr key={r.id} className="hover:bg-zinc-900/40">
                        <td className="px-3 py-2.5 font-mono text-zinc-400">{idx + 1}</td>
                        <td className="px-3 py-2.5 font-mono text-zinc-300">
                          {formatDateTime(r.createdAtMs)}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-cyan-300">
                          {formatDuration(r.timeSec)}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-amber-300">
                          {r.score.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-zinc-300">
                          {r.kills}/{r.totalEnemies} ・ 宝 {r.treasures}/{r.totalTreasures}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            {r.deviceType === 'mobile' ? (
                              <span className="inline-flex items-center gap-1 border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-200">
                                <Smartphone className="h-3 w-3 text-amber-400" />
                                スマホ
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-200">
                                <Monitor className="h-3 w-3 text-zinc-400" />
                                PC
                              </span>
                            )}
                            {r.rbMode && (
                              <span className="border border-fuchsia-700/70 bg-fuchsia-950/50 px-1.5 py-0.5 text-[10px] text-fuchsia-300">
                                虹血
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-mono text-zinc-200">{r.ip}</span>
                            {effBan.banned && (
                              <span className="border border-red-700 bg-red-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
                                {effBan.matchedLabel || 'アク禁'}
                              </span>
                            )}
                            {mark?.marked && (
                              <span className="border border-amber-700 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                {mark.label || 'マーク'}
                              </span>
                            )}
                            {actionable && (
                              <button
                                type="button"
                                onClick={() => void handleOpenTrackIp(r.ip)}
                                className="cursor-pointer border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-cyan-300 hover:border-cyan-500"
                                title="このIPを追跡・帯域BAN管理"
                              >
                                IP追跡
                              </button>
                            )}
                          </div>
                          {devActionable && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className="font-mono text-[10px] text-zinc-500">
                                {r.deviceId.slice(0, 14)}…
                              </span>
                              {devBanned && (
                                <span className="border border-red-700 bg-red-950/80 px-1 py-0.5 text-[10px] font-semibold text-red-300">
                                  端末禁
                                </span>
                              )}
                              {devMark?.marked && (
                                <span className="border border-amber-700 bg-amber-950/70 px-1 py-0.5 text-[10px] font-semibold text-amber-300">
                                  {devMark.label || '端末マーク'}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleOpenTrackDevice(r.deviceId)}
                                className="cursor-pointer border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:border-emerald-500"
                                title="このブラウザ端末を追跡・BAN管理"
                              >
                                端末追跡
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {editingNoteId === r.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                maxLength={120}
                                value={editingNoteVal}
                                onChange={(e) => setEditingNoteVal(e.target.value)}
                                placeholder="プレイヤー名やメモ"
                                className="w-36 border border-amber-500/60 bg-black px-2 py-1 text-xs text-white outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveNote(r)}
                                className="cursor-pointer border border-emerald-700 bg-emerald-950 p-1 text-emerald-300 hover:bg-emerald-900"
                                title="保存"
                              >
                                <Check className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingNoteId(null)}
                                className="cursor-pointer border border-zinc-700 bg-zinc-900 p-1 text-zinc-400 hover:text-white"
                                title="キャンセル"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="max-w-[140px] truncate text-zinc-300">
                                {r.note || <span className="text-zinc-600">—</span>}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(r.id);
                                  setEditingNoteVal(r.note);
                                }}
                                className="cursor-pointer p-1 text-zinc-500 hover:text-amber-300"
                                title="メモを編集"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {confirmDeleteKey === `clear:${r.id}` ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteClear(r.id)}
                                className="cursor-pointer border border-red-600 bg-red-900/70 px-2 py-0.5 text-[11px] text-white"
                              >
                                確定
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="cursor-pointer border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300"
                              >
                                戻す
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(`clear:${r.id}`)}
                              className="cursor-pointer p-1 text-zinc-500 hover:text-red-400"
                              title="削除"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {clearHasMore && (
              <div className="border-t border-zinc-800 p-3 text-center">
                <button
                  type="button"
                  onClick={() => void fetchClearRecords(false, clearSort)}
                  className="cursor-pointer border border-zinc-700 bg-zinc-900 px-4 py-1.5 text-xs text-zinc-200 hover:border-amber-500"
                >
                  さらに読み込む
                </button>
              </div>
            )}
          </section>
        ) : tab === 'access' ? (
          <section className="mt-4 overflow-x-auto border border-zinc-800 bg-zinc-950">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/80 font-mono text-[11px] text-zinc-400">
                  <th className="px-3 py-2.5">アクセス日時</th>
                  <th className="px-3 py-2.5">IPアドレス</th>
                  <th className="px-3 py-2.5">端末ID (Cookie/LS)</th>
                  <th className="px-3 py-2.5">デバイス</th>
                  <th className="px-3 py-2.5">画面サイズ</th>
                  <th className="px-3 py-2.5">言語</th>
                  <th className="px-3 py-2.5 text-right">IP・端末操作 / 削除</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900">
                {accessLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                      該当するアクセス履歴はありません。
                    </td>
                  </tr>
                ) : (
                  accessLogs.map((a) => {
                    const ipKey = ipPatternToDocId(a.ip);
                    const exactBanned = Boolean(ipBans[ipKey]?.banned);
                    const effBan = getEffectiveIpBanStatus(a.ip, ipBans);
                    const mark = ipMarks[ipKey];
                    const actionable = isActionableIp(a.ip);
                    const devActionable = isActionableDeviceId(a.deviceId);
                    const devBanned = devActionable && Boolean(deviceBans[a.deviceId]?.banned);
                    const devMark = devActionable ? deviceMarks[a.deviceId] : undefined;
                    const busy = ipBusyKey === ipKey || ipBusyKey === a.deviceId;
                    return (
                      <tr key={a.id} className="hover:bg-zinc-900/40">
                        <td className="px-3 py-2.5 font-mono text-zinc-200">
                          {formatDateTime(a.createdAtMs)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-zinc-200">{a.ip}</span>
                            {effBan.banned && (
                              <span className="border border-red-700 bg-red-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
                                {effBan.matchedLabel || 'アク禁'}
                              </span>
                            )}
                            {mark?.marked && (
                              <span className="border border-amber-700 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                {mark.label || 'マーク'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          {devActionable ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleOpenTrackDevice(a.deviceId)}
                                className="cursor-pointer font-mono text-[11px] text-emerald-300 underline decoration-emerald-700/60 underline-offset-2 hover:text-emerald-200"
                                title={`${a.deviceId} のアクセス履歴・IP変遷を追跡`}
                              >
                                {a.deviceId.slice(0, 14)}…
                              </button>
                              {devBanned && (
                                <span className="border border-red-700 bg-red-950/80 px-1 py-0.5 text-[10px] font-semibold text-red-300">
                                  端末禁
                                </span>
                              )}
                              {devMark?.marked && (
                                <span className="border border-amber-700 bg-amber-950/70 px-1 py-0.5 text-[10px] font-semibold text-amber-300">
                                  {devMark.label || '端末マーク'}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="font-mono text-[11px] text-zinc-600">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {a.deviceType === 'mobile' ? (
                            <span className="inline-flex items-center gap-1 border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-200">
                              <Smartphone className="h-3 w-3 text-amber-400" />
                              スマホ {a.touchEnabled ? '(タッチON)' : ''}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-200">
                              <Monitor className="h-3 w-3 text-zinc-400" />
                              PC {a.touchEnabled ? '(タッチON)' : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-zinc-300">{a.viewport}</td>
                        <td className="px-3 py-2.5 font-mono text-zinc-400">{a.language}</td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {actionable && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleOpenTrackIp(a.ip)}
                                  className="cursor-pointer border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-cyan-300 hover:border-cyan-500"
                                  title="このIPのアクセス履歴・帯域BAN管理"
                                >
                                  IP追跡
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleIpMarkQuick(a.ip)}
                                  className={`cursor-pointer border px-2 py-0.5 text-[11px] disabled:opacity-50 ${
                                    mark?.marked
                                      ? 'border-amber-600 bg-amber-950/60 text-amber-200'
                                      : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-500'
                                  }`}
                                  title="IPマーク切り替え"
                                >
                                  {mark?.marked ? 'マーク済' : 'マーク'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleIpBan(a.ip)}
                                  className={`cursor-pointer border px-2 py-0.5 text-[11px] disabled:opacity-50 ${
                                    exactBanned
                                      ? 'border-red-600 bg-red-900/70 text-white'
                                      : 'border-zinc-700 bg-zinc-900 text-red-300 hover:border-red-500'
                                  }`}
                                  title="このIP単体のアク禁切り替え"
                                >
                                  {exactBanned ? 'IP解除' : 'IP禁'}
                                </button>
                              </>
                            )}
                            {devActionable && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleDeviceBan(a.deviceId)}
                                className={`cursor-pointer border px-2 py-0.5 text-[11px] disabled:opacity-50 ${
                                  devBanned
                                    ? 'border-red-600 bg-red-900/70 text-white'
                                    : 'border-zinc-700 bg-zinc-900 text-rose-300 hover:border-red-500'
                                }`}
                                title="ブラウザ端末IDでのアク禁（IP変更に有効）"
                              >
                                {devBanned ? '端末解除' : '端末禁'}
                              </button>
                            )}
                            {confirmDeleteKey === `access:${a.id}` ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteAccess(a.id)}
                                  className="cursor-pointer border border-red-600 bg-red-900/70 px-2 py-0.5 text-[11px] text-white"
                                >
                                  確定
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="cursor-pointer border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300"
                                >
                                  戻す
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(`access:${a.id}`)}
                                className="cursor-pointer p-1 text-zinc-500 hover:text-red-400"
                                title="削除"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {accessHasMore && (
              <div className="border-t border-zinc-800 p-3 text-center">
                <button
                  type="button"
                  onClick={() => void fetchAccessLogs(false, dateFilter)}
                  className="cursor-pointer border border-zinc-700 bg-zinc-900 px-4 py-1.5 text-xs text-zinc-200 hover:border-amber-500"
                >
                  さらに読み込む
                </button>
              </div>
            )}
          </section>
        ) : (
          <section className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex border border-zinc-800 bg-black text-xs">
                  <button
                    type="button"
                    onClick={() => setIpSubTab('ips')}
                    className={`cursor-pointer px-3 py-1.5 ${
                      ipSubTab === 'ips'
                        ? 'bg-cyan-950/60 font-semibold text-cyan-200'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    IP・帯域一覧 ({ipDirectory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setIpSubTab('devices')}
                    className={`cursor-pointer px-3 py-1.5 ${
                      ipSubTab === 'devices'
                        ? 'bg-emerald-950/60 font-semibold text-emerald-200'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    端末ID一覧 ({deviceDirectory.length})
                  </button>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="text"
                    value={ipSearch}
                    onChange={(e) => setIpSearch(e.target.value)}
                    placeholder="IP・端末ID・ラベル・メモ検索"
                    className="w-56 border border-zinc-800 bg-black py-1.5 pl-8 pr-2.5 text-xs text-white outline-none focus:border-amber-500"
                  />
                </div>
                <div className="flex border border-zinc-800 bg-black text-xs">
                  {(['all', 'marked', 'banned'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setIpFilterMode(mode)}
                      className={`cursor-pointer px-3 py-1.5 ${
                        ipFilterMode === mode
                          ? 'bg-zinc-800 font-semibold text-amber-300'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {mode === 'all' ? 'すべて' : mode === 'marked' ? 'マーク済' : 'アク禁中'}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={(e) => void handleManualIpAdd(e)} className="flex items-center gap-2">
                <input
                  type="text"
                  value={manualIpInput}
                  onChange={(e) => setManualIpInput(e.target.value)}
                  placeholder="IP/範囲指定 (例: 203.0.*.*)"
                  className="w-52 border border-zinc-800 bg-black px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="cursor-pointer border border-amber-500/70 bg-amber-600/20 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-600/35"
                >
                  開いて管理
                </button>
              </form>
            </div>

            {ipSubTab === 'ips' ? (
              <div className="overflow-x-auto border border-zinc-800 bg-zinc-950">
                <table className="w-full min-w-[900px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-900/80 font-mono text-[11px] text-zinc-400">
                      <th className="px-3 py-2.5">IPアドレス / 帯域</th>
                      <th className="px-3 py-2.5">ステータス</th>
                      <th className="px-3 py-2.5">ラベル / メモ</th>
                      <th className="px-3 py-2.5">アクセス / クリア</th>
                      <th className="px-3 py-2.5">紐づく端末 / 最終アクセス</th>
                      <th className="px-3 py-2.5 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900">
                    {ipDirectory.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                          該当するIPデータがありません。
                        </td>
                      </tr>
                    ) : (
                      ipDirectory.map((entry) => {
                        const busy = ipBusyKey === entry.key;
                        const exactBanned = Boolean(ipBans[entry.key]?.banned);
                        return (
                          <tr key={entry.key} className="hover:bg-zinc-900/40">
                            <td className="px-3 py-2.5 font-mono text-zinc-100">{entry.ip}</td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {entry.banned ? (
                                  <span className="inline-flex items-center gap-1 border border-red-700 bg-red-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
                                    <Ban className="h-3 w-3" />
                                    {entry.banLabel || 'アク禁中'}
                                  </span>
                                ) : (
                                  <span className="border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-400">
                                    通常
                                  </span>
                                )}
                                {entry.marked && (
                                  <span className="inline-flex items-center gap-1 border border-amber-700 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                    <Flag className="h-3 w-3" />
                                    マーク
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="max-w-[220px]">
                                {entry.label && (
                                  <div className="font-semibold text-amber-200">{entry.label}</div>
                                )}
                                <div className="truncate text-zinc-400">
                                  {entry.note || (!entry.label ? '—' : '')}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 font-mono text-zinc-300">
                              アクセス {entry.accessCount} ・ クリア {entry.clearCount}
                              <div className="text-[10px] text-zinc-500">
                                端末ID {entry.deviceIds.size}件
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="text-zinc-300">
                                {Array.from(entry.devices).join(' / ') || '—'}
                              </div>
                              <div className="font-mono text-[11px] text-zinc-500">
                                {formatDateTime(entry.lastSeenMs)}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenTrackIp(entry.ip)}
                                  className="inline-flex cursor-pointer items-center gap-1 border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-cyan-300 hover:border-cyan-500"
                                >
                                  <Crosshair className="h-3 w-3" />
                                  追跡・帯域BAN
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleIpMarkQuick(entry.ip)}
                                  className={`cursor-pointer border px-2 py-1 text-[11px] disabled:opacity-50 ${
                                    entry.marked
                                      ? 'border-amber-600 bg-amber-950/60 text-amber-200'
                                      : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-500'
                                  }`}
                                >
                                  {entry.marked ? 'マーク解除' : 'マーク'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleIpBan(entry.ip)}
                                  className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 ${
                                    exactBanned
                                      ? 'border-red-600 bg-red-900/70 text-white hover:bg-red-800'
                                      : 'border-zinc-700 bg-zinc-900 text-red-300 hover:border-red-500'
                                  }`}
                                >
                                  {exactBanned ? 'アク禁解除' : 'アク禁'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto border border-zinc-800 bg-zinc-950">
                <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-900/80 font-mono text-[11px] text-zinc-400">
                      <th className="px-3 py-2.5">端末ID (Cookie/LS)</th>
                      <th className="px-3 py-2.5">ステータス</th>
                      <th className="px-3 py-2.5">ラベル / メモ</th>
                      <th className="px-3 py-2.5">確認済みIP一覧 (IP変動追跡)</th>
                      <th className="px-3 py-2.5">アクセス / クリア</th>
                      <th className="px-3 py-2.5 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900">
                    {deviceDirectory.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                          該当する端末データがありません。
                        </td>
                      </tr>
                    ) : (
                      deviceDirectory.map((entry) => {
                        const busy = ipBusyKey === entry.deviceId;
                        const ipList = Array.from(entry.ips);
                        return (
                          <tr key={entry.deviceId} className="hover:bg-zinc-900/40">
                            <td className="px-3 py-2.5">
                              <div className="font-mono text-emerald-200">{entry.deviceId}</div>
                              <div className="text-[10px] text-zinc-500">
                                {Array.from(entry.devices).join(' / ') || '—'}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {entry.banned ? (
                                  <span className="inline-flex items-center gap-1 border border-red-700 bg-red-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
                                    <Ban className="h-3 w-3" />
                                    端末アク禁中
                                  </span>
                                ) : (
                                  <span className="border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-400">
                                    通常
                                  </span>
                                )}
                                {entry.marked && (
                                  <span className="inline-flex items-center gap-1 border border-amber-700 bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                    <Flag className="h-3 w-3" />
                                    マーク
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="max-w-[200px]">
                                {entry.label && (
                                  <div className="font-semibold text-amber-200">{entry.label}</div>
                                )}
                                <div className="truncate text-zinc-400">
                                  {entry.note || (!entry.label ? '—' : '')}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="text-[11px] font-semibold text-cyan-300">
                                IP {ipList.length}種類
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {ipList.slice(0, 3).map((ip) => (
                                  <button
                                    key={ip}
                                    type="button"
                                    onClick={() => void handleOpenTrackIp(ip)}
                                    className="cursor-pointer border border-zinc-800 bg-black px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 hover:border-cyan-500"
                                  >
                                    {ip}
                                  </button>
                                ))}
                                {ipList.length > 3 && (
                                  <span className="text-[10px] text-zinc-500">
                                    +{ipList.length - 3}件
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 font-mono text-zinc-300">
                              アクセス {entry.accessCount} ・ クリア {entry.clearCount}
                              <div className="text-[10px] text-zinc-500">
                                {formatDateTime(entry.lastSeenMs)}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenTrackDevice(entry.deviceId)}
                                  className="inline-flex cursor-pointer items-center gap-1 border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-emerald-300 hover:border-emerald-500"
                                >
                                  <Crosshair className="h-3 w-3" />
                                  詳細・IP変遷
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleDeviceMarkQuick(entry.deviceId)}
                                  className={`cursor-pointer border px-2 py-1 text-[11px] disabled:opacity-50 ${
                                    entry.marked
                                      ? 'border-amber-600 bg-amber-950/60 text-amber-200'
                                      : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-500'
                                  }`}
                                >
                                  {entry.marked ? 'マーク解除' : 'マーク'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleDeviceBan(entry.deviceId)}
                                  className={`cursor-pointer border px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 ${
                                    entry.banned
                                      ? 'border-red-600 bg-red-900/70 text-white hover:bg-red-800'
                                      : 'border-zinc-700 bg-zinc-900 text-red-300 hover:border-red-500'
                                  }`}
                                >
                                  {entry.banned ? '端末BAN解除' : '端末BAN'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* IP Tracking & Control Modal */}
      {trackedIp && (() => {
        const trackedKey = ipPatternToDocId(trackedIp);
        const exactBanned = Boolean(ipBans[trackedKey]?.banned);
        const effBan = getEffectiveIpBanStatus(trackedIp, ipBans);
        const prefixTargets = !isIpPattern(trackedIp) ? getIpPrefixTargets(trackedIp) : null;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            onClick={() => setTrackedIp(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden border border-zinc-700 bg-zinc-950 shadow-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900/70 px-5 py-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <Crosshair className="h-4 w-4 text-cyan-400" />
                    <span className="font-mono text-base font-bold text-white">{trackedIp}</span>
                    {effBan.banned && (
                      <span className="border border-red-600 bg-red-950 px-2 py-0.5 text-[11px] font-semibold text-red-200">
                        {effBan.matchedLabel || 'アク禁中'}
                      </span>
                    )}
                    {ipMarks[trackedKey]?.marked && (
                      <span className="border border-amber-600 bg-amber-950 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                        マーク済
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    IP・帯域単位のアクセス追跡・マーク設定・アクセス禁止管理
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={ipBusyKey === trackedKey}
                    onClick={() => void handleToggleIpBan(trackedIp)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                      exactBanned
                        ? 'border-red-600 bg-red-900/80 text-white hover:bg-red-800'
                        : 'border-red-700/80 bg-red-950/40 text-red-200 hover:bg-red-900/50'
                    }`}
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {exactBanned ? 'このIP/帯域のアク禁を解除' : 'このIP/帯域をアク禁にする'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrackedIp(null)}
                    className="cursor-pointer border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-300 hover:text-white"
                    aria-label="閉じる"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-5 overflow-y-auto p-5">
                {/* IP Prefix / Range Ban Quick Controls (for rotating iPad / mobile IPs) */}
                {prefixTargets && (prefixTargets.narrow || prefixTargets.wide) && (
                  <div className="border border-zinc-800 bg-zinc-900/40 p-4">
                    <div className="text-xs font-semibold text-red-300">
                      携帯回線・iPad のIP末尾変動対策（帯域アク禁）
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                      下1〜2ブロックが変わって逃げられる場合は、上位ブロックまとめてブロックできます（同じ回線帯域の他端末も影響する可能性があります）。
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[prefixTargets.narrow, prefixTargets.wide]
                        .filter((t): t is NonNullable<typeof t> => Boolean(t))
                        .map((target) => {
                          const pBanned = Boolean(ipBans[target.key]?.banned);
                          const pBusy = ipBusyKey === target.key;
                          return (
                            <button
                              key={target.key}
                              type="button"
                              disabled={pBusy}
                              onClick={() => void handleToggleIpBan(target.pattern)}
                              className={`inline-flex cursor-pointer items-center gap-2 border px-3 py-1.5 text-xs disabled:opacity-50 ${
                                pBanned
                                  ? 'border-red-500 bg-red-900/75 font-semibold text-white'
                                  : 'border-zinc-700 bg-black text-zinc-200 hover:border-red-500'
                              }`}
                            >
                              <Ban className="h-3.5 w-3.5 text-red-400" />
                              <span>{target.scopeLabel}:</span>
                              <span className="font-mono text-amber-200">{target.pattern}</span>
                              <span className="text-[11px]">
                                {pBanned ? '（帯域BAN中・解除）' : 'を帯域BAN'}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* Mark / Label Form */}
                <form
                  onSubmit={(e) => void handleSaveIpMark(e)}
                  className="space-y-3 border border-zinc-800 bg-black/50 p-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                      <Flag className="h-3.5 w-3.5" />
                      マーク・追跡ラベル設定
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
                      <input
                        type="checkbox"
                        checked={markFlagInput}
                        onChange={(e) => setMarkFlagInput(e.target.checked)}
                        className="h-4 w-4 accent-amber-500"
                      />
                      このIPをマークする
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] text-zinc-400">ラベル（例: 要監視 / テスト端末）</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={markLabelInput}
                        onChange={(e) => setMarkLabelInput(e.target.value)}
                        placeholder="40文字まで"
                        className="mt-1 w-full border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400">追跡メモ</label>
                      <input
                        type="text"
                        maxLength={200}
                        value={markNoteInput}
                        onChange={(e) => setMarkNoteInput(e.target.value)}
                        placeholder="メモ（200文字まで）"
                        className="mt-1 w-full border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-emerald-400">{markSavedNotice || ''}</span>
                    <button
                      type="submit"
                      disabled={ipBusyKey === trackedKey}
                      className="cursor-pointer border border-amber-500/70 bg-amber-600/20 px-4 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-600/35 disabled:opacity-50"
                    >
                      マーク・メモを保存
                    </button>
                  </div>
                </form>

                {/* Tracking History */}
                {trackingLoading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-400">
                    <RefreshCw className="h-4 w-4 animate-spin text-cyan-400" />
                    履歴を取得中...
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="border border-zinc-800 bg-zinc-900/40 p-3">
                        <div className="text-[11px] text-zinc-400">総アクセス数</div>
                        <div className="mt-1 font-mono text-lg font-bold text-white">
                          {trackedAccessLogs.length}
                        </div>
                      </div>
                      <div className="border border-zinc-800 bg-zinc-900/40 p-3">
                        <div className="text-[11px] text-zinc-400">クリア回数</div>
                        <div className="mt-1 font-mono text-lg font-bold text-emerald-300">
                          {trackedClearRecords.length}
                        </div>
                      </div>
                      <div className="border border-zinc-800 bg-zinc-900/40 p-3">
                        <div className="text-[11px] text-zinc-400">初回アクセス</div>
                        <div className="mt-1 font-mono text-xs text-zinc-200">
                          {trackedAccessLogs.length > 0
                            ? formatDateTime(trackedAccessLogs[trackedAccessLogs.length - 1].createdAtMs)
                            : '—'}
                        </div>
                      </div>
                      <div className="border border-zinc-800 bg-zinc-900/40 p-3">
                        <div className="text-[11px] text-zinc-400">最新アクセス</div>
                        <div className="mt-1 font-mono text-xs text-cyan-300">
                          {trackedAccessLogs.length > 0
                            ? formatDateTime(trackedAccessLogs[0].createdAtMs)
                            : '—'}
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                        このIPのアクセスタイムライン（最新 {trackedAccessLogs.length} 件）
                      </h3>
                      <div className="max-h-60 overflow-y-auto border border-zinc-800 bg-black/40">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-zinc-800 bg-zinc-900/80 font-mono text-[11px] text-zinc-400">
                              <th className="px-3 py-2">アクセス日時</th>
                              <th className="px-3 py-2">端末ID (クリックで追跡)</th>
                              <th className="px-3 py-2">デバイス</th>
                              <th className="px-3 py-2">画面サイズ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-900">
                            {trackedAccessLogs.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-3 py-5 text-center text-zinc-500">
                                  アクセス履歴はまだありません。
                                </td>
                              </tr>
                            ) : (
                              trackedAccessLogs.map((item) => (
                                <tr key={item.id}>
                                  <td className="px-3 py-2 font-mono text-zinc-200">
                                    {formatDateTime(item.createdAtMs)}
                                  </td>
                                  <td className="px-3 py-2">
                                    {isActionableDeviceId(item.deviceId) ? (
                                      <button
                                        type="button"
                                        onClick={() => void handleOpenTrackDevice(item.deviceId)}
                                        className="cursor-pointer font-mono text-[11px] text-emerald-300 underline decoration-emerald-700/60 underline-offset-2 hover:text-emerald-200"
                                      >
                                        {item.deviceId.slice(0, 16)}…
                                      </button>
                                    ) : (
                                      <span className="font-mono text-[11px] text-zinc-600">—</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-zinc-300">
                                    {item.deviceType === 'mobile' ? 'スマホ' : 'PC'}{' '}
                                    {item.touchEnabled ? '(タッチON)' : ''}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-zinc-400">{item.viewport}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {trackedClearRecords.length > 0 && (
                      <div>
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                          このIPのクリア記録（{trackedClearRecords.length} 件）
                        </h3>
                        <div className="max-h-48 overflow-y-auto border border-zinc-800 bg-black/40">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-zinc-800 bg-zinc-900/80 font-mono text-[11px] text-zinc-400">
                                <th className="px-3 py-2">クリア日時</th>
                                <th className="px-3 py-2">端末ID</th>
                                <th className="px-3 py-2">タイム</th>
                                <th className="px-3 py-2">スコア</th>
                                <th className="px-3 py-2">メモ</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-900">
                              {trackedClearRecords.map((clr) => (
                                <tr key={clr.id}>
                                  <td className="px-3 py-2 font-mono text-zinc-200">
                                    {formatDateTime(clr.createdAtMs)}
                                  </td>
                                  <td className="px-3 py-2">
                                    {isActionableDeviceId(clr.deviceId) ? (
                                      <button
                                        type="button"
                                        onClick={() => void handleOpenTrackDevice(clr.deviceId)}
                                        className="cursor-pointer font-mono text-[11px] text-emerald-300 underline decoration-emerald-700/60 underline-offset-2 hover:text-emerald-200"
                                      >
                                        {clr.deviceId.slice(0, 14)}…
                                      </button>
                                    ) : (
                                      <span className="font-mono text-[11px] text-zinc-600">—</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-cyan-300">
                                    {formatDuration(clr.timeSec)}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-amber-300">
                                    {clr.score.toLocaleString()}
                                  </td>
                                  <td className="px-3 py-2 text-zinc-400">{clr.note || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Persistent Device ID Tracking & Control Modal */}
      {trackedDeviceId && (() => {
        const devBanned = Boolean(deviceBans[trackedDeviceId]?.banned);
        const devMarked = Boolean(deviceMarks[trackedDeviceId]?.marked);
        const uniqueIps = Array.from(
          new Set(
            [...trackedAccessLogs.map((a) => a.ip), ...trackedClearRecords.map((c) => c.ip)].filter(
              (ip) => isActionableIp(ip)
            )
          )
        );
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            onClick={() => setTrackedDeviceId(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden border border-zinc-700 bg-zinc-950 shadow-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900/70 px-5 py-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-emerald-400" />
                    <span className="font-mono text-base font-bold text-white">{trackedDeviceId}</span>
                    {devBanned && (
                      <span className="border border-red-600 bg-red-950 px-2 py-0.5 text-[11px] font-semibold text-red-200">
                        端末アク禁中
                      </span>
                    )}
                    {devMarked && (
                      <span className="border border-amber-600 bg-amber-950 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                        マーク済
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    同一ブラウザをCookie/LocalStorageで追跡（IPが変わってもこの端末IDは維持されます）
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={ipBusyKey === trackedDeviceId}
                    onClick={() => void handleToggleDeviceBan(trackedDeviceId)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                      devBanned
                        ? 'border-red-600 bg-red-900/80 text-white hover:bg-red-800'
                        : 'border-red-700/80 bg-red-950/40 text-red-200 hover:bg-red-900/50'
                    }`}
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {devBanned ? '端末アク禁を解除する' : 'この端末をアク禁にする'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrackedDeviceId(null)}
                    className="cursor-pointer border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-300 hover:text-white"
                    aria-label="閉じる"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-5 overflow-y-auto p-5">
                <form
                  onSubmit={(e) => void handleSaveDeviceMark(e)}
                  className="space-y-3 border border-zinc-800 bg-black/50 p-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                      <Flag className="h-3.5 w-3.5" />
                      端末マーク・追跡ラベル設定
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-200">
                      <input
                        type="checkbox"
                        checked={markFlagInput}
                        onChange={(e) => setMarkFlagInput(e.target.checked)}
                        className="h-4 w-4 accent-amber-500"
                      />
                      この端末IDをマークする
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] text-zinc-400">ラベル（例: 要監視iPad / 荒らし端末）</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={markLabelInput}
                        onChange={(e) => setMarkLabelInput(e.target.value)}
                        placeholder="40文字まで"
                        className="mt-1 w-full border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400">追跡メモ</label>
                      <input
                        type="text"
                        maxLength={200}
                        value={markNoteInput}
                        onChange={(e) => setMarkNoteInput(e.target.value)}
                        placeholder="メモ（200文字まで）"
                        className="mt-1 w-full border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-emerald-400">{markSavedNotice || ''}</span>
                    <button
                      type="submit"
                      disabled={ipBusyKey === trackedDeviceId}
                      className="cursor-pointer border border-amber-500/70 bg-amber-600/20 px-4 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-600/35 disabled:opacity-50"
                    >
                      端末マーク・メモを保存
                    </button>
                  </div>
                </form>

                {trackingLoading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-400">
                    <RefreshCw className="h-4 w-4 animate-spin text-emerald-400" />
                    端末履歴を取得中...
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="border border-zinc-800 bg-zinc-900/40 p-3">
                        <div className="text-[11px] text-zinc-400">総アクセス数</div>
                        <div className="mt-1 font-mono text-lg font-bold text-white">
                          {trackedAccessLogs.length}
                        </div>
                      </div>
                      <div className="border border-zinc-800 bg-zinc-900/40 p-3">
                        <div className="text-[11px] text-zinc-400">クリア回数</div>
                        <div className="mt-1 font-mono text-lg font-bold text-emerald-300">
                          {trackedClearRecords.length}
                        </div>
                      </div>
                      <div className="border border-zinc-800 bg-zinc-900/40 p-3">
                        <div className="text-[11px] text-zinc-400">検出されたIP数</div>
                        <div className="mt-1 font-mono text-lg font-bold text-cyan-300">
                          {uniqueIps.length} 種類
                        </div>
                      </div>
                      <div className="border border-zinc-800 bg-zinc-900/40 p-3">
                        <div className="text-[11px] text-zinc-400">最新アクセス</div>
                        <div className="mt-1 font-mono text-xs text-cyan-300">
                          {trackedAccessLogs.length > 0
                            ? formatDateTime(trackedAccessLogs[0].createdAtMs)
                            : '—'}
                        </div>
                      </div>
                    </div>

                    {uniqueIps.length > 0 && (
                      <div className="border border-zinc-800 bg-black/40 p-3.5">
                        <div className="text-[11px] font-semibold text-zinc-300">
                          この端末が使ったIPアドレスの変遷（クリックでIP・帯域BAN管理へ）
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {uniqueIps.map((ip) => {
                            const eff = getEffectiveIpBanStatus(ip, ipBans);
                            return (
                              <button
                                key={ip}
                                type="button"
                                onClick={() => void handleOpenTrackIp(ip)}
                                className={`inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 font-mono text-xs ${
                                  eff.banned
                                    ? 'border-red-700 bg-red-950/60 text-red-200'
                                    : 'border-zinc-700 bg-zinc-900 text-cyan-200 hover:border-cyan-500'
                                }`}
                              >
                                <span>{ip}</span>
                                {eff.banned && (
                                  <span className="text-[10px] text-red-300">
                                    ({eff.matchedLabel || '禁'})
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                        この端末のアクセスタイムライン（最新 {trackedAccessLogs.length} 件）
                      </h3>
                      <div className="max-h-60 overflow-y-auto border border-zinc-800 bg-black/40">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-zinc-800 bg-zinc-900/80 font-mono text-[11px] text-zinc-400">
                              <th className="px-3 py-2">アクセス日時</th>
                              <th className="px-3 py-2">接続元IP</th>
                              <th className="px-3 py-2">デバイス</th>
                              <th className="px-3 py-2">画面サイズ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-900">
                            {trackedAccessLogs.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-3 py-5 text-center text-zinc-500">
                                  アクセス履歴はまだありません。
                                </td>
                              </tr>
                            ) : (
                              trackedAccessLogs.map((item) => {
                                const eff = getEffectiveIpBanStatus(item.ip, ipBans);
                                return (
                                  <tr key={item.id}>
                                    <td className="px-3 py-2 font-mono text-zinc-200">
                                      {formatDateTime(item.createdAtMs)}
                                    </td>
                                    <td className="px-3 py-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {isActionableIp(item.ip) ? (
                                          <button
                                            type="button"
                                            onClick={() => void handleOpenTrackIp(item.ip)}
                                            className="cursor-pointer font-mono text-cyan-300 underline decoration-cyan-700/60 underline-offset-2 hover:text-cyan-200"
                                          >
                                            {item.ip}
                                          </button>
                                        ) : (
                                          <span className="font-mono text-zinc-400">{item.ip}</span>
                                        )}
                                        {eff.banned && (
                                          <span className="border border-red-700 bg-red-950/70 px-1 py-0.5 text-[10px] text-red-300">
                                            {eff.matchedLabel || '禁'}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 text-zinc-300">
                                      {item.deviceType === 'mobile' ? 'スマホ' : 'PC'}{' '}
                                      {item.touchEnabled ? '(タッチON)' : ''}
                                    </td>
                                    <td className="px-3 py-2 font-mono text-zinc-400">{item.viewport}</td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {trackedClearRecords.length > 0 && (
                      <div>
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                          この端末のクリア記録（{trackedClearRecords.length} 件）
                        </h3>
                        <div className="max-h-48 overflow-y-auto border border-zinc-800 bg-black/40">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-zinc-800 bg-zinc-900/80 font-mono text-[11px] text-zinc-400">
                                <th className="px-3 py-2">クリア日時</th>
                                <th className="px-3 py-2">接続元IP</th>
                                <th className="px-3 py-2">タイム</th>
                                <th className="px-3 py-2">スコア</th>
                                <th className="px-3 py-2">メモ</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-900">
                              {trackedClearRecords.map((clr) => (
                                <tr key={clr.id}>
                                  <td className="px-3 py-2 font-mono text-zinc-200">
                                    {formatDateTime(clr.createdAtMs)}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-cyan-300">{clr.ip}</td>
                                  <td className="px-3 py-2 font-mono text-cyan-300">
                                    {formatDuration(clr.timeSec)}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-amber-300">
                                    {clr.score.toLocaleString()}
                                  </td>
                                  <td className="px-3 py-2 text-zinc-400">{clr.note || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
