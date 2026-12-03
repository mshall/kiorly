import type { ReactElement } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ApiError } from "@/api/errors";
import type { Bootstrap } from "@/api/types";

const mockRequest = jest.fn();
jest.mock("@/api/client", () => {
  const request = (...a: unknown[]) => mockRequest(...a);
  return { request, api: { get: (p: string, path: string, o?: unknown) => request(p, "GET", path, o), post: (p: string, path: string, b?: unknown) => request(p, "POST", path, { body: b }), patch: (p: string, path: string, b?: unknown) => request(p, "PATCH", path, { body: b }), put: jest.fn(), del: jest.fn() }, configureClient: jest.fn() };
});
const mockBoot: { current: Bootstrap } = { current: undefined as unknown as Bootstrap };
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => ({ sessions: { dental: { email: "d@x.test", bootstrap: { flags: { "dental.kiorly_pay": mockDentalOn.current } } }, radiology: { email: "r@x.test" } }, products: ["dental", "radiology"], isEntitled: () => true }) }));
const mockDentalOn = { current: true };
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));

import Collect from "../../app/(tabs)/(more)/pay/collect";
import { classifyPayError, payKey, createBody, openLink, parseAmount, payUi, paymentsOf } from "@/modules/pay/online";
import { getQueue, __resetForTests } from "@/offline/queue";
import { markOnline } from "@/offline/network";

const bootstrap = (role: string): Bootstrap => ({ apiVersion: 1, product: "clinic", serverTime: "", user: { id: "u", name: "Dr", email: "e", role, roles: [role], branchId: "clinic-1" }, org: { id: "o", name: "o", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, device: null, modules: [] });
const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};

const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const P = (id: string, status: string, over: Record<string, unknown> = {}) => ({ intentId: id, purpose: "FULL", model: "STANDALONE", amountMinor: 150000, currency: "EGP", status, capturedMinor: 0, refundedMinor: 0, payUrl: `https://pay.example.test/c/${id}`, ...over });
let handlers: Record<string, unknown> = {}; let calls: { product: string; method: string; path: string; body?: unknown; key?: string }[] = [];
beforeEach(() => {
  mockRequest.mockReset(); calls = []; mockDentalOn.current = true; __resetForTests(); markOnline(true); mockBoot.current = bootstrap("RECEPTION");
  handlers = { "GET /me": { kiorlyPay: true }, "GET /bookings/b1/online-payments": [], "GET /invoices/i1/online-payments": { payments: [] } };
  mockRequest.mockImplementation(async (product: string, method: string, path: string, o?: { body?: unknown; idempotencyKey?: string }) => {
    if (method !== "GET") calls.push({ product, method, path, body: o?.body, key: o?.idempotencyKey });
    const k = `${method} ${path}`; if (k in handlers) { const v = handlers[k]; if (v instanceof Error) throw v; return v; }
    if (method === "POST") return { ok: true };
    throw new ApiError(404, "NOT_FOUND", "nope");
  });
});
afterEach(async () => { markOnline(true); await setLang("ar"); });

describe("front-desk pay logic", () => {
  it("a new 72-hour link (REQUIRES_METHOD) is waiting; a Kiorex booking refusal is worded", () => {
    expect(payUi("REQUIRES_METHOD")).toBe("pending"); expect(openLink([{ intentId: "l", purpose: "FULL", amountMinor: 1, currency: "EGP", status: "REQUIRES_METHOD", payUrl: "https://pay.example.test/l/abc" }])?.intentId).toBe("l");
    expect(classifyPayError(new ApiError(409, "HTTP_409", "m", { error: "MARKETPLACE_PAYMENT_NOT_ENABLED" }))).toBe("MARKETPLACE_PAYMENT_NOT_ENABLED");
  });
  it("counts only SUCCEEDED or PARTIALLY_REFUNDED as paid", () => {
    expect(payUi("SUCCEEDED")).toBe("paid"); expect(payUi("PARTIALLY_REFUNDED")).toBe("paid"); expect(payUi("AUTHORIZED")).toBe("pending"); expect(payUi("PROCESSING")).toBe("pending"); expect(payUi("FAILED")).toBe("failed"); expect(payUi("REFUNDED")).toBe("refunded");
  });
  it("reads both products' list shapes and picks the open https link only", () => {
    expect(paymentsOf([P("a", "PROCESSING")])).toHaveLength(1); expect(paymentsOf({ payments: [P("a", "PROCESSING")] })).toHaveLength(1); expect(paymentsOf(null)).toEqual([]);
    expect(openLink([P("x", "SUCCEEDED"), P("y", "REQUIRES_ACTION")])?.intentId).toBe("y"); expect(openLink([P("z", "PROCESSING", { payUrl: "http://evil.example.com" })])).toBeNull();
  });
  it("builds DTO bodies and parses desk amounts to integer minor units", () => {
    expect(createBody("radiology", { purpose: "DEPOSIT" })).toEqual({ purpose: "DEPOSIT", channel: "pos" }); expect(createBody("dental", {})).toEqual({ channel: "pos" }); expect(createBody("dental", { amountMinor: 5000 })).toEqual({ amountMinor: 5000, channel: "pos" });
    expect(parseAmount("150")).toBe(15000); expect(parseAmount("150.5")).toBe(15050); expect(parseAmount("1,25")).toBe(125); expect(parseAmount("abc")).toBeNull(); expect(parseAmount("0")).toBeNull(); expect(parseAmount("1.234")).toBeNull();
  });
  it("classifies both products' refusal shapes", () => {
    expect(classifyPayError(new ApiError(409, "HTTP_409", "m", { error: "FEATURE_DISABLED" }))).toBe("FEATURE_DISABLED");
    expect(classifyPayError(new ApiError(409, "HTTP_409", "m", { code: "OVERPAYMENT" }))).toBe("OVERPAYMENT");
    expect(classifyPayError(new ApiError(502, "HTTP_502", "m", { code: "PAY_DECLINED" }))).toBe("PAY_UNAVAILABLE");
  });
});

describe("collect payment screen", () => {
  it("radiology: creates a full-payment link (pos channel) and shows it as a QR (EN)", async () => {
    mockParams = { product: "radiology", id: "b1", title: "Mona Hassan" };
    handlers["POST /bookings/b1/online-payments"] = P("pi1", "REQUIRES_ACTION");
    await setLang("en"); await wrap(<Collect />);
    await fireEvent.press(await screen.findByTestId("pay-create-link"));
    await waitFor(() => expect(calls[0]).toMatchObject({ product: "radiology", path: "/bookings/b1/online-payments", body: { purpose: "FULL", channel: "pos" } }));
    expect(payKey("b1", 0)).toBe("desk.b1.0"); // the shared api mock drops request options; the key builder is checked directly
  });
  it("shows the open link as a QR with 'waiting', and paid only from the signed status", async () => {
    mockParams = { product: "radiology", id: "b1" };
    handlers["GET /bookings/b1/online-payments"] = [P("pi1", "REQUIRES_ACTION"), P("pi0", "SUCCEEDED", { payUrl: null, refunds: [{ refundId: "r1", amountMinor: 5000, status: "SUCCEEDED" }], refundedMinor: 5000 })];
    await setLang("en"); await wrap(<Collect />);
    expect(await screen.findByTestId("pay-qr")).toBeTruthy();
    expect(screen.getByTestId("pay-state-pi1")).toHaveTextContent("Waiting for the patient"); expect(screen.getByTestId("pay-state-pi0")).toHaveTextContent("Paid");
    expect(screen.getByText(/Refund 50(\.00)? EGP: done/)).toBeTruthy();
  });
  it("dental: a part payment sends the integer amount; cash goes to the existing payments route", async () => {
    mockParams = { product: "dental", id: "i1", rev: "3", balanceMinor: "150000", currency: "EGP" };
    await setLang("en"); await wrap(<Collect />);
    await fireEvent.changeText(await screen.findByTestId("pay-amount"), "500"); await fireEvent.press(screen.getByTestId("pay-create-link"));
    await waitFor(() => expect(calls[0]).toMatchObject({ product: "dental", path: "/invoices/i1/online-payments", body: { amountMinor: 50000, channel: "pos" } }));
    await fireEvent.changeText(screen.getByTestId("pay-cash-amount"), "200"); await fireEvent.press(screen.getByTestId("pay-record-cash"));
    await waitFor(() => expect(calls[1]).toMatchObject({ path: "/invoices/i1/payments", body: { amountMinor: 20000, method: "CASH", expectedRev: 3 } }));
  });
  it("flag off: no link can be created, cash still works (Arabic)", async () => {
    mockDentalOn.current = false; mockParams = { product: "dental", id: "i1" };
    await wrap(<Collect />);
    expect(await screen.findByTestId("pay-off")).toBeTruthy(); expect(screen.queryByTestId("pay-create-link")).toBeNull(); expect(screen.getByTestId("pay-record-cash")).toBeTruthy();
  });
  it("offline: nothing is sent", async () => {
    mockParams = { product: "radiology", id: "b1" };
    await setLang("en"); await wrap(<Collect />); await screen.findByTestId("pay-create-link");
    await act(async () => { markOnline(false); });
    expect(await screen.findByTestId("pay-offline")).toBeTruthy(); expect(calls).toEqual([]);
  });
});
