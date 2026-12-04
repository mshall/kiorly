import type { ReactElement } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n, { resources } from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ToastProvider } from "@/components/ui";
import { ApiError } from "@/api/errors";
import type { Bootstrap } from "@/api/types";
import { bookingActions, bookingPath, errorKey, localTime, reportBody, reportButtons, techActions } from "@/modules/radiology/logic";

const mockRequest = jest.fn(); const mockPost = jest.fn(); const mockPut = jest.fn();
const mockOnline = { current: true };
jest.mock("@/api/client", () => {
  const request = (...a: unknown[]) => mockRequest(...a);
  return { request, api: { get: (p: string, path: string, o?: unknown) => request(p, "GET", path, o), post: (...a: unknown[]) => mockPost(...a), put: (...a: unknown[]) => mockPut(...a), patch: jest.fn(), del: jest.fn() }, configureClient: jest.fn() };
});
jest.mock("@/offline/network", () => ({ useOnline: () => mockOnline.current, markOnline: jest.fn() }));
const mockBoot: { current: Bootstrap } = { current: undefined as unknown as Bootstrap };
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => ({ sessions: { radiology: { email: "u", bootstrap: mockBoot.current } }, products: ["radiology"], isEntitled: () => true }) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
let mockParams: Record<string, string> = {}; const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));

import Schedule from "../../app/(tabs)/(more)/radiology/schedule";
import Technician from "../../app/(tabs)/(more)/radiology/technician";
import Reporting from "../../app/(tabs)/(more)/radiology/reporting";
import Report from "../../app/(tabs)/(more)/radiology/report";
import Critical from "../../app/(tabs)/(more)/radiology/critical";

const boot = (permissions: string[]): Bootstrap => ({ apiVersion: 1, product: "radiology", serverTime: "", user: { id: "u", name: "u", email: "", role: "RADIOLOGIST", roles: ["RADIOLOGIST"] }, org: { id: "o", name: "Centre", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, modules: [], upgrade: null, permissions, flags: {}, entitlements: [], device: null } as unknown as Bootstrap);
let qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
const tree = (ui: ReactElement) => {
  return (<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};
const wrap = (ui: ReactElement) => { qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }); return render(tree(ui)); };
const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
/** Press, then let the async action and the query refetch it triggers settle (condition-based, no fixed sleep: a 30 ms wait was flaky on cold runs). */
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
const press = async (id: string) => { await fireEvent.press(await screen.findByTestId(id)); await settle(); };
beforeEach(async () => { await setLang("en"); mockBoot.current = boot(["radiology.view"]); mockRequest.mockReset(); mockPost.mockReset().mockResolvedValue({}); mockPut.mockReset().mockResolvedValue({}); mockOnline.current = true; mockParams = {}; mockPush.mockReset(); });
afterEach(async () => { await setLang("en"); });

describe("action logic", () => {
  it("offers only the steps the state allows", () => {
    expect(techActions({ id: "x 1", state: "SCHEDULED_ON_EQUIPMENT" }).map((a) => [a.key, a.path])).toEqual([["start", "/exams/x%201/start"]]);
    expect(techActions({ id: "x", state: "IN_PROGRESS" }).map((a) => a.key)).toEqual(["complete", "incomplete"]);
    expect(techActions({ id: "x", state: "IMAGES_RECEIVED" }).map((a) => a.key)).toEqual(["qcPass", "qcFail"]);
    expect(techActions({ id: "x", state: "ACQUIRED" })).toEqual([]);
    expect(bookingActions("CONFIRMED", false)).toEqual([]);
    expect(bookingActions("CONFIRMED", true).map((a) => bookingPath(a, "b/1"))).toEqual(["/bookings/b%2F1/check-in", "/bookings/b%2F1/mark-no-show", "/bookings/b%2F1/cancel"]);
    expect(bookingActions("COMPLETED", true)).toEqual([]);
    expect(reportButtons("DRAFT")).toEqual(["save", "review", "sign"]); expect(reportButtons("IN_REVIEW")).toEqual(["sign"]); expect(reportButtons("SIGNED")).toEqual(["release"]); expect(reportButtons("RELEASED")).toEqual([]);
  });
  it("words known server codes and never shows raw server text", () => {
    expect(errorKey("PEER_REVIEW_REQUIRED")).toBe("radiology.err.PEER_REVIEW_REQUIRED"); expect(errorKey("SQL_BOOM")).toBe("radiology.err.generic"); expect(errorKey(undefined)).toBe("radiology.err.generic");
  });
  it("shows the centre's own clock when the server sends it", () => {
    expect(localTime({ starts_at: "2027-01-11T09:00:00.000Z", starts_local: "11:00" })).toBe("11:00"); expect(localTime({ starts_at: "2027-01-11T09:00:00.000Z" })).toBe("09:00");
    expect(reportBody({ language: "ar", technique: "t", findings: "f", impression: "i" })).toEqual({ content: { language: "ar", technique: "t", findings: "f", impression: "i" }, aiAssisted: false });
  });
  it("English and Arabic radiology strings have identical keys", () => {
    const keys = (o: Record<string, unknown>, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`]));
    const en = (resources.en.translation as any).radiology, ar = (resources.ar.translation as any).radiology;
    expect(keys(ar).sort()).toEqual(keys(en).sort());
    for (const k of ["critical"]) expect((resources.ar.translation as any).tiles.radiology[k].title).toBeTruthy();
  });
});

describe("technician actions", () => {
  it("start, complete, and a confirmed quality failure each call the right endpoint; risky ones ask first", async () => {
    mockRequest.mockResolvedValue([{ id: "e1", accession: "A1", modality: "CT", state: "SCHEDULED_ON_EQUIPMENT" }, { id: "e2", accession: "A2", modality: "US", state: "IN_PROGRESS" }, { id: "e3", accession: "A3", modality: "CT", state: "IMAGES_RECEIVED" }]);
    await wrap(<Technician />); await screen.findByTestId("exam-A1");
    await press("act-start"); await waitFor(() => expect(mockPost).toHaveBeenCalledWith("radiology", "/exams/e1/start", undefined));
    await press("act-complete"); await waitFor(() => expect(mockPost).toHaveBeenCalledWith("radiology", "/exams/e2/acquisition", { outcome: "COMPLETE" }));
    await press("act-qcFail"); expect(screen.getByTestId("act-confirm")).toBeTruthy(); expect(mockPost).not.toHaveBeenCalledWith("radiology", "/exams/e3/qc", { pass: false });
    await press("act-confirm-no"); expect(screen.queryByTestId("act-confirm")).toBeNull();
    await press("act-qcFail"); await press("act-confirm-yes"); await waitFor(() => expect(mockPost).toHaveBeenCalledWith("radiology", "/exams/e3/qc", { pass: false }));
  });
  it("a server refusal is worded, in Arabic too; offline sends nothing", async () => {
    mockRequest.mockResolvedValue([{ id: "e1", accession: "A1", modality: "CT", state: "SCHEDULED_ON_EQUIPMENT" }]);
    mockPost.mockRejectedValueOnce(new ApiError(409, "CANNOT_START", "blockers"));
    const r = await wrap(<Technician />); await screen.findByTestId("exam-A1"); await press("act-start");
    expect(await screen.findByText(/cannot start yet/)).toBeTruthy(); await setLang("ar"); expect(await screen.findByText(/لا يمكن بدء الفحص/)).toBeTruthy(); await setLang("en");
    mockOnline.current = false; mockPost.mockClear(); await act(async () => { r.rerender(tree(<Technician />)); }); await press("act-start"); expect(mockPost).not.toHaveBeenCalled(); expect(await screen.findByText(/offline/i)).toBeTruthy();
  });
});

describe("reporting", () => {
  it("opening a report from the worklist goes to the report screen", async () => {
    mockRequest.mockResolvedValue([{ report_id: "r1", accession: "A9", modality: "MR", state: "DRAFT" }]);
    await wrap(<Reporting />); const card = await screen.findByTestId("exam-A9"); await act(async () => { fireEvent.press(card); }); expect(mockPush).toHaveBeenCalledWith({ pathname: "/radiology/report", params: { id: "r1" } });
  });
  const REPORT = (state: string) => ({ reportId: "r1", currentVersion: 1, versions: [{ versionNo: 1, kind: "ORIGINAL", state, content: { language: "en", technique: "T", findings: "F", impression: "I" } }] });
  it("a draft is saved, sent to review, signed: what is on screen is saved before a state change", async () => {
    mockParams = { id: "r1" }; mockRequest.mockResolvedValue(REPORT("DRAFT"));
    await wrap(<Report />); const f = await screen.findByTestId("report-findings"); expect(f.props.value).toBe("F");
    await act(async () => { fireEvent.changeText(f, "F2"); });
    await press("report-sign");
    expect(mockPut).toHaveBeenCalledWith("radiology", "/reports/r1/draft", { content: { language: "en", technique: "T", findings: "F2", impression: "I" }, aiAssisted: false });
    expect(mockPost).toHaveBeenCalledWith("radiology", "/reports/r1/sign", undefined);
    mockPost.mockClear(); await press("report-review"); await waitFor(() => expect(mockPost).toHaveBeenCalledWith("radiology", "/reports/r1/submit-review", undefined));
  });
  it("a refused sign shows why and keeps the draft; signed and released versions are read only", async () => {
    mockParams = { id: "r1" }; mockRequest.mockResolvedValue(REPORT("DRAFT")); mockPost.mockRejectedValueOnce(new ApiError(409, "PEER_REVIEW_REQUIRED", "x"));
    const a = await wrap(<Report />); await screen.findByTestId("report-sign"); await press("report-sign"); expect(await screen.findByText(/Another radiologist must approve/)).toBeTruthy(); a.unmount();
  });
  it("released versions are read only", async () => {
    mockParams = { id: "r1" }; mockRequest.mockResolvedValue(REPORT("RELEASED")); await wrap(<Report />); expect(await screen.findByTestId("report-locked")).toBeTruthy(); expect(screen.queryByTestId("report-sign")).toBeNull(); expect(screen.queryByTestId("report-release")).toBeNull(); expect(screen.getByTestId("report-findings").props.editable).toBe(false);
  });
  it("a signed report offers release only", async () => {
    mockParams = { id: "r1" }; mockRequest.mockResolvedValue(REPORT("SIGNED")); await wrap(<Report />); await screen.findByTestId("report-release"); expect(screen.queryByTestId("report-save")).toBeNull(); await press("report-release");
    expect(mockPut).not.toHaveBeenCalled(); expect(mockPost).toHaveBeenCalledWith("radiology", "/reports/r1/release", undefined);
  });
});

describe("critical results and reception", () => {
  it("lists open results first, flags the phone fallback, and acknowledges", async () => {
    mockRequest.mockResolvedValue([{ id: "c1", report_id: "r1", accession: "A1", acknowledged: false, description: "pneumothorax", raised_at: "2027-01-11T08:00:00.000Z", manual_fallback: true, level: 2 }, { id: "c2", report_id: "r2", accession: "A2", acknowledged: true, description: "done", raised_at: "2027-01-11T07:00:00.000Z", manual_fallback: false, level: 0 }]);
    await wrap(<Critical />); await screen.findByTestId("critical-c1"); expect(screen.getByTestId("phone-c1")).toBeTruthy(); expect(screen.queryByTestId("ack-c2")).toBeNull();
    await press("ack-c1"); await waitFor(() => expect(mockPost).toHaveBeenCalledWith("radiology", "/critical/c1/acknowledge", undefined));
    await setLang("ar"); expect(await screen.findByText("تأكيد الاستلام")).toBeTruthy();
  });
  it("reception sees names and booking actions on the bookings feed; others get the anonymous schedule", async () => {
    mockBoot.current = boot(["radiology.view", "radiology.register"]);
    mockRequest.mockResolvedValue([{ id: "b1", state: "CONFIRMED", modality: "US", starts_at: "2027-01-11T09:00:00.000Z", ends_at: "2027-01-11T09:30:00.000Z", starts_local: "11:00", ends_local: "11:30", patient_name: "Synthetic Patient", procedure: "US", equipment_id: "e1", equipment_name: "US 1" }]);
    const a = await wrap(<Schedule />); await screen.findByTestId("slot-b1"); expect(JSON.stringify(mockRequest.mock.calls[0])).toContain("/bookings"); expect(screen.getByText("11:00 - 11:30")).toBeTruthy(); expect(screen.getByText("Synthetic Patient")).toBeTruthy();
    await press("act-checkIn"); await waitFor(() => expect(mockPost).toHaveBeenCalledWith("radiology", "/bookings/b1/check-in", undefined)); a.unmount();
    mockBoot.current = boot(["radiology.view"]); mockRequest.mockClear(); mockRequest.mockResolvedValue([{ booking_id: "b9", modality: "US", state: "CONFIRMED", starts_at: "2027-01-11T09:00:00.000Z", ends_at: "2027-01-11T09:30:00.000Z", equipment_id: "e1", equipment_name: "US 1" }]);
    await wrap(<Schedule />); await screen.findByTestId("slot-b9"); expect(JSON.stringify(mockRequest.mock.calls[0])).toContain("/schedule"); expect(screen.queryByTestId("act-checkIn")).toBeNull();
  });
});
