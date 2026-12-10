jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

// findBy*/waitFor wait up to 10 s (condition-based; they return as soon as the condition holds). The 1 s default flaked on cold runs.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require("@testing-library/react-native").configure({ asyncUtilTimeout: 10_000 });

// Native AES and Keychain are not there under Jest: an in-memory stand-in with the same shape (the offline queue is sealed with them).
jest.mock("expo-secure-store", () => {
  const m = new Map<string, string>();
  return { AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1, getItemAsync: jest.fn(async (k: string) => m.get(k) ?? null), setItemAsync: jest.fn(async (k: string, v: string) => void m.set(k, v)), deleteItemAsync: jest.fn(async (k: string) => void m.delete(k)), __store: m };
});
jest.mock("expo-crypto", () => {
  const actual = jest.requireActual("expo-crypto");
  const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");
  const flip = (b: Uint8Array) => b.map((x) => x ^ 0x5a);
  return {
    ...actual,
    randomUUID: () => require("crypto").randomUUID(),
    AESEncryptionKey: { generate: async () => ({ encoded: async () => "dGVzdC1rZXk=" }), import: async (s: string) => ({ encoded: async () => s }) },
    AESSealedData: { fromCombined: (s: string) => Buffer.from(s, "base64") },
    aesEncryptAsync: async (plain: Uint8Array) => ({ combined: async () => b64(flip(plain)) }),
    aesDecryptAsync: async (sealed: Uint8Array) => flip(new Uint8Array(sealed)),
  };
});
