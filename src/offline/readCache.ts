// Last successful copy of each screen's data, for offline reading. It can hold health and business data, so it is stored with the offline queue's key
// (AES-256-GCM, key in Keychain / Keystore), expires after a day, and is wiped when a product session ends.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { open, seal } from "./vault";

const PREFIX = "kw-cache:";
export const MAX_CACHE_AGE_MS = 24 * 3600 * 1000;
export const cacheKey = (product: string, path: string, query?: unknown) => `${PREFIX}${product}:${path}:${JSON.stringify(query ?? {})}`;

/** Best effort: when it cannot be encrypted it is not stored at all. */
export async function writeCache(key: string, data: unknown): Promise<void> {
  try { await AsyncStorage.setItem(key, await seal(JSON.stringify({ at: new Date().toISOString(), data }))); } catch { /* no offline copy */ }
}

export async function readCache<T>(key: string, now = Date.now()): Promise<{ at: string; data: T } | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const text = raw ? await open(raw) : null;
    if (!text) return null;
    const c = JSON.parse(text) as { at: string; data: T };
    return now - new Date(c.at).getTime() < MAX_CACHE_AGE_MS ? c : null;
  } catch { return null; }
}

/** One product's copies, or all of them. Never throws: sign-out must not fail because of the cache. */
export async function clearReadCache(product?: string): Promise<void> {
  try {
    const prefix = product ? `${PREFIX}${product}:` : PREFIX;
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch { /* nothing to clear */ }
}
