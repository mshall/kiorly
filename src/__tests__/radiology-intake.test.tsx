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

import Intake from "../../app/(tabs)/(more)/radiology/intake";
import { acceptBody, canAccept, intakeTone, withdrawn, RADIOLOGY_TILES, stateKnown } from "@/modules/radiology/logic";

const boot = (permissions: string[]): Bootstrap => ({ apiVersion: 1, product: "radiology", serverTime: "", user: { id: "u", name: "u", email: "", role: "RADIOLOGIST", roles: ["RADIOLOGIST"] }, org: { id: "o", name: "Centre", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, modules: [], upgrade: null, permissions, flags: {}, entitlements: [], device: null } as unknown as Bootstrap);
let qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
const tree = (ui: ReactElement) => {
  return (<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};
const wrap = (ui: ReactElement) => { qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }); return render(tree(ui)); };
const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const press = async (id: string) => { fireEvent.press(screen.getByTestId(id)); await new Promise((r) => setTimeout(r, 30)); }; // fireEvent is act-wrapped by the library; the wait lets the async action finish
beforeEach(async () => { await setLang("en"); mockBoot.current = boot(["radiology.view"]); mockRequest.mockReset(); mockPost.mockReset().mockResolvedValue({}); mockPut.mockReset().mockResolvedValue({}); mockOnline.current = true; mockParams = {}; mockPush.mockReset(); });
afterEach(async () => { await setLang("en"); });

const fill = async (v: Record<string, string>) => { for (const [id, text] of Object.entries(v)) await act(async () => { fireEvent.changeText(screen.getByTestId(id), text); }); };
const ROWS = [
  { source: "kiorex", referral_id: "cr-1", version: 1, status: "RECEIVED", modality: "CT", priority: "URGENT", valid_until: "2027-02-10T08:00:00.000Z", local_referral_id: null },
  { source: "kiorex", referral_id: "cr-2", version: 1, status: "CANCELLED", modality: "MR", priority: "ROUTINE", valid_until: null, local_referral_id: "kx-kiorex-cr-2-v1" },
  { source: "kiorex", referral_id: "cr-3", version: 2, status: "CONSENT_REVOKED", modality: "US", priority: null, valid_until: null, local_referral_id: null },
];

describe("referral inbox logic", () => {
  it("only a waiting, not yet accepted referral can be accepted; withdrawn states explain themselves", () => {
    expect(canAccept(ROWS[0] as never)).toBe(true); expect(canAccept(ROWS[1] as never)).toBe(false); expect(canAccept({ ...ROWS[0], local_referral_id: "x" } as never)).toBe(false);
    expect(withdrawn(ROWS[1] as never)).toBe(true); expect(withdrawn(ROWS[2] as never)).toBe(true); expect(withdrawn(ROWS[0] as never)).toBe(false);
    expect([intakeTone("RECEIVED"), intakeTone("SUPERSEDED"), intakeTone("CANCELLED"), intakeTone("CONSENT_REVOKED"), intakeTone("X")]).toEqual(["success", "warning", "danger", "danger", "muted"]);
    expect(RADIOLOGY_TILES.some((t) => t.key === "radiology.intake" && t.route === "/radiology/intake")).toBe(true);
  });
  it("builds the accept body and refuses incomplete or malformed fields", () => {
    expect(acceptBody(ROWS[0] as never, { patientKey: " pk1 ", consentToken: " ct ", procedureCode: "CT-HEAD", bodyRegion: "head" })).toEqual({ source: "kiorex", referralId: "cr-1", patientKey: "pk1", consentToken: "ct", procedureCode: "CT-HEAD", bodyRegion: "HEAD" });
    expect(acceptBody(ROWS[0] as never, { patientKey: "pk1", consentToken: "", procedureCode: "CT-HEAD", bodyRegion: "HEAD" })).toBeNull();
    expect(acceptBody(ROWS[0] as never, { patientKey: "pk1", consentToken: "ct", procedureCode: "CT HEAD!", bodyRegion: "HEAD" })).toBeNull();
  });
});

describe("pre-exam technician actions", () => {
  it("offers ID checked until the identity is confirmed, and placing on the booked machine once screened; screening itself stays a clinician decision", () => {
    expect(techActions({ id: "e1", state: "AWAITING_SCREENING", identity_confirmed: false }).map((a) => [a.key, a.path, a.body])).toEqual([["idChecked", "/exams/e1/identity", { proof: { method: "ID_SIGHTED" } }]]);
    expect(techActions({ id: "e1", state: "AWAITING_SCREENING", identity_confirmed: true })).toEqual([]);
    expect(techActions({ id: "e1", state: "SCREENED", booked_equipment_id: "ct 1" }).map((a) => [a.key, a.body])).toEqual([["placeOnMachine", { equipmentId: "ct 1" }]]);
    expect(techActions({ id: "e1", state: "SCREENED", booked_equipment_id: null })).toEqual([]);
    expect(stateKnown("IDENTITY_HOLD") && stateKnown("SCREENING_HOLD")).toBe(true);
    for (const l of ["en", "ar"]) for (const k of ["idChecked", "placeOnMachine"]) expect(typeof (resources as any)[l].translation.radiology.actions[k]).toBe("string");
  });
});

describe("referral inbox screen", () => {
  beforeEach(() => { mockBoot.current = boot(["radiology.view", "radiology.register"]); mockRequest.mockResolvedValue(ROWS); });
  it("lists announcements with their status; withdrawn ones say why; accepting posts the body and refreshes", async () => {
    await wrap(<Intake />);
    expect(await screen.findByTestId("intake-cr-1")).toBeTruthy();
    expect(screen.getByTestId("why-cr-2")).toBeTruthy(); expect(screen.getByTestId("why-cr-3")).toBeTruthy(); expect(screen.getByTestId("accepted-cr-2")).toBeTruthy();
    expect(screen.queryByTestId("open-cr-2")).toBeNull(); expect(screen.queryByTestId("open-cr-3")).toBeNull();
    expect(screen.getByText("Consent withdrawn")).toBeTruthy();
    await press("open-cr-1");
    expect(screen.getByTestId("accept-cr-1").props.accessibilityState?.disabled ?? true).toBeTruthy();
    await fill({ "f-patient": "pk1", "f-token": "ct-1", "f-proc": "CT-HEAD", "f-region": "head" });
    expect(screen.getByTestId("f-token").props.secureTextEntry).toBe(true);
    await press("accept-cr-1");
    expect(mockPost).toHaveBeenCalledWith("radiology", "/referral-intake/accept", { source: "kiorex", referralId: "cr-1", patientKey: "pk1", consentToken: "ct-1", procedureCode: "CT-HEAD", bodyRegion: "HEAD" });
  });
  it("words the server's refusal (wrong consent code) and never sends offline", async () => {
    mockPost.mockRejectedValueOnce(new ApiError(422, "REFERRAL_NOT_VALID", "x"));
    await wrap(<Intake />); await screen.findByTestId("intake-cr-1"); await press("open-cr-1");
    await fill({ "f-patient": "pk1", "f-token": "bad", "f-proc": "CT-HEAD", "f-region": "HEAD" });
    await press("accept-cr-1");
    expect(screen.getByTestId("act-error")).toBeTruthy(); expect(screen.getByText(/could not be verified/)).toBeTruthy();
    mockOnline.current = false; mockPost.mockClear(); await fill({ "f-token": "bad2" }); await press("accept-cr-1"); expect(mockPost).not.toHaveBeenCalled(); // re-rendered offline: nothing is sent
  });
  it("Arabic: the inbox reads right to left with Arabic statuses and reasons", async () => {
    await setLang("ar"); await wrap(<Intake />); await screen.findByTestId("intake-cr-1");
    expect(screen.getByText("سُحبت الموافقة")).toBeTruthy(); expect(screen.getByText(/ألغت العيادة المُصدِرة/)).toBeTruthy();
    expect(i18n.dir("ar")).toBe("rtl");
  });
});
