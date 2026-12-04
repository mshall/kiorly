import type { ReactElement } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ToastProvider } from "@/components/ui";
import { ApiError } from "@/api/errors";

const mockRequest = jest.fn();
jest.mock("@/api/client", () => {
  const request = (...a: unknown[]) => mockRequest(...a);
  return { request, upload: jest.fn(), api: { get: (p: string, path: string, o?: { query?: unknown }) => request(p, "GET", path, o), post: (p: string, path: string, b?: unknown, o?: object) => request(p, "POST", path, { ...o, body: b }), put: (p: string, path: string, b?: unknown, o?: object) => request(p, "PUT", path, { ...o, body: b }), patch: jest.fn(), del: jest.fn() }, configureClient: jest.fn() };
});
jest.mock("@/lib/storage", () => ({ prefs: { get: jest.fn(async () => null), set: jest.fn(async () => {}) }, secureStore: { get: jest.fn(), set: jest.fn(), remove: jest.fn() } }));
const mockSessions: { current: Record<string, unknown> } = { current: {} };
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => ({ sessions: mockSessions.current, products: ["clinic", "dental", "pharmacy"], isEntitled: () => true }) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
jest.mock("expo-camera", () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: true }, jest.fn(async () => ({ granted: true }))] }));
jest.mock("@/modules/clinic/location", () => ({ getPosition: jest.fn(async () => ({ lat: 30.05, lng: 31.24 })) }));
let mockParams: Record<string, string> = {};
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: mockReplace }), useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));

import FieldToday from "../../app/(tabs)/(more)/clinic/field/index";
import FieldVisitScreen from "../../app/(tabs)/(more)/clinic/field/[id]";
import StockLevels from "../../app/(tabs)/(more)/pharmacy/stock";
import PoApprovals from "../../app/(tabs)/(more)/pharmacy/approvals";
import DentalRegister from "../../app/(tabs)/(more)/dental/register";
import DentalForms from "../../app/(tabs)/(more)/dental/forms";
import BillingPanel from "@/modules/dental/BillingPanel";
import { PerioPanel } from "@/modules/dental/PerioPanel";
import { getQueue, __resetForTests } from "@/offline/queue";
import { markOnline } from "@/offline/network";

/** Lets every pending request promise settle and React Query commit the result. */
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};
const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
let handlers: Record<string, unknown> = {};
let calls: { method: string; path: string; body?: unknown; key?: string }[] = [];
const clinicBoot = (extra: Record<string, unknown> = {}) => ({ user: { id: "u", name: "Nurse", email: "n@x.test", role: "NURSE", roles: ["NURSE"] }, org: { id: "o", name: "Care", plan: "PRO", edition: "NURSE" }, modules: [{ key: "clinic.homevisits", enabled: true, screens: [] }], ...extra });
const VISIT = { id: "hv1", appointmentId: "ap1", state: "ARRIVED", plannedStartsAt: "2026-12-04T09:00:00Z", plannedEndsAt: "2026-12-04T10:00:00Z", patient: { id: "pt1", name: "Hoda Samir" }, address: { masked: false, line1: "12 Nile St" } };

beforeEach(() => {
  mockRequest.mockReset(); mockReplace.mockReset(); calls = []; mockParams = {}; __resetForTests(); markOnline(true);
  mockSessions.current = { clinic: { email: "n@x.test", bootstrap: clinicBoot() }, dental: { email: "d@x.test", bootstrap: { permissions: ["dental.view", "dental.front_desk", "dental.chart", "dental.sign", "dental.billing.view", "dental.billing.manage", "dental.consent.manage"] } }, pharmacy: { email: "o@x.test", bootstrap: { user: { branchId: "b1" } } } };
  handlers = {};
  mockRequest.mockImplementation(async (_p: string, method: string, path: string, o?: { body?: unknown; idempotencyKey?: string }) => {
    if (method !== "GET") calls.push({ method, path, body: o?.body, key: o?.idempotencyKey });
    const k = `${method} ${path}`;
    if (k in handlers) { const v = handlers[k]; if (v instanceof Error) throw v; return typeof v === "function" ? (v as () => unknown)() : v; }
    throw new ApiError(404, "NOT_FOUND", "nope");
  });
});
afterEach(async () => { markOnline(true); await setLang("ar"); });

describe("field mode (S13, S14)", () => {
  it("today's route lists visits in order with progress (AR)", async () => {
    handlers["GET /home-visits/route"] = { date: "2026-12-04", items: [{ ...VISIT, id: "hv2", state: "FINISHED", plannedStartsAt: "2026-12-04T07:00:00Z" }, VISIT] };
    await setLang("ar"); await wrap(<FieldToday />);
    expect(await screen.findByTestId("field-visit-hv1")).toBeTruthy(); expect(screen.getByText("1. Hoda Samir")).toBeTruthy(); expect(screen.getByText("1/2")).toBeTruthy();
  });
  it("records vitals with the visit link and the time taken; signs the note", async () => {
    mockParams = { id: "hv1" };
    handlers["GET /home-visits/hv1"] = VISIT; handlers["GET /nurse/visits/ap1/record"] = { id: "r1", status: "DRAFT", rev: 4, updatedAt: "t4", assessment: null };
    handlers["POST /nurse/patients/pt1/vitals"] = { id: "v1" }; handlers["PUT /nurse/visits/ap1/record"] = { id: "r1", rev: 5 }; handlers["POST /nurse/visits/ap1/record/sign"] = { id: "r1", status: "SIGNED" };
    await setLang("en"); await wrap(<FieldVisitScreen />);
    await fireEvent.changeText(await screen.findByTestId("vital-systolic"), "130"); await fireEvent.changeText(screen.getByTestId("vital-diastolic"), "85"); await fireEvent.changeText(screen.getByTestId("vital-pulse"), "٧٢");
    await fireEvent.press(screen.getByTestId("vitals-save"));
    await waitFor(() => expect(calls[0]).toMatchObject({ method: "POST", path: "/nurse/patients/pt1/vitals", body: { systolic: 130, diastolic: 85, pulse: 72, appointmentId: "ap1" } }));
    expect(typeof (calls[0].body as { recordedAt: string }).recordedAt).toBe("string"); expect(calls[0].key).toMatch(/^kw-vitals-ap1-/);
    await fireEvent.changeText(screen.getByTestId("record-note"), "Wound clean, dressing changed, no fever.");
    await fireEvent.press(screen.getByTestId("record-sign")); await fireEvent.press(await screen.findByTestId("sign-ok"));
    await waitFor(() => expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["POST /nurse/patients/pt1/vitals", "PUT /nurse/visits/ap1/record", "POST /nurse/visits/ap1/record/sign"]));
    expect(calls[1].body).toMatchObject({ assessment: "Wound clean, dressing changed, no fever.", expectedRev: 4 });
  });
  it("refuses an implausible value before sending anything", async () => {
    mockParams = { id: "hv1" }; handlers["GET /home-visits/hv1"] = VISIT;
    await setLang("en"); await wrap(<FieldVisitScreen />);
    await fireEvent.changeText(await screen.findByTestId("vital-spo2"), "140"); await fireEvent.press(screen.getByTestId("vitals-save"));
    expect(await screen.findByTestId("vitals-bad")).toBeTruthy(); expect(calls).toEqual([]);
  });
  it("offline with clinic.field_offline on: note and sign-off are queued in order, the sign-off chained after the note", async () => {
    mockParams = { id: "hv1" }; mockSessions.current = { ...mockSessions.current, clinic: { email: "n@x.test", bootstrap: clinicBoot({ flags: { "clinic.field_offline": true } }) } };
    handlers["GET /home-visits/hv1"] = VISIT; handlers["GET /nurse/visits/ap1/record"] = { id: "r1", status: "DRAFT", rev: 4, updatedAt: "t4" };
    await setLang("en"); await wrap(<FieldVisitScreen />);
    await fireEvent.changeText(await screen.findByTestId("record-note"), "Patient stable, pressure ulcer improving.");
    handlers["PUT /nurse/visits/ap1/record"] = new ApiError(0, "NETWORK", "offline"); handlers["POST /nurse/visits/ap1/record/sign"] = new ApiError(0, "NETWORK", "offline");
    await fireEvent.press(screen.getByTestId("record-sign")); await fireEvent.press(await screen.findByTestId("sign-ok"));
    await waitFor(() => expect(getQueue()).toHaveLength(2));
    const [note, sign] = getQueue();
    expect(note).toMatchObject({ method: "PUT", path: "/nurse/visits/ap1/record", clinical: true, precondition: { path: "/nurse/visits/ap1/record", field: "rev", base: "4" } });
    expect(sign).toMatchObject({ method: "POST", path: "/nurse/visits/ap1/record/sign", clinical: true, after: note.id });
    expect(calls.filter((c) => c.path.endsWith("/sign"))).toEqual([]); // the sign-off was never sent ahead of the note
  });
  it("a server answer that does not apply to the organisation hides the part (photos FIELD_SCOPE_REQUIRED, plans PHYSIO_PACK_REQUIRED)", async () => {
    mockParams = { id: "hv1" }; mockSessions.current = { ...mockSessions.current, clinic: { email: "n@x.test", bootstrap: clinicBoot({ org: { id: "o", name: "Care", plan: "PRO", edition: "NURSE", packs: ["pack_physio"] }, flags: { "clinic.field_offline": false } }) } };
    handlers["GET /home-visits/hv1"] = VISIT;
    handlers["GET /nurse/visits/ap1/photos"] = new ApiError(403, "FIELD_SCOPE_REQUIRED", "x"); handlers["GET /clinical/physio/patients/pt1/plans"] = new ApiError(403, "PHYSIO_PACK_REQUIRED", "x");
    await setLang("en"); await wrap(<FieldVisitScreen />);
    expect(await screen.findByTestId("field-vitals")).toBeTruthy();
    // wait until both refusals have been answered and committed, then check: hidden while loading and after the refusal (never flashes)
    await waitFor(() => expect(mockRequest.mock.calls.filter((c) => c[2] === "/nurse/visits/ap1/photos" || c[2] === "/clinical/physio/patients/pt1/plans")).toHaveLength(2));
    await settle();
    expect(screen.queryByTestId("field-photos")).toBeNull(); expect(screen.queryByTestId("field-hep")).toBeNull(); expect(screen.queryByTestId("field-physio-note")).toBeNull();
    expect(screen.getByTestId("field-vitals")).toBeTruthy();
  });
  it("photos and the exercise programme show when the server has them", async () => {
    mockParams = { id: "hv1" }; mockSessions.current = { ...mockSessions.current, clinic: { email: "n@x.test", bootstrap: clinicBoot({ org: { id: "o", name: "Care", plan: "PRO", edition: "NURSE", packs: ["pack_physio"] }, flags: {} }) } };
    handlers["GET /home-visits/hv1"] = VISIT; handlers["GET /nurse/visits/ap1/photos"] = { items: [{ id: "ph1", kind: "WOUND", contentType: "image/jpeg", sizeBytes: 1000, createdAt: "2026-12-04T09:10:00Z" }] };
    handlers["GET /clinical/physio/patients/pt1/plans"] = [{ id: "pp1", status: "ACTIVE", hasHomeProgramme: true }]; handlers["POST /clinical/physio/plans/pp1/home-programme/share"] = { ok: true };
    await setLang("en"); await wrap(<FieldVisitScreen />);
    expect(await screen.findByTestId("field-photos")).toBeTruthy();
    await fireEvent.press(await screen.findByTestId("hep-share-pp1"));
    await waitFor(() => expect(calls).toEqual([{ method: "POST", path: "/clinical/physio/plans/pp1/home-programme/share", body: {}, key: undefined }]));
  });
  it("physio session note: online, exact body; beyond the insurer's sessions asks before continuing", async () => {
    mockParams = { id: "hv1" }; mockSessions.current = { ...mockSessions.current, clinic: { email: "p@x.test", bootstrap: clinicBoot({ org: { id: "o", name: "Move", plan: "PRO", edition: "CLINIC", packs: ["pack_physio"] }, flags: {}, modules: [{ key: "clinic.field", enabled: true, screens: [] }] }) } };
    handlers["GET /home-visits/hv1"] = VISIT; handlers["GET /clinical/physio/patients/pt1/plans"] = [{ id: "pp1", status: "ACTIVE", hasHomeProgramme: false }];
    let n = 0; handlers["POST /clinical/physio/plans/pp1/progress-notes"] = () => { n++; if (n === 1) throw new ApiError(409, "AUTHORISED_SESSIONS_EXCEEDED", "beyond"); return { sessionsRemaining: 3 }; };
    await setLang("en"); await wrap(<FieldVisitScreen />);
    expect(screen.queryByTestId("field-record")).toBeNull(); // nursing record is for nurses
    await fireEvent.changeText(await screen.findByTestId("physio-subjective"), "Knee less stiff"); await fireEvent.changeText(screen.getByTestId("physio-intervention"), "Mobilisation and quad sets");
    await fireEvent.press(screen.getByTestId("physio-save"));
    await fireEvent.press(await screen.findByTestId("physio-ack"));
    expect(await screen.findByText("Saved. 3 planned sessions left.")).toBeTruthy();
    expect(calls.map((c) => c.body)).toEqual([
      { appointmentId: "ap1", subjective: "Knee less stiff", intervention: "Mobilisation and quad sets", response: "", nextPlan: "" },
      { appointmentId: "ap1", subjective: "Knee less stiff", intervention: "Mobilisation and quad sets", response: "", nextPlan: "", acknowledgeOverCap: true }]);
  });
  it("offline without the flag: nothing is queued", async () => {
    mockParams = { id: "hv1" }; handlers["GET /home-visits/hv1"] = VISIT; handlers["POST /nurse/patients/pt1/vitals"] = new ApiError(0, "NETWORK", "offline");
    await setLang("en"); await wrap(<FieldVisitScreen />);
    await fireEvent.changeText(await screen.findByTestId("vital-pulse"), "80"); await fireEvent.press(screen.getByTestId("vitals-save"));
    await waitFor(() => expect(calls).toHaveLength(1)); expect(getQueue()).toHaveLength(0);
  });
});

describe("pharmacy owner (P09)", () => {
  it("stock list with low and out badges (AR)", async () => {
    handlers["GET /inventory/stock"] = { total: 2, items: [{ drugId: "d1", brandName: "Panadol", brandNameAr: "بانادول", onHand: 4, reserved: 0, sellable: 4, blocked: 0, nextExpiry: null, minQty: 10, maxQty: 50, low: true }, { drugId: "d2", brandName: "Augmentin", onHand: 0, reserved: 0, sellable: 0, blocked: 0, nextExpiry: null, minQty: null, maxQty: null, low: false }] };
    await setLang("ar"); await wrap(<StockLevels />);
    expect(await screen.findByText("بانادول")).toBeTruthy(); expect(screen.getByText("منخفض")).toBeTruthy(); expect(screen.getByText("نفد")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("stock-low"));
    await waitFor(() => expect(mockRequest.mock.calls.some((c) => c[2] === "/inventory/stock" && (c[3] as { query?: { lowOnly?: string } })?.query?.lowOnly === "true")).toBe(true));
  });
  it("approves a draft order; a refusal is worded", async () => {
    handlers["GET /purchase-orders"] = [{ id: "po1", poNumber: "PO-0001", status: "DRAFT", lines: [{ id: "l", drugId: "d", qtyOrdered: 5, qtyReceived: 0 }], supplier: { name: "Ibn Sina" }, totalCost: "7000.00" }, { id: "po2", poNumber: "PO-0002", status: "SENT", lines: [] }];
    handlers["GET /purchasing/purchase-orders/po1/approvals"] = { policyEnabled: true, total: "7000.00", required: 2, approved: 0, remaining: 2, satisfied: false, approvals: [] };
    handlers["POST /purchasing/purchase-orders/po1/approve"] = new ApiError(409, "REQUESTER_CANNOT_APPROVE", "x");
    await setLang("en"); await wrap(<PoApprovals />);
    expect(await screen.findByText("Needs 2 more approvals")).toBeTruthy(); expect(screen.queryByTestId("draft-po2")).toBeNull();
    await fireEvent.press(screen.getByTestId("approve-po1"));
    expect(await screen.findByText("The person who created an order cannot approve it.")).toBeTruthy();
    expect(calls).toEqual([{ method: "POST", path: "/purchasing/purchase-orders/po1/approve", body: {}, key: undefined }]);
  });
});

describe("dental front desk (D07)", () => {
  it("registers a patient with the exact body and opens the chart", async () => {
    handlers["POST /patients"] = (): unknown => ({ patientRef: (calls.at(-1)!.body as { patientRef: string }).patientRef });
    await setLang("en"); await wrap(<DentalRegister />);
    await fireEvent.press(await screen.findByTestId("register-save")); expect(calls).toEqual([]); // empty form refused in the app
    await fireEvent.changeText(screen.getByTestId("reg-name"), "Mona Adel"); await fireEvent.changeText(screen.getByTestId("reg-dob"), "1990-05-01"); await fireEvent.changeText(screen.getByTestId("reg-allergies"), "penicillin");
    await fireEvent.press(screen.getByTestId("reg-anticoag")); await fireEvent.press(screen.getByTestId("register-save"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ method: "POST", path: "/patients", body: { dob: "1990-05-01", profile: { fullName: "Mona Adel", locale: "en", allergies: ["penicillin"], anticoagulant: true, messagingOptIn: true } } });
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
  });
  it("approves a draft consent form with the legal reference (AR)", async () => {
    handlers["GET /consent-templates"] = { templates: [{ id: "tpl-proc", rev: 2, template: { kind: "PROCEDURE", titleEn: "Procedure", titleAr: "موافقة إجراء", status: "DRAFT", version: 1 } }, { id: "tpl-gen", rev: 1, template: { kind: "GENERAL_TREATMENT", titleEn: "General", titleAr: "علاج عام", status: "APPROVED", version: 1 } }] };
    handlers["POST /consent-templates/tpl-proc/approve"] = { id: "tpl-proc" };
    await setLang("ar"); await wrap(<DentalForms />);
    await fireEvent.press(await screen.findByTestId("form-tpl-proc")); await fireEvent.changeText(await screen.findByTestId("legal-ref"), "LR-2026-14"); await fireEvent.press(screen.getByTestId("approve-sheet-ok"));
    await waitFor(() => expect(calls.map((c) => [c.path, c.body])).toEqual([["/consent-templates/tpl-proc/approve", { legalReviewRef: "LR-2026-14", expectedRev: 2 }]]));
  });
  it("drafts an invoice from unbilled plan items and issues a draft", async () => {
    handlers["GET /invoices"] = { invoices: [{ id: "i2", number: "INV-2", state: "DRAFT", rev: 3, totalMinor: 20000, paidMinor: 0, balanceMinor: 20000, invoice: { currency: "EGP" } }] };
    handlers["GET /patients/p-1/plans"] = { plans: [{ id: "pl1", rev: 1, plan: { id: "pl1", version: 1, clinical: { state: "ACCEPTED" }, patientRef: "p-1", items: [{ id: "it1", procedureCode: "D2391", phase: 1, tooth: 36, status: "PLANNED", sessionsPlanned: 1, sessionsDone: 0, dependsOn: [], payment: { state: "UNBILLED" }, insurance: { state: "NONE" } }, { id: "it2", procedureCode: "D1110", phase: 1, status: "DONE", sessionsPlanned: 1, sessionsDone: 1, dependsOn: [], payment: { state: "INVOICED" }, insurance: { state: "NONE" } }] } }] };
    handlers["POST /invoices"] = { id: "inv-x" }; handlers["POST /invoices/i2/issue"] = { id: "i2" };
    await setLang("en"); await wrap(<BillingPanel patientRef="p-1" />);
    await fireEvent.press(await screen.findByTestId("invoice-new")); await fireEvent.press(await screen.findByTestId("bill-it1")); expect(screen.queryByTestId("bill-it2")).toBeNull();
    await fireEvent.press(screen.getByTestId("invoice-draft"));
    await waitFor(() => expect(calls[0]).toMatchObject({ path: "/invoices", body: { patientRef: "p-1", planId: "pl1", itemIds: ["it1"] } }));
    await fireEvent.press(screen.getByTestId("issue-i2")); await fireEvent.press(await screen.findByTestId("issue-sheet-ok"));
    await waitFor(() => expect(calls[1]).toMatchObject({ path: "/invoices/i2/issue", body: { expectedRev: 3 } }));
  });
});

describe("perio grid (D06)", () => {
  const summary = { patient: { patientRef: "p-1", age: 40, alerts: [], rev: 1 }, latestExam: null, latestPerio: { id: "pr2", version: 2, status: "DRAFT" }, plans: [], upcoming: [], recalls: [], counts: { notes: 0, consents: 0, attachments: 0 }, balanceDueMinor: 0 };
  it("records six sites with bleeding and plaque, then compares with the last signed exam", async () => {
    handlers["GET /perio/pr2"] = { id: "pr2", chartId: "c1", version: 2, status: "DRAFT", findings: {}, rev: 7 };
    handlers["GET /perio/pr2/summary"] = { sitesMeasured: 0, bopPercent: 0, plaquePercent: null, meanPdMm: 0, sitesAtOrAboveDeep: 0 };
    handlers["GET /patients/p-1/perio"] = { charts: [{ id: "pr1", version: 1, status: "SIGNED" }, { id: "pr2", version: 2, status: "DRAFT" }] };
    handlers["GET /perio/pr2/compare/pr1"] = { worsened: [{ site: "16MB", pdFrom: 3, pdTo: 6, calFrom: 3, calTo: 6 }], improved: [], changedTeeth: 1 };
    handlers["PUT /perio/pr2/teeth/16"] = { id: "pr2" };
    handlers["GET /patients/p-1/perio-trend"] = { charts: [{ id: "pr1", version: 1, status: "SIGNED" }, { id: "pr2", version: 2, status: "DRAFT" }], sites: { "16MB": [3, 6] }, worsenedBy2mm: ["16MB"] };
    await setLang("en"); await wrap(<PerioPanel ref="p-1" summary={summary as never} reload={jest.fn()} minor={false} />);
    expect(await screen.findByTestId("perio-compare")).toBeTruthy(); expect(screen.getByText("1 site worse")).toBeTruthy();
    expect(await screen.findByTestId("trend-16MB")).toBeTruthy(); expect(screen.getByText("3 → 6 mm")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("perio-tooth-16"));
    for (let i = 0; i < 5; i++) await fireEvent.press(await screen.findByTestId("pd-MB-inc"));
    await fireEvent.press(screen.getByTestId("bop-MB")); await fireEvent.press(screen.getByTestId("plaque-DB")); await fireEvent.press(screen.getByTestId("furc-2"));
    await fireEvent.press(screen.getByTestId("perio-save"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ method: "PUT", path: "/perio/pr2/teeth/16", body: { expectedRev: 7, measures: { furcation: 2, sites: { MB: { pdMm: 5, recessionMm: 0, bop: true, plaque: false }, DB: { pdMm: 0, recessionMm: 0, bop: false, plaque: true } } } } });
  });
  it("an older Dental server without the perio list says so instead of failing", async () => {
    handlers["GET /perio/pr2"] = { id: "pr2", chartId: "c1", version: 2, status: "DRAFT", findings: {}, rev: 1 };
    handlers["GET /perio/pr2/summary"] = { sitesMeasured: 0, bopPercent: 0, plaquePercent: null, meanPdMm: 0, sitesAtOrAboveDeep: 0 };
    await setLang("ar"); await wrap(<PerioPanel ref="p-1" summary={summary as never} reload={jest.fn()} minor={false} />);
    expect(await screen.findByTestId("perio-compare-unavailable")).toBeTruthy();
  });
});
