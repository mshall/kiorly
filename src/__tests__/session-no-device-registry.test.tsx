(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// ---- mocks: network client, secure storage, Passport browser steps -----------------------------------------------------------------
const mockStore = new Map<string, string>();
jest.mock("@/lib/storage", () => ({
  secureStore: { get: async (k: string) => mockStore.get(k) ?? null, set: async (k: string, v: string) => { mockStore.set(k, v); }, remove: async (k: string) => { mockStore.delete(k); } },
  prefs: { get: async (k: string) => mockStore.get(`p:${k}`) ?? null, set: async (k: string, v: string) => { mockStore.set(`p:${k}`, v); } },
}));
jest.mock("@/offline/queue", () => ({ clearOwner: jest.fn(async () => {}), setActiveOwners: jest.fn() }));
jest.mock("expo-device", () => ({ deviceName: "Test phone", modelName: "Test" }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "install-1" }));

const mockCalls: { m: string; product: string; path: string; token?: string }[] = [];
let mockHooks: { refresh?: (p: string) => Promise<boolean> } = {};
const mockBoot = (p: string, email = "nadia@demo.test") => ({ apiVersion: 1, product: p, serverTime: "", user: { id: "u", name: "Dr Nadia", email, role: "DOCTOR", roles: ["DOCTOR"] }, org: { id: "o", name: "Nile Care", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, modules: [], device: { id: "d1", status: "ACTIVE" } });
let mockBootErr: unknown = null;
jest.mock("@/api/client", () => ({
  configureClient: (h: typeof mockHooks) => { mockHooks = h; },
  api: {
    get: async (product: string, path: string, o?: { auth?: { token: string } | null }) => { mockCalls.push({ m: "GET", product, path, token: o?.auth?.token }); if (mockBootErr) throw mockBootErr; return mockBoot(product); },
    post: async (product: string, path: string) => { mockCalls.push({ m: "POST", product, path }); return { id: "dev-1", deviceToken: "dt" }; },
    del: async (product: string, path: string) => { mockCalls.push({ m: "DELETE", product, path }); return {}; },
  },
}));
jest.mock("@/api/auth", () => ({ login: jest.fn(async () => ({ token: "pw-token" })), refreshTokens: jest.fn(async () => null) }));

const mockSignIn = jest.fn(); const mockEnd = jest.fn(async (_id?: unknown) => true); const mockRevoke = jest.fn(async (_t?: unknown) => {}); const mockRefresh = jest.fn();
jest.mock("@/auth/passport", () => ({
  signInWithPassport: (...a: unknown[]) => mockSignIn(...a), endPassportSession: (a?: unknown) => mockEnd(a), revokeRefreshToken: (a?: unknown) => mockRevoke(a), refreshTokens: (...a: unknown[]) => mockRefresh(...a),
}));

import { SessionProvider, useSessions } from "@/auth/SessionProvider";

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}><SessionProvider>{children}</SessionProvider></QueryClientProvider>;
const tokens = (n: number) => ({ tokens: { accessToken: `AT${n}`, refreshToken: `RT${n}`, idToken: `ID${n}`, expiresAt: Date.now() + 900_000 }, claims: { sub: `sub-${n}`, name: "Dr Nadia" } });

beforeEach(() => { mockStore.clear(); mockCalls.length = 0; mockBootErr = null; jest.clearAllMocks(); });

async function ready() {
  const h = await renderHook(() => useSessions(), { wrapper });
  await waitFor(() => expect(h.result.current.ready).toBe(true));
  return h;
}

describe("Radiology and Dental sessions have no device registry", () => {
  for (const product of ["radiology", "dental"] as const) {
    it(`${product}: signs in without calling /mobile/devices (those APIs have no such route; found on the iOS simulator)`, async () => {
      const h = await ready();
      await act(async () => { await h.result.current.signIn(product, { email: "dentist", password: "", org: "demo" }); });
      expect(mockCalls.some((c) => c.path === "/mobile/devices")).toBe(false);
      expect(h.result.current.sessions[product]).toMatchObject({ token: "pw-token" });
      expect(h.result.current.sessions[product]?.deviceRecordId).toBeUndefined();
    });
  }
  it("the Clinic product still registers its device", async () => {
    const h = await ready();
    await act(async () => { await h.result.current.signIn("clinic", { email: "a@b.test", password: "x" }); });
    expect(mockCalls.some((c) => c.m === "POST" && c.path === "/mobile/devices")).toBe(true);
  });
});
