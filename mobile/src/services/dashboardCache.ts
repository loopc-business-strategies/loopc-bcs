import { Platform } from 'react-native'
import { fetchDashboard, type DashboardPayload } from '@/src/api/dashboard'
import { fetchCurrencies, resolveBaseCurrencyCode } from '@/src/api/currencies'

export type DashboardCacheEntry = {
  payload: DashboardPayload
  baseCurrencyCode: string
  savedAt: number
}

const memory = new Map<string, DashboardCacheEntry>()
const CACHE_FILE = 'loopc-bcs-dashboard-cache-v1.json'
const MAX_AGE_MS = 24 * 60 * 60 * 1000

/** Stable per-user key (not session epoch) so cache survives re-login. */
export function dashboardCacheKey(companyCode: string, userId: string): string {
  return `${String(companyCode || '').trim().toLowerCase()}:${String(userId || '').trim()}`
}

export function peekDashboardCache(key: string): DashboardCacheEntry | null {
  if (!key || key.endsWith(':')) return null
  const hit = memory.get(key)
  if (!hit) return null
  if (Date.now() - hit.savedAt > MAX_AGE_MS) {
    memory.delete(key)
    return null
  }
  return hit
}

export function putDashboardCacheMemory(
  key: string,
  payload: DashboardPayload,
  baseCurrencyCode = 'USD',
): DashboardCacheEntry {
  const entry: DashboardCacheEntry = {
    payload,
    baseCurrencyCode: baseCurrencyCode || 'USD',
    savedAt: Date.now(),
  }
  memory.set(key, entry)
  return entry
}

async function readDiskStore(): Promise<Record<string, DashboardCacheEntry>> {
  try {
    if (Platform.OS === 'web') {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CACHE_FILE) : null
      if (!raw) return {}
      const parsed = JSON.parse(raw) as Record<string, DashboardCacheEntry>
      return parsed && typeof parsed === 'object' ? parsed : {}
    }
    const FS = await import('expo-file-system/legacy')
    const dir = FS.cacheDirectory || FS.documentDirectory
    if (!dir) return {}
    const path = `${dir}${CACHE_FILE}`
    const info = await FS.getInfoAsync(path)
    if (!info.exists) return {}
    const raw = await FS.readAsStringAsync(path)
    const parsed = JSON.parse(raw) as Record<string, DashboardCacheEntry>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

async function writeDiskStore(store: Record<string, DashboardCacheEntry>): Promise<void> {
  try {
    const json = JSON.stringify(store)
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(CACHE_FILE, json)
      return
    }
    const FS = await import('expo-file-system/legacy')
    const dir = FS.cacheDirectory || FS.documentDirectory
    if (!dir) return
    await FS.writeAsStringAsync(`${dir}${CACHE_FILE}`, json)
  } catch {
    /* ignore disk quota / private mode */
  }
}

export async function readDashboardCache(key: string): Promise<DashboardCacheEntry | null> {
  const mem = peekDashboardCache(key)
  if (mem) return mem
  const store = await readDiskStore()
  const hit = store[key]
  if (!hit?.payload || Date.now() - Number(hit.savedAt || 0) > MAX_AGE_MS) {
    return null
  }
  memory.set(key, hit)
  return hit
}

export async function writeDashboardCache(
  key: string,
  payload: DashboardPayload,
  baseCurrencyCode = 'USD',
): Promise<DashboardCacheEntry> {
  const entry = putDashboardCacheMemory(key, payload, baseCurrencyCode)
  const store = await readDiskStore()
  store[key] = entry
  // Keep store small: drop expired + cap entries
  const now = Date.now()
  for (const [k, v] of Object.entries(store)) {
    if (!v?.savedAt || now - v.savedAt > MAX_AGE_MS) delete store[k]
  }
  const keys = Object.keys(store)
  if (keys.length > 8) {
    keys
      .sort((a, b) => Number(store[a]?.savedAt || 0) - Number(store[b]?.savedAt || 0))
      .slice(0, keys.length - 8)
      .forEach((k) => delete store[k])
  }
  void writeDiskStore(store)
  return entry
}

export async function clearDashboardCache(key?: string): Promise<void> {
  if (key) {
    memory.delete(key)
    const store = await readDiskStore()
    if (store[key]) {
      delete store[key]
      await writeDiskStore(store)
    }
    return
  }
  memory.clear()
  await writeDiskStore({})
}

/** Warm cache right after login / session restore so Home can paint instantly. */
export async function prefetchDashboard(token: string, key: string): Promise<DashboardCacheEntry | null> {
  if (!token || !key) return null
  try {
    const [dash, currenciesRes] = await Promise.all([
      fetchDashboard(token),
      fetchCurrencies(token).catch(() => null),
    ])
    const base = currenciesRes
      ? resolveBaseCurrencyCode(currenciesRes.currencies, 'USD')
      : peekDashboardCache(key)?.baseCurrencyCode || 'USD'
    return writeDashboardCache(key, dash, base)
  } catch {
    return peekDashboardCache(key) || (await readDashboardCache(key))
  }
}
