/**
 * The offline queue holds vitals and visit notes, so on a phone it is stored encrypted: AES-256-GCM with a key that lives only in the Keychain / Keystore.
 * Web (development) keeps plain text: SecureStore is not available there and a session-held key would lose the queue on reload.
 */
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";

const KEY_NAME = "kw-offline-key-v1";
export const SEALED = "enc1:";
let cached: AESEncryptionKey | null = null;

/** null = no key on this device. A Keychain error is thrown (try again later), never read as "no key". */
async function loadKey(): Promise<AESEncryptionKey | null> {
  if (cached) return cached;
  const stored = await SecureStore.getItemAsync(KEY_NAME);
  return stored ? (cached = await AESEncryptionKey.import(stored, "base64")) : null;
}
async function ensureKey() {
  const k = await loadKey();
  if (k) return k;
  const fresh = await AESEncryptionKey.generate();
  await SecureStore.setItemAsync(KEY_NAME, await fresh.encoded("base64"), { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  return (cached = fresh);
}

/** Throws when it cannot encrypt: the caller must never fall back to writing clinical data in the clear. */
export async function seal(text: string): Promise<string> {
  if (Platform.OS === "web") return text;
  const sealed = await aesEncryptAsync(new TextEncoder().encode(text), await ensureKey());
  return SEALED + (await sealed.combined("base64"));
}

/** Returns the plain text, or null when it can never be read again (key gone, e.g. restored onto another phone, or tampered). */
export async function open(stored: string): Promise<string | null> {
  if (!stored.startsWith(SEALED)) return stored; // written before encryption (or web)
  const key = await loadKey();
  if (!key) return null;
  try { return new TextDecoder().decode(await aesDecryptAsync(AESSealedData.fromCombined(stored.slice(SEALED.length)), key)); }
  catch { return null; }
}

export const __forgetKeyForTests = () => { cached = null; };
