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
jest.mock("expo-web-browser", () => ({ openBrowserAsync: (...a: unknown[]) => mockOpen(...a), WebBrowserPresentationStyle: { PAGE_SHEET: "pageSheet" } }));
const mockOpen = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));

import Medications from "../../app/(tabs)/(more)/clinic/medications";
import ViewerButton from "@/modules/radiology/ViewerButton";
import BillingPanel from "@/modules/dental/BillingPanel";
import { verticalsMobileStrings } from "@/i18n/modules/verticals-mobile";
import { getQueue, __resetForTests } from "@/offline/queue";
import { markOnline } from "@/offline/network";

const bootstrap = (role: string): Bootstrap => ({ apiVersion: 1, product: "clinic", serverTime: "", user: { id: "u", name: "Dr", email: "e", role, roles: [role], branchId: "clinic-1" }, org: { id: "o", name: "o", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, device: null, modules: [] });
const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};

const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const apiErr = (status: number, errorCode: string, extra: Record<string, unknown> = {}) => new ApiError(status, `HTTP_${status}`, "m", { errorCode, ...extra });
let handlers: Record<string, unknown> = {};
let calls: { product: string; method: string; path: string; body?: unknown }[] = [];
const ORDER = { id: "o1", patientId: "p1", source: "PHOTO", prescriberName: "Dr Laila", orderedOn: "2026-12-01", expiresOn: "2099-12-31", controlled: false, status: "ACTIVE", lines: [{ medicineName: "Ceftriaxone 1 g", dose: "1 g", route: "IV", frequency: "daily" }] };
beforeEach(() => {
  mockRequest.mockReset(); mockOpen.mockReset(); calls = []; mockParams = { patientId: "p1", appointmentId: "a1" }; mockBoot.current = bootstrap("NURSE"); __resetForTests(); markOnline(true);
  handlers = { "GET /nurse/mar/patients/p1/orders": { items: [ORDER, { ...ORDER, id: "o2", controlled: true, lines: [{ medicineName: "Morphine 10 mg", dose: "5 mg", route: "SC" }] }, { ...ORDER, id: "o3", status: "REVOKED" }] }, "GET /nurse/mar/patients/p1/administrations": { items: [{ id: "g1", medicineName: "Paracetamol", dose: "1 g", route: "PO", administeredAt: "2026-12-02T08:00:00Z", doctorOrderId: "o1" }] },
    "POST /exams/e1/viewer-launch": { url: "https://viewer.example.test/?study=x&token=y", expiresInSeconds: 300, notForDiagnosticUse: true },
    "GET /invoices": { invoices: [{ id: "i1", number: "INV-1", state: "PARTIALLY_PAID", totalMinor: 150000, paidMinor: 50000, balanceMinor: 100000, invoice: { currency: "EGP", issuedAt: "2026-12-01T10:00:00Z" } }, { id: "i2", number: "INV-2", state: "DRAFT", totalMinor: 20000, paidMinor: 0, balanceMinor: 20000, invoice: { currency: "EGP" } }] } };
  mockRequest.mockImplementation(async (p: string, method: string, path: string, o?: { body?: unknown }) => {
    if (method !== "GET") calls.push({ product: p, method, path, body: o?.body });
    const k = `${method} ${path}`;
    if (k in handlers) { const v = handlers[k]; if (v instanceof Error) throw v; return v; }
    throw new ApiError(404, "NOT_FOUND", "nope");
  });
});
afterEach(async () => { markOnline(true); await setLang("ar"); });

describe("nurse medications (MAR)", () => {
  it("lists orders (active, controlled, revoked) and recent doses (EN)", async () => {
    await setLang("en"); await wrap(<Medications />);
    expect(await screen.findByTestId("mar-order-o1")).toBeTruthy(); expect(screen.getByText("Controlled")).toBeTruthy(); expect(screen.getByText("Revoked")).toBeTruthy(); expect(screen.getByTestId("mar-given-g1")).toBeTruthy();
    expect(screen.queryByTestId("mar-record-o3-0")).toBeNull();
  });
  it("records a dose with only the DTO fields and the visit id", async () => {
    await setLang("en"); await wrap(<Medications />);
    await fireEvent.press(await screen.findByTestId("mar-record-o1-0")); await fireEvent.press(await screen.findByTestId("mar-confirm"));
    await waitFor(() => expect(calls).toEqual([{ product: "clinic", method: "POST", path: "/nurse/mar/administrations", body: { patientId: "p1", doctorOrderId: "o1", visitAppointmentId: "a1", medicineName: "Ceftriaxone 1 g", dose: "1 g", route: "IV" } }]));
  });
  it("a controlled medicine needs a witness before anything is sent", async () => {
    await setLang("en"); await wrap(<Medications />);
    await fireEvent.press(await screen.findByTestId("mar-record-o2-0")); await fireEvent.press(await screen.findByTestId("mar-confirm"));
    expect(calls).toEqual([]);
    await fireEvent.changeText(screen.getByTestId("mar-witness"), "Nurse Sara"); await fireEvent.press(screen.getByTestId("mar-confirm"));
    await waitFor(() => expect(calls[0]!.body).toMatchObject({ doctorOrderId: "o2", witnessName: "Nurse Sara" }));
  });
  it("shows the server's allergy refusal in danger tone (Arabic)", async () => {
    handlers["POST /nurse/mar/administrations"] = new ApiError(422, "HTTP_422", "m", { code: "ALLERGY_CONFLICT" });
    await wrap(<Medications />);
    await fireEvent.press(await screen.findByTestId("mar-record-o1-0")); await fireEvent.press(await screen.findByTestId("mar-confirm"));
    expect(await screen.findByTestId("mar-fail-ALLERGY_CONFLICT")).toBeTruthy(); expect(screen.getByText("توقف: هذا يطابق حساسية مسجلة.")).toBeTruthy();
  });
  it("offline: nothing is sent", async () => {
    await setLang("en"); await wrap(<Medications />); await screen.findByTestId("mar-order-o1");
    await act(async () => { markOnline(false); });
    expect(await screen.findByTestId("mar-offline")).toBeTruthy(); expect(calls).toEqual([]);
  });
});

describe("radiology viewer launch", () => {
  it("asks the server for a short-lived link and opens only https", async () => {
    await setLang("en"); await wrap(<ViewerButton examId="e1" />);
    await fireEvent.press(await screen.findByTestId("viewer-launch"));
    await waitFor(() => expect(mockOpen).toHaveBeenCalledWith("https://viewer.example.test/?study=x&token=y", expect.anything()));
    expect(calls).toEqual([{ product: "radiology", method: "POST", path: "/exams/e1/viewer-launch", body: {} }]);
  });
  it("refuses a non-https link and words a missing viewer", async () => {
    handlers["POST /exams/e1/viewer-launch"] = { url: "http://evil.example.com/x", expiresInSeconds: 300 };
    await setLang("en"); await wrap(<ViewerButton examId="e1" />);
    await fireEvent.press(await screen.findByTestId("viewer-launch"));
    expect(await screen.findByText("The viewer link was not secure, so it was not opened.")).toBeTruthy(); expect(mockOpen).not.toHaveBeenCalled();
  });
  it("VIEWER_NOT_CONFIGURED is explained, not retried", async () => {
    handlers["POST /exams/e1/viewer-launch"] = apiErr(409, "VIEWER_NOT_CONFIGURED");
    await wrap(<ViewerButton examId="e1" />);
    await fireEvent.press(await screen.findByTestId("viewer-launch"));
    expect(await screen.findByText("لم يُعدّ عارض صور لمؤسستك بعد.")).toBeTruthy();
  });
});

describe("dental billing summary", () => {
  it("totals issued invoices only and lists each one (EN)", async () => {
    await setLang("en"); await wrap(<BillingPanel patientRef="DP1" />);
    expect(await screen.findByTestId("dental-billing")).toBeTruthy();
    expect(screen.getByTestId("dental-billing-balance").props.children).toBe("1,000 EGP");
    expect(screen.getByText("Part paid")).toBeTruthy(); expect(screen.getByText("1 draft invoice not issued yet")).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith("dental", "GET", "/invoices", expect.objectContaining({ query: { patientRef: "DP1" } }));
  });
});

describe("vertical strings parity", () => {
  const keys = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
  const norm = (l: string[]) => [...new Set(l.map((k) => k.replace(/_(zero|one|two|few|many|other)$/, "")))].sort();
  it("EN and AR have the same keys and Western digits", async () => {
    expect(norm(keys(verticalsMobileStrings.ar))).toEqual(norm(keys(verticalsMobileStrings.en)));
    expect(JSON.stringify(verticalsMobileStrings.ar)).not.toMatch(/[٠-٩]/);
  });
});
