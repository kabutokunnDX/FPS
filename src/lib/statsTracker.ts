import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { fetchClientIp, getPersistentDeviceId } from './ipUtils';

const SESSION_STORAGE_KEY = 'hb_anon_session_id';

let pageAccessLogged = false;
let pageAccessInFlight = false;

function getAnonymousSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    const nextId = `hb_${rand}`.slice(0, 64);
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `hb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function detectDeviceType(touchEnabled: boolean): 'pc' | 'mobile' {
  if (touchEnabled) return 'mobile';
  if (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) {
    return 'mobile';
  }
  return 'pc';
}

function getLocalDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeLanguage(): string {
  const raw = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'ja').replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );
  if (raw.length < 2) return 'ja';
  return raw.slice(0, 24);
}

function sanitizePagePath(): string {
  const raw = typeof window !== 'undefined' ? window.location.pathname || '/' : '/';
  const cleaned = raw.replace(/[^a-zA-Z0-9_./-]/g, '');
  if (!cleaned.startsWith('/')) return '/';
  return cleaned.slice(0, 64);
}

function getViewportString(): string {
  const w = Math.max(10, Math.min(99999, Math.round(window.innerWidth || 1280)));
  const h = Math.max(10, Math.min(99999, Math.round(window.innerHeight || 720)));
  return `${w}x${h}`.slice(0, 24);
}

export async function logPageAccess(touchEnabled: boolean): Promise<void> {
  if (pageAccessLogged || pageAccessInFlight) return;
  pageAccessInFlight = true;

  try {
    const deviceId = getPersistentDeviceId();
    const ip = await fetchClientIp();
    const now = new Date();
    const payload = {
      createdAt: serverTimestamp(),
      clientTimestampMs: Math.max(1700000000000, Math.min(4102444800000, now.getTime())),
      dateKey: getLocalDateKey(now),
      hour: Math.max(0, Math.min(23, now.getHours())),
      deviceType: detectDeviceType(touchEnabled),
      touchEnabled: Boolean(touchEnabled),
      viewport: getViewportString(),
      language: sanitizeLanguage(),
      pagePath: sanitizePagePath(),
      sessionId: getAnonymousSessionId(),
      ip,
      deviceId,
    };

    await addDoc(collection(db, 'accessLogs'), payload);
    pageAccessLogged = true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'accessLogs');
  } finally {
    pageAccessInFlight = false;
  }
}

export interface ClearRecordInput {
  timeSec: number;
  score: number;
  kills: number;
  totalEnemies: number;
  treasures: number;
  totalTreasures: number;
  touchEnabled: boolean;
  rbMode: boolean;
}

export async function logClearRecord(input: ClearRecordInput): Promise<void> {
  const deviceId = getPersistentDeviceId();
  const ip = await fetchClientIp();
  const totalEnemies = Math.max(1, Math.min(1000, Math.round(input.totalEnemies)));
  const kills = Math.max(0, Math.min(totalEnemies, Math.round(input.kills)));
  const totalTreasures = Math.max(0, Math.min(1000, Math.round(input.totalTreasures)));
  const treasures = Math.max(0, Math.min(totalTreasures, Math.round(input.treasures)));
  const timeSec = Math.max(0.1, Math.min(86400, Number(input.timeSec.toFixed(2))));
  const score = Math.max(0, Math.min(10000000, Math.round(input.score)));

  const payload = {
    createdAt: serverTimestamp(),
    timeSec,
    score,
    kills,
    totalEnemies,
    treasures,
    totalTreasures,
    deviceType: detectDeviceType(input.touchEnabled),
    touchEnabled: Boolean(input.touchEnabled),
    rbMode: Boolean(input.rbMode),
    sessionId: getAnonymousSessionId(),
    ip,
    deviceId,
    note: '',
  };

  try {
    await addDoc(collection(db, 'clearRecords'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'clearRecords');
  }
}
