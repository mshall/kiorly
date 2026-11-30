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

import Radiology from "../../app/(tabs)/(more)/clinic/radiology-referrals";
import Registrations from "../../app/(tabs)/(more)/clinic/registrations";
import Prescriptions from "../../app/(tabs)/(more)/clinic/prescriptions";
import { getQueue, __resetForTests } from "@/offline/queue";
import { markOnline } from "@/offline/network";

const bootstrap = (role: string): Bootstrap => ({ apiVersion: 1, product: "clinic", serverTime: "", user: { id: "u", name: "Dr", email: "e", role, roles: [role], branchId: "clinic-1" }, org: { id: "o", name: "o", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, device: null, modules: [] });
const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};

const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const apiErr = (status: number, errorCode: string, extra: Record<string, unknown> = {}) => new ApiError(status, `HTTP_${status}`, "m", { errorCode, ...extra });
const R = (id: string, over: Record<string, unknown> = {}) => ({ id, status: "ISSUED", version: 1, modality: "US", priority: "ROUTINE", clinicalInfo: "RUQ pain", exams: [{ nameEn: `Abdomen ${id}`, nameAr: `بطن ${id}` }], snapshot: { version: 1, status: "ISSUED", validUntil: "2027-01-01T00:00:00Z", expired: false }, createdAt: "2026-11-29T10:00:00Z", ...over });
const REFS = [R("iss"), R("exp", { snapshot: { version: 1, status: "ISSUED", validUntil: "2026-01-01T00:00:00Z", expired: true } }), R("canc", { status: "CANCELLED" }), R("dr", { status: "DRAFT", version: 0, snapshot: null })];

let handlers: Record<string, unknown> = {};
let calls: { method: string; path: string; body?: unknown }[] = [];
beforeEach(() => {
  mockRequest.mockReset(); calls = []; mockParams = { patientId: "p1" }; mockBoot.current = bootstrap("PHYSICIAN"); __resetForTests(); markOnline(true);
  handlers = { "GET /patients/p1": { id: "p1", mrn: "M1", firstNameEn: "Dalia", lastNameEn: "Ibrahim", firstNameAr: "داليا", lastNameAr: "إبراهيم" }, "GET /clinical/radiology-referrals": REFS, "GET /clinics": [{ id: "clinic-1" }],
    "GET /registration/submissions": { pendingCount: 1, items: [{ id: "s1", clinicId: "clinic-1", clinicNameEn: "Maadi", status: "PENDING_REVIEW", fields: { nameEn: "Mona Hassan", nameAr: "منى حسن", phone: "01000000000", dob: "1990-01-31", sex: "female" }, createdAt: "2026-11-30T08:00:00Z" }] },
    "POST /registration/submissions/s1/match": { outcome: "STRONG", sufficient: true, candidates: [{ patientId: "p9", mrn: "M9", fullNameEn: "Mona Hassan", fullNameAr: "منى حسن", birthYear: 1990, outcome: "STRONG", phoneMasked: "0100***0000", reasons: [] }] },
    "GET /mobile/prescriptions": { items: [{ encounterId: "e1", status: "SIGNED", updatedAt: "2026-11-29T10:00:00Z", signedAt: "2026-11-29T10:00:00Z", patient: { id: "p1", mrn: "M1", name: "Dalia Ibrahim" }, diagnoses: [], medications: [{ id: "m1", drugName: "Cetirizine" }] }] },
    "GET /encounters/e1/prescription/state": { awaitingResign: false, sentToPharmacy: true, versions: [{ version: 1, status: "ISSUED", issuedAt: "2026-11-29T10:00:00Z", supersededAt: null, cancelledAt: null, cancelReason: null }] } };
  mockRequest.mockImplementation(async (_p: string, method: string, path: string, o?: { body?: unknown }) => {
    if (method !== "GET") calls.push({ method, path, body: o?.body });
    const k = `${method} ${path}`;
    if (k in handlers) { const v = handlers[k]; if (v instanceof Error) throw v; return v; }
    if (/^GET \/clinical\/radiology-referrals\/[a-z]+$/.test(k)) return { ...(REFS.find((x) => k.endsWith(`/${x.id}`)) ?? {}), snapshots: [{ version: 1, status: "ISSUED", validUntil: "2027-01-01T00:00:00Z", expired: false, integrityOk: true }] };
    if (method === "POST") return { id: "new1" };
    throw new ApiError(404, "NOT_FOUND", "nope");
  });
});
afterEach(async () => { markOnline(true); await setLang("ar"); });

describe("radiology referrals screen", () => {
  it("lists referrals with draft, issued, expired and cancelled states (EN)", async () => {
    await setLang("en"); await wrap(<Radiology />);
    await screen.findByTestId("radref-iss");
    for (const l of ["Issued", "Expired", "Cancelled", "Draft"]) expect(screen.getAllByText(l).length).toBeGreaterThan(0);
    expect(screen.getByText("Referrals for Dalia Ibrahim")).toBeTruthy();
  });
  it("renders Arabic labels", async () => {
    await wrap(<Radiology />);
    expect((await screen.findAllByText(/بطن iss/)).length).toBeGreaterThan(0); expect(screen.getAllByText("ملغاة").length).toBeGreaterThan(0);
  });
  it("creates a draft then issues it (two real calls, DTO body)", async () => {
    await setLang("en"); await wrap(<Radiology />);
    await fireEvent.press(await screen.findByTestId("rad-new"));
    await fireEvent.press(await screen.findByTestId("rad-mod-CT"));
    await fireEvent.changeText(screen.getByTestId("rad-exam"), "CT chest"); await fireEvent.press(screen.getByTestId("rad-add-exam"));
    await fireEvent.press(screen.getByTestId("rad-submit"));
    await waitFor(() => expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["POST /clinical/radiology-referrals", "POST /clinical/radiology-referrals/new1/issue"]));
    expect(calls[0]!.body).toMatchObject({ clinicId: "clinic-1", patientId: "p1", modality: "CT", priority: "ROUTINE", exams: [{ nameEn: "CT chest" }] });
  });
  it("explains a missing consent and keeps the draft", async () => {
    handlers["POST /clinical/radiology-referrals/new1/issue"] = apiErr(409, "RADIOLOGY_REFERRAL_NO_CONSENT");
    await setLang("en"); await wrap(<Radiology />);
    await fireEvent.press(await screen.findByTestId("rad-new"));
    await fireEvent.changeText(await screen.findByTestId("rad-exam"), "Chest PA"); await fireEvent.press(screen.getByTestId("rad-add-exam"));
    await fireEvent.press(screen.getByTestId("rad-submit"));
    expect(await screen.findByTestId("rad-fail-consent")).toBeTruthy(); expect(screen.getByText("Draft saved. It has not been issued.")).toBeTruthy();
  });
  it("offline: nothing is sent and the user is told", async () => {
    await setLang("en"); await wrap(<Radiology />);
    await screen.findByTestId("radref-iss"); await act(async () => { markOnline(false); });
    expect(await screen.findByTestId("rad-offline")).toBeTruthy();
    expect(calls).toEqual([]);
  });
  it("cancelling needs a reason and sends the closed code", async () => {
    await setLang("en"); await wrap(<Radiology />);
    await fireEvent.press(await screen.findByTestId("radref-iss")); await fireEvent.press(await screen.findByTestId("rad-cancel"));
    expect(screen.getByTestId("rad-cancel-confirm").props.accessibilityState?.disabled ?? screen.getByTestId("rad-cancel-confirm").props.disabled).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("rad-cancel-text"), "wrong patient");
    await fireEvent.press(screen.getByTestId("rad-cancel-confirm"));
    await waitFor(() => expect(calls).toEqual([{ method: "POST", path: "/clinical/radiology-referrals/iss/cancel", body: { reasonCode: "CLINICAL_CHANGE", reason: "wrong patient" } }]));
  });
});

describe("registration inbox screen", () => {
  it("lists the request, checks for matches (masked) and links to the chosen patient without merging", async () => {
    await setLang("en"); mockParams = {}; await wrap(<Registrations />);
    await fireEvent.press(await screen.findByTestId("reg-s1")); await fireEvent.press(await screen.findByTestId("reg-check"));
    expect(await screen.findByTestId("reg-cand-p9")).toBeTruthy(); expect(screen.getByText(/0100\*\*\*0000/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("reg-link-p9"));
    await waitFor(() => expect(calls).toEqual([{ method: "POST", path: "/registration/submissions/s1/match", body: {} }, { method: "POST", path: "/registration/submissions/s1/accept", body: { mode: "link", patientId: "p9" } }]));
  });
  it("create prefills the four names and sends only reviewed fields", async () => {
    await setLang("en"); mockParams = {}; await wrap(<Registrations />);
    await fireEvent.press(await screen.findByTestId("reg-s1")); await fireEvent.press(await screen.findByTestId("reg-create"));
    expect((await screen.findByTestId("reg-first-en")).props.value).toBe("Mona");
    await fireEvent.press(screen.getByTestId("reg-create-confirm"));
    await waitFor(() => expect(calls[0]).toMatchObject({ path: "/registration/submissions/s1/accept", body: { mode: "create", patient: { acquisitionChannel: "OTHER", firstNameEn: "Mona", lastNameAr: "حسن", gender: "F", phone: "01000000000", dob: "1990-01-31" } } }));
  });
  it("a request someone else reviewed shows a clear refresh message", async () => {
    handlers["POST /registration/submissions/s1/reject"] = apiErr(409, "SUBMISSION_NOT_PENDING");
    await setLang("en"); mockParams = {}; await wrap(<Registrations />);
    await fireEvent.press(await screen.findByTestId("reg-s1")); await fireEvent.press(await screen.findByTestId("reg-reject")); await fireEvent.press(await screen.findByTestId("reg-reject-confirm"));
    expect(await screen.findByTestId("reg-fail-reviewed")).toBeTruthy();
  });
});

describe("eRx lifecycle on signed prescriptions", () => {
  it("shows the version history and cancels with a closed reason code", async () => {
    mockBoot.current = { ...bootstrap("PHYSICIAN"), modules: [{ key: "clinic.prescriptions", enabled: true, screens: ["sign"] }] } as unknown as Bootstrap;
    await setLang("en"); mockParams = {}; await wrap(<Prescriptions />);
    await fireEvent.press(await screen.findByText("Signed")); await fireEvent.press(await screen.findByTestId("rx-e1"));
    expect(await screen.findByTestId("erx-headline")).toBeTruthy(); expect(screen.getByText("Active")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("erx-cancel"));
    await fireEvent.changeText(await screen.findByTestId("erx-cancel-text"), "wrong drug");
    await fireEvent.press(screen.getByTestId("erx-cancel-confirm"));
    await waitFor(() => expect(calls).toEqual([{ method: "POST", path: "/encounters/e1/prescription/cancel", body: { reasonCode: "CLINICAL_CHANGE", reason: "wrong drug" } }]));
  });
  it("a cancelled prescription offers no cancel action", async () => {
    handlers["GET /encounters/e1/prescription/state"] = { awaitingResign: false, sentToPharmacy: false, versions: [{ version: 1, status: "CANCELLED", issuedAt: "2026-11-29T10:00:00Z", supersededAt: null, cancelledAt: "2026-11-30T10:00:00Z", cancelReason: "x" }] };
    await setLang("en"); mockParams = {}; await wrap(<Prescriptions />);
    await fireEvent.press(await screen.findByText("Signed")); await fireEvent.press(await screen.findByTestId("rx-e1"));
    expect(await screen.findByText("Cancelled")).toBeTruthy(); expect(screen.queryByTestId("erx-cancel")).toBeNull();
  });
});
