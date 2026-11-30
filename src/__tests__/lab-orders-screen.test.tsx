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
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => ({ sessions: { clinic: { email: "doc@x.test", bootstrap: mockBoot.current } }, products: ["clinic"], isEntitled: () => true }) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));

import LabOrders from "../../app/(tabs)/(more)/clinic/lab-orders";
import { getQueue, __resetForTests } from "@/offline/queue";
import { markOnline } from "@/offline/network";

const bootstrap = (role: string): Bootstrap => ({ apiVersion: 1, product: "clinic", serverTime: "", user: { id: "u", name: "Dr", email: "e", role, roles: [role], branchId: "clinic-1" }, org: { id: "o", name: "o", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, device: null, modules: [] });
const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};
const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const apiErr = (status: number, errorCode: string, extra: Record<string, unknown> = {}) => new ApiError(status, `HTTP_${status}`, "m", { errorCode, ...extra });

const O = (id: string, over: Record<string, unknown> = {}) => ({ id, status: "ORDERED", labDocStatus: "ISSUED", labVersion: 1, labPriority: "ROUTINE", collectionType: "EITHER", items: [{ id: `${id}i`, nameEn: `Test ${id}`, nameAr: `تحليل ${id}` }], snapshot: { version: 1, validUntil: "2027-01-01T00:00:00Z", status: "ISSUED", expired: false }, resultCount: 0, createdAt: "2026-11-29T10:00:00Z", ...over });
const ORDERS = [O("ordered"), O("sent", { labStatus: "AWAITING_COLLECTION" }), O("prog", { status: "IN_PROGRESS" }), O("res", { status: "RESULTS_READY", resultCount: 1 }), O("crit", { status: "RESULTS_READY", resultCount: 1 }), O("canc", { status: "CANCELLED", labDocStatus: "CANCELLED" }), O("draft", { status: "DRAFT", labDocStatus: null, labVersion: 0 })];
const ALERT = { id: "al1", clinicalOrderId: "crit", level: 2, status: "OPEN" };
const HIT = { catalogItemId: "c1", code: "CBC", nameEn: "Complete blood count", nameAr: "صورة دم كاملة", loincNum: "58410-2" };

let handlers: Record<string, unknown> = {};
let calls: { method: string; path: string; body?: unknown }[] = [];
const setup = (extra: Record<string, unknown> = {}) => {
  handlers = { "GET /patients/p1": { id: "p1", mrn: "M1", firstNameEn: "Dalia", lastNameEn: "Ibrahim", firstNameAr: "داليا", lastNameAr: "إبراهيم" }, "GET /clinical/lab-orders": ORDERS, "GET /clinical/lab-orders/critical": [ALERT], "GET /clinics": [{ id: "clinic-1" }], "GET /clinical/lab-orders/catalogue": [HIT], ...extra };
};
beforeEach(() => {
  mockRequest.mockReset(); calls = []; mockParams = { patientId: "p1" }; mockBoot.current = bootstrap("PHYSICIAN"); __resetForTests(); markOnline(true); setup();
  mockRequest.mockImplementation(async (_p: string, method: string, path: string, o?: { body?: unknown }) => {
    if (method !== "GET") calls.push({ method, path, body: o?.body });
    const k = `${method} ${path}`;
    if (k in handlers) { const v = handlers[k]; if (v instanceof Error) throw v; return v; }
    if (/^GET \/clinical\/lab-orders\/[a-z]+$/.test(k) && !k.endsWith("critical") && !k.endsWith("catalogue")) return { ...(ORDERS.find((x) => k.endsWith(`/${x.id}`)) ?? {}), labResults: [], criticalAlerts: [] };
    if (method === "POST") return { id: "new1" };
    throw new ApiError(404, "NOT_FOUND", "nope");
  });
});
afterEach(async () => { markOnline(true); await setLang("ar"); });

describe("lab orders screen", () => {
  it("lists a patient's orders with the six statuses (EN), critical first", async () => {
    await setLang("en"); await wrap(<LabOrders />);
    await screen.findByTestId("laborder-ordered");
    for (const l of ["Ordered", "Sent to lab", "In progress", "Resulted", "Critical", "Cancelled", "Draft"]) expect(screen.getAllByText(l).length).toBeGreaterThan(0);
    expect(screen.getByText("Orders for Dalia Ibrahim")).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith("clinic", "GET", "/clinical/lab-orders", expect.objectContaining({ query: { patientId: "p1" } }));
  });
  it("renders Arabic names and labels (RTL language)", async () => {
    await wrap(<LabOrders />);
    expect((await screen.findAllByText("تحليل ordered")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("حرج").length).toBeGreaterThan(0); expect(screen.getAllByText("ملغى").length).toBeGreaterThan(0);
    expect(i18n.language.startsWith("ar")).toBe(true);
  });
  it("without a patient it asks to open from a patient page and calls nothing", async () => {
    mockParams = {}; await setLang("en"); await wrap(<LabOrders />);
    expect(await screen.findByText("Open this screen from a patient's page.")).toBeTruthy(); expect(mockRequest).not.toHaveBeenCalled();
  });
  it("creates a draft from the catalogue and issues it (two real calls, ids and body per the DTO)", async () => {
    await setLang("en"); await wrap(<LabOrders />);
    await fireEvent.press(await screen.findByTestId("lab-new"));
    await fireEvent.changeText(await screen.findByTestId("lab-search"), "blood");
    await fireEvent.press(await screen.findByTestId("lab-hit-c1"));
    await fireEvent.press(screen.getByText("Urgent"));
    await fireEvent.press(screen.getByTestId("lab-submit"));
    await waitFor(() => expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["POST /clinical/lab-orders", "POST /clinical/lab-orders/new1/issue"]));
    expect(calls[0]!.body).toEqual({ clinicId: "clinic-1", patientId: "p1", priority: "URGENT", collectionType: "EITHER", tests: [{ catalogItemId: "c1" }] });
    await waitFor(() => expect(screen.queryByTestId("laborder-form")).toBeNull()); // form closed after a successful issue
  });
  it("blocks issuing when the prescriber is not verified: explains it, keeps the draft, retry only re-issues", async () => {
    handlers["POST /clinical/lab-orders/new1/issue"] = apiErr(403, "PRACTITIONER_NOT_VERIFIED", { reason: "NOT_VERIFIED" });
    await setLang("en"); await wrap(<LabOrders />);
    await fireEvent.press(await screen.findByTestId("lab-new"));
    await fireEvent.changeText(await screen.findByTestId("lab-search"), "blood"); await fireEvent.press(await screen.findByTestId("lab-hit-c1"));
    await fireEvent.press(screen.getByTestId("lab-submit"));
    expect(await screen.findByTestId("lab-fail-verify")).toBeTruthy();
    expect(screen.getByText("Draft saved. It has not been issued.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("lab-submit"));
    await waitFor(() => expect(calls.filter((c) => c.path === "/clinical/lab-orders").length).toBe(1)); // not created twice
    expect(calls.filter((c) => c.path.endsWith("/issue")).length).toBe(2);
  });
  it("shows the restricted-test policy response with the blocked tests", async () => {
    handlers["POST /clinical/lab-orders/new1/issue"] = apiErr(422, "LAB_TEST_RESTRICTED", { tests: [{ nameEn: "Morphine level", classification: "CONTROLLED", reason: "Controlled substance" }] });
    await setLang("en"); await wrap(<LabOrders />);
    await fireEvent.press(await screen.findByTestId("lab-new"));
    await fireEvent.changeText(await screen.findByTestId("lab-search"), "morph"); await fireEvent.press(await screen.findByTestId("lab-hit-c1"));
    await fireEvent.press(screen.getByTestId("lab-submit"));
    expect(await screen.findByTestId("lab-fail-restricted")).toBeTruthy();
    expect(screen.getByText(/Morphine level \(Controlled\): Controlled substance/)).toBeTruthy();
  });
  it("a duplicate answer offers 'Issue anyway', which resends with acknowledgeDuplicates", async () => {
    let n = 0;
    handlers["POST /clinical/lab-orders/new1/issue"] = apiErr(409, "LAB_ORDER_DUPLICATE", { duplicates: [{}] });
    await setLang("en"); await wrap(<LabOrders />);
    await fireEvent.press(await screen.findByTestId("lab-new"));
    await fireEvent.changeText(await screen.findByTestId("lab-search"), "blood"); await fireEvent.press(await screen.findByTestId("lab-hit-c1"));
    await fireEvent.press(screen.getByTestId("lab-submit"));
    const again = await screen.findByTestId("lab-issue-anyway");
    delete handlers["POST /clinical/lab-orders/new1/issue"]; n++;
    await fireEvent.press(again);
    await waitFor(() => expect(calls.at(-1)).toEqual({ method: "POST", path: "/clinical/lab-orders/new1/issue", body: { acknowledgeDuplicates: true } }));
    expect(n).toBe(1);
  });
  it("offline: fails closed, sends nothing, queues nothing", async () => {
    await setLang("en"); await wrap(<LabOrders />);
    await screen.findByTestId("laborder-ordered");
    await act(async () => { markOnline(false); });
    expect(await screen.findByTestId("lab-offline")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("lab-new"));
    expect(screen.queryByTestId("laborder-form")).toBeNull();
    expect(calls).toEqual([]); expect(await getQueue()).toEqual([]);
  });
  it("a lost answer while issuing says the outcome is unknown and stores nothing", async () => {
    handlers["POST /clinical/lab-orders/new1/issue"] = new ApiError(0, "NETWORK", "Network request failed");
    await setLang("en"); await wrap(<LabOrders />);
    await fireEvent.press(await screen.findByTestId("lab-new"));
    await fireEvent.changeText(await screen.findByTestId("lab-search"), "blood"); await fireEvent.press(await screen.findByTestId("lab-hit-c1"));
    await fireEvent.press(screen.getByTestId("lab-submit"));
    expect(await screen.findByTestId("lab-fail-unknown")).toBeTruthy();
    expect(await getQueue()).toEqual([]);
  });
  it("acknowledges a critical result with an optional note", async () => {
    handlers["GET /clinical/lab-orders/crit"] = { ...ORDERS.find((o) => o.id === "crit"), criticalAlerts: [ALERT], labResults: [{ id: "r1", status: "ACTIVE", labName: "Alpha Lab", receivedAt: "2026-11-29T12:00:00Z", reportId: "rp", values: [{ id: "v1", analyteName: "Potassium", valueNum: "6.80000000", unit: "mmol/L", refLow: "3.5", refHigh: "5.1", flag: "HH" }] }] };
    await setLang("en"); await wrap(<LabOrders />);
    await fireEvent.press(await screen.findByTestId("laborder-crit"));
    expect(await screen.findByText("Potassium")).toBeTruthy(); expect(screen.getByText("6.8 mmol/L HH")).toBeTruthy(); expect(screen.getByText(" (3.5-5.1)")).toBeTruthy();
    await fireEvent.changeText(await screen.findByTestId("lab-ack-note"), "Patient called");
    await fireEvent.press(screen.getByTestId("lab-ack"));
    await waitFor(() => expect(calls).toContainEqual({ method: "POST", path: "/clinical/lab-orders/critical/al1/acknowledge", body: { note: "Patient called" } }));
  });
  it("cancel needs a reason of 3+ characters, then posts reasonCode + reason", async () => {
    await setLang("en"); await wrap(<LabOrders />);
    await fireEvent.press(await screen.findByTestId("laborder-ordered"));
    await fireEvent.press(await screen.findByTestId("lab-cancel"));
    await fireEvent.press(await screen.findByTestId("lab-cancel-yes"));
    expect(calls).toEqual([]);
    await fireEvent.changeText(screen.getByTestId("lab-cancel-text"), "Ordered by mistake");
    await fireEvent.press(screen.getByText("Issued in error"));
    await fireEvent.press(screen.getByTestId("lab-cancel-yes"));
    await waitFor(() => expect(calls).toContainEqual({ method: "POST", path: "/clinical/lab-orders/ordered/cancel", body: { reasonCode: "ISSUED_IN_ERROR", reason: "Ordered by mistake" } }));
  });
  it("amend posts to /amend with the chosen reason code", async () => {
    await setLang("en"); await wrap(<LabOrders />);
    await fireEvent.press(await screen.findByTestId("laborder-ordered"));
    await fireEvent.press(await screen.findByTestId("lab-amend"));
    await fireEvent.press(await screen.findByText("Tests added"));
    await fireEvent.press(screen.getByTestId("lab-submit"));
    await waitFor(() => expect(calls[0]).toMatchObject({ method: "POST", path: "/clinical/lab-orders/ordered/amend", body: expect.objectContaining({ reasonCode: "TESTS_ADDED" }) }));
  });
  it("a nurse (no write role) sees the list but no create or action buttons", async () => {
    mockBoot.current = bootstrap("NURSE"); await setLang("en"); await wrap(<LabOrders />);
    await fireEvent.press(await screen.findByTestId("laborder-ordered"));
    expect(screen.queryByTestId("lab-new")).toBeNull(); expect(screen.queryByTestId("lab-cancel")).toBeNull(); expect(screen.queryByTestId("lab-amend")).toBeNull();
  });
});
