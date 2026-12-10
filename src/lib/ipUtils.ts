import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';

const DEVICE_STORAGE_KEY = 'hb_device_id';
const DEVICE_COOKIE_NAME = 'hb_did';

let cachedIp: string | null = null;
let ipPromise: Promise<string> | null = null;
let cachedDeviceId: string | null = null;

export function sanitizeIp(raw: unknown): string {
  if (typeof raw !== 'string') return 'unknown';
  const cleaned = raw
    .trim()
    .replace(/^::ffff:/i, '')
    .replace(/%[a-zA-Z0-9_.-]+$/, '')
    .replace(/[^0-9a-fA-F.:_-]/g, '')
    .slice(0, 64);
  if (!cleaned || cleaned.length < 3) return 'unknown';
  return cleaned;
}

export function sanitizeDeviceId(raw: unknown): string {
  if (typeof raw !== 'string') return 'dev_unknown';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!cleaned || cleaned.length < 8) return 'dev_unknown';
  return cleaned;
}

function readDeviceCookie(): string | null {
  try {
    const parts = document.cookie ? document.cookie.split(';') : [];
    for (const part of parts) {
      const eq = part.indexOf('=');
      if (eq === -1) continue;
      const k = part.slice(0, eq).trim();
      if (k === DEVICE_COOKIE_NAME) {
        const val = decodeURIComponent(part.slice(eq + 1).trim());
        const clean = sanitizeDeviceId(val);
        if (clean !== 'dev_unknown') return clean;
      }
    }
  } catch {}
  return null;
}

function persistDeviceId(id: string): void {
  try {
    window.localStorage.setItem(DEVICE_STORAGE_KEY, id);
  } catch {}
  try {
    document.cookie = `${DEVICE_COOKIE_NAME}=${encodeURIComponent(id)}; max-age=31536000; path=/; SameSite=Lax`;
  } catch {}
}

export function getPersistentDeviceId(): string {
  if (cachedDeviceId && cachedDeviceId !== 'dev_unknown') return cachedDeviceId;

  let existing: string | null = null;
  try {
    const fromLs = sanitizeDeviceId(window.localStorage.getItem(DEVICE_STORAGE_KEY));
    if (fromLs !== 'dev_unknown') existing = fromLs;
  } catch {}

  if (!existing) {
    existing = readDeviceCookie();
  }

  if (existing) {
    cachedDeviceId = existing;
    persistDeviceId(existing);
    return existing;
  }

  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  const nextId = `dev_${rand}`.slice(0, 64);
  cachedDeviceId = nextId;
  persistDeviceId(nextId);
  return nextId;
}

export function isIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}

export function expandIpv6Groups(ip: string): string[] | null {
  if (!ip.includes(':')) return null;
  const clean = ip.replace(/%[a-zA-Z0-9_.-]+$/, '').toLowerCase();
  const halves = clean.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 0)) {
    return null;
  }

  const full = [...left, ...new Array<string>(Math.max(0, missing)).fill('0'), ...right];
  if (full.length !== 8) return null;
  if (!full.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return full.map((g) => g.padStart(4, '0'));
}

export interface IpPrefixTarget {
  key: string;
  pattern: string;
  scopeLabel: string;
}

export function getIpPrefixTargets(rawIp: string): {
  exactKey: string;
  narrow?: IpPrefixTarget;
  wide?: IpPrefixTarget;
} {
  const clean = sanitizeIp(rawIp);
  if (clean === 'unknown') {
    return { exactKey: 'ip_unknown' };
  }

  if (isIpv4(clean)) {
    const [a, b, c] = clean.split('.');
    return {
      exactKey: `ip_${clean.replace(/\./g, '_')}`,
      narrow: {
        key: `pfx24_${a}_${b}_${c}`,
        pattern: `${a}.${b}.${c}.*`,
        scopeLabel: '上3ブロック (/24)',
      },
      wide: {
        key: `pfx16_${a}_${b}`,
        pattern: `${a}.${b}.*.*`,
        scopeLabel: '上2ブロック (/16)',
      },
    };
  }

  const v6 = expandIpv6Groups(clean);
  if (v6) {
    const p64 = v6.slice(0, 4).join('-');
    const p48 = v6.slice(0, 3).join('-');
    return {
      exactKey: `ip_${clean.replace(/:/g, '-')}`.slice(0, 128),
      narrow: {
        key: `v6p64_${p64}`,
        pattern: `${v6.slice(0, 4).join(':')}::/64`,
        scopeLabel: 'IPv6 上位64bit (/64)',
      },
      wide: {
        key: `v6p48_${p48}`,
        pattern: `${v6.slice(0, 3).join(':')}::/48`,
        scopeLabel: 'IPv6 上位48bit (/48)',
      },
    };
  }

  return {
    exactKey: `ip_${clean.replace(/\./g, '_').replace(/:/g, '-')}`.slice(0, 128),
  };
}

export function ipPatternToDocId(patternOrIp: string): string {
  const trimmed = patternOrIp.trim();
  const ipv4Star24 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\*$/.exec(trimmed);
  if (ipv4Star24) {
    return `pfx24_${ipv4Star24[1]}_${ipv4Star24[2]}_${ipv4Star24[3]}`;
  }
  const ipv4Star16 = /^(\d{1,3})\.(\d{1,3})\.\*\.\*$/.exec(trimmed);
  if (ipv4Star16) {
    return `pfx16_${ipv4Star16[1]}_${ipv4Star16[2]}`;
  }
  const v6p64 = /^([0-9a-fA-F:]+)::\/64$/.exec(trimmed);
  if (v6p64) {
    const groups = expandIpv6Groups(`${v6p64[1]}::`);
    if (groups) return `v6p64_${groups.slice(0, 4).join('-')}`;
  }
  const v6p48 = /^([0-9a-fA-F:]+)::\/48$/.exec(trimmed);
  if (v6p48) {
    const groups = expandIpv6Groups(`${v6p48[1]}::`);
    if (groups) return `v6p48_${groups.slice(0, 3).join('-')}`;
  }
  return ipToDocId(trimmed);
}

export function ipToDocId(ip: string): string {
  const clean = sanitizeIp(ip);
  if (!clean || clean === 'unknown') return 'ip_unknown';
  return `ip_${clean.replace(/\./g, '_').replace(/:/g, '-')}`.slice(0, 128);
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchClientIp(): Promise<string> {
  if (cachedIp) return cachedIp;
  if (ipPromise) return ipPromise;

  ipPromise = (async () => {
    const localData = (await fetchJsonWithTimeout('/api/client-ip', 2500)) as { ip?: string } | null;
    const localIp = sanitizeIp(localData?.ip);
    if (localIp !== 'unknown') {
      cachedIp = localIp;
      return localIp;
    }

    const extData = (await fetchJsonWithTimeout('https://api64.ipify.org?format=json', 2500)) as {
      ip?: string;
    } | null;
    const extIp = sanitizeIp(extData?.ip);
    cachedIp = extIp;
    return extIp;
  })();

  try {
    return await ipPromise;
  } finally {
    ipPromise = null;
  }
}

export async function checkVisitorBanned(ip: string, deviceId: string): Promise<boolean> {
  const checks: Promise<boolean>[] = [];

  const targets = getIpPrefixTargets(ip);
  const ipKeys = [targets.exactKey, targets.narrow?.key, targets.wide?.key].filter(
    (k): k is string => Boolean(k && k !== 'ip_unknown')
  );

  for (const key of ipKeys) {
    checks.push(
      getDoc(doc(db, 'ipBans', key))
        .then((snap) => snap.exists() && snap.data()?.banned === true)
        .catch(() => false)
    );
  }

  const cleanDev = sanitizeDeviceId(deviceId);
  if (cleanDev !== 'dev_unknown') {
    checks.push(
      getDoc(doc(db, 'deviceBans', cleanDev))
        .then((snap) => snap.exists() && snap.data()?.banned === true)
        .catch(() => false)
    );
  }

  if (checks.length === 0) return false;
  const results = await Promise.all(checks);
  return results.some(Boolean);
}
