import type { ReactElement } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n, { resources } from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ToastProvider } from "@/components/ui";
import { ApiError } from "@/api/errors";
import type { Bootstrap } from "@/api/types";
import { tilesFor } from "@/modules/registry";
import { apptActions, buildFinding, byChair, canCompleteSession, itemProgress, noteBody, noteReady, packUsableNow, packVerdict, planPhases, surfacesOf, woNext, type PackRow } from "@/modules/dental/work";

const mockRequest = jest.fn();
jest.mock("@/api/client", () => {
  const request = (...a: unknown[]) => mockRequest(...a);
  return { request, api: { get: (p: string, path: string, o?: unknown) => request(p, "GET", path, o), post: (p: string, path: string, body?: unknown, o?: object) => request(p, "POST", path, { ...o, body }), put: (p: string, path: string, body?: unknown, o?: object) => request(p, "PUT", path, { ...o, body }), patch: jest.fn(), del: jest.fn() }, configureClient: jest.fn() };
});
const PERMS = ["dental.view", "dental.chart", "dental.sign", "dental.plan", "dental.treat", "dental.front_desk", "dental.sterilization.manage", "dental.assist", "dental.lab.manage", "dental.admin"];
const mockBoot: { current: Bootstrap } = { current: undefined as unknown as Bootstrap };
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => ({ sessions: { dental: { email: "dr", bootstrap: mockBoot.current } }, products: ["dental"], isEntitled: () => true }) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
let mockParams: Record<string, string> = {}; const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));

import Schedule from "../../app/(tabs)/(more)/dental/schedule";
import Patients from "../../app/(tabs)/(more)/dental/patients";
import Patient from "../../app/(tabs)/(more)/dental/patient";
import Recalls from "../../app/(tabs)/(more)/dental/recalls";
import Sterilization from "../../app/(tabs)/(more)/dental/sterilization";
import WorkOrders from "../../app/(tabs)/(more)/dental/workorders";

const boot = (perms = PERMS): Bootstrap => ({ apiVersion: 1, product: "dental", serverTime: "", user: { id: "dr-1", name: "dr-1", email: "", role: "DENTIST", roles: ["DENTIST"] }, org: { id: "o", name: "Clinic", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, modules: [], flags: { "dental.enabled": true, "dental.staff_app": true }, device: null, permissions: perms } as unknown as Bootstrap);
const wrap = (ui: ReactElement) => { const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider></QueryClientProvider></SafeAreaProvider>); };
const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const calls = (method: string, part: string) => mockRequest.mock.calls.filter((c) => c[1] === method && String(c[2]).includes(part));
/** Routes a mocked request by method and path fragment; unmatched requests fail loudly. */
const route = (table: Record<string, unknown | ((o: any) => unknown)>) => mockRequest.mockImplementation(async (_p: string, method: string, path: string, o: any) => {
  const k = `${method} ${String(path).split("?")[0]}`; const hit = Object.keys(table).find((x) => k === x || (x.endsWith("*") && k.startsWith(x.slice(0, -1))));
  if (!hit) throw new Error(`unmocked ${k}`); const v = table[hit]; if (v instanceof Error) throw v; return typeof v === "function" ? (v as (o: any) => unknown)(o) : v; });
beforeEach(async () => { await i18n.changeLanguage("en"); mockBoot.current = boot(); mockRequest.mockReset(); mockParams = {}; mockPush.mockReset(); });
afterEach(async () => { await setLang("en"); });

describe("pure helpers", () => {
  it("surfaces follow the server rule (O back teeth, I front teeth, P above, L below)", () => {
    expect(surfacesOf(16)).toEqual(["M", "D", "B", "P", "O"]); expect(surfacesOf(41)).toEqual(["M", "D", "B", "L", "I"]); expect(surfacesOf(54)).toEqual(["M", "D", "B", "P", "O"]); expect(surfacesOf(83)).toEqual(["M", "D", "B", "L", "I"]);
  });
  it("a surface finding needs a valid surface; whole-tooth findings need none; material only where it applies", () => {
    expect(buildFinding("CARIES", [], null, 16)).toEqual({ ok: false, reason: "needSurface" }); expect(buildFinding("CARIES", ["I"], null, 16)).toEqual({ ok: false, reason: "badSurface" });
    expect(buildFinding("CARIES", ["O", "M"], null, 16)).toEqual({ ok: true, finding: { condition: "CARIES", surfaces: ["M", "O"] } });
    expect(buildFinding("RESTORATION", ["O"], "COMPOSITE", 26)).toEqual({ ok: true, finding: { condition: "RESTORATION", surfaces: ["O"], material: "COMPOSITE" } });
    expect(buildFinding("MISSING", ["O"], "GOLD", 36)).toEqual({ ok: true, finding: { condition: "MISSING" } });
    expect(buildFinding("CROWN", [], "ZIRCONIA", 46)).toEqual({ ok: true, finding: { condition: "CROWN", material: "ZIRCONIA" } });
  });
  it("appointment actions follow the state; completing needs a dentist permission", () => {
    expect(apptActions("BOOKED", []).map((a) => a.event)).toEqual(["confirm", "check_in"]); expect(apptActions("IN_CHAIR", ["dental.view"])).toEqual([]); expect(apptActions("IN_CHAIR", ["dental.treat"]).map((a) => a.event)).toEqual(["complete"]); expect(apptActions("COMPLETED", ["dental.plan"])).toEqual([]);
  });
  it("plans: phases ordered, progress ignores cancelled items, a session can start only on an accepted plan", () => {
    const items = [{ id: "a", phase: 2, status: "PLANNED" }, { id: "b", phase: 1, status: "DONE" }, { id: "c", phase: 1, status: "CANCELLED" }] as never[];
    expect(planPhases(items).map((p) => p.phase)).toEqual([1, 2]); expect(itemProgress(items)).toEqual({ done: 1, total: 2 });
    expect(canCompleteSession("ACCEPTED", { status: "PLANNED" })).toBe(true); expect(canCompleteSession("PRESENTED", { status: "PLANNED" })).toBe(false); expect(canCompleteSession("IN_PROGRESS", { status: "DONE" })).toBe(false);
  });
  it("notes: empty is refused and a SOAP note needs findings or an assessment", () => {
    expect(noteReady("PROGRESS", noteBody({ subjective: " ", objective: "", assessment: "", plan: "", text: "" }))).toBe(false); expect(noteReady("SOAP", noteBody({ subjective: "pain", objective: "", assessment: "", plan: "", text: "" }))).toBe(false); expect(noteReady("SOAP", noteBody({ subjective: "", objective: "caries", assessment: "", plan: "", text: "" }))).toBe(true);
  });
  it("a pack is usable only when released, not recalled, not used and not expired", () => {
    const now = "2027-02-10T00:00:00.000Z"; const p = (o: Partial<PackRow>): PackRow => ({ id: "p", label: "x", cycleId: "c", expiresAt: "2027-03-01T00:00:00.000Z", used: false, recalled: false, decision: "RELEASED", ...o });
    expect(packUsableNow(p({}), now)).toBe(true); expect(packVerdict(p({ recalled: true }), now)).toBe("RECALLED"); expect(packVerdict(p({ used: true }), now)).toBe("USED"); expect(packVerdict(p({ expiresAt: "2027-01-01T00:00:00.000Z" }), now)).toBe("EXPIRED"); expect(packVerdict(p({ decision: "QUARANTINED" }), now)).toBe("NOT_RELEASED"); expect(packUsableNow(p({ decision: "FAILED" }), now)).toBe(false);
  });
  it("work order moves follow the lifecycle; unknown states offer nothing", () => { expect(woNext("DRAFT")).toEqual(["send"]); expect(woNext("TRY_IN")).toEqual(["adjust", "complete", "request_remake"]); expect(woNext("COMPLETED")).toEqual([]); expect(woNext("MYSTERY")).toEqual([]); });
  it("chairs group their appointments in time order", () => { const g = byChair([{ appointment: { chairId: "b", start: "2" } }, { appointment: { chairId: "a", start: "3" } }, { appointment: { chairId: "a", start: "1" } }] as never[], [{ id: "a", label: "A", status: "ACTIVE" }, { id: "b", label: "B", status: "ACTIVE" }]); expect(g[0]!.appts.map((x) => x.appointment.start)).toEqual(["1", "3"]); expect(g[1]!.appts.length).toBe(1); });
});

describe("tiles and strings", () => {
  it("the five dental tiles appear only for modules the server enabled", () => {
    const m = ["dental.schedule", "dental.patients", "dental.recalls", "dental.sterilization", "dental.workorders"];
    const keys = tilesFor("dental", m.map((key) => ({ key, enabled: true })), boot()).map((x) => x.key); expect(keys.filter((k) => m.includes(k))).toEqual(m); expect(keys.filter((k) => !m.includes(k)).every((k) => k === "dental.register" || k === "dental.forms")).toBe(true); // D07 desk tiles derive from permissions, next to dental.patients expect(tilesFor("dental", m.map((key) => ({ key, enabled: false })), boot())).toEqual([]);
    expect(tilesFor("clinic", m.map((key) => ({ key, enabled: true })), boot()).some((x) => x.key.startsWith("dental."))).toBe(false);
  });
  it("every English key exists in Arabic and the other way round, and digits stay Western", () => {
    const flat = (o: any, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
    const en = flat((resources.en.translation as any).dental.w).sort(), ar = flat((resources.ar.translation as any).dental.w).sort(); expect(ar).toEqual(en);
    const tiles = (l: "en" | "ar") => flat((resources[l].translation as any).tiles.dental).sort(); expect(tiles("ar")).toEqual(tiles("en"));
    expect(JSON.stringify((resources.ar.translation as any).dental.w)).not.toMatch(/[٠-٩]/);
  });
});

const APPT = (o: any = {}) => ({ id: "a1", rev: 1, patientName: "Test Patient", appointment: { id: "a1", patientRef: "p1", chairId: "c1", dentistId: "dr-1", start: "2027-02-10T09:00:00.000Z", end: "2027-02-10T09:30:00.000Z", reason: "Check-up", state: { state: "BOOKED" }, ...o } });
describe("schedule screen", () => {
  it("lists visits by chair and applies the next step with an idempotency key, then reloads", async () => {
    let state = "BOOKED"; route({ "GET /chairs": { chairs: [{ id: "c1", label: "Chair 1", status: "ACTIVE" }, { id: "c2", label: "Chair 2", status: "ACTIVE" }] }, "GET /appointments": () => ({ appointments: [APPT({ state: { state } })] }), "POST /appointments/a1/events/check_in": () => { state = "CHECKED_IN"; return {}; } });
    await wrap(<Schedule />); expect(await screen.findByTestId("appt-a1")).toBeTruthy(); expect(screen.getByText("Chair 2")).toBeTruthy(); expect(screen.getByText("Booked")).toBeTruthy();
    await act(async () => { await fireEvent.press(screen.getByTestId("check_in-a1")); });
    await waitFor(() => expect(calls("POST", "/events/check_in").length).toBe(1)); const c = calls("POST", "/events/check_in")[0]!; expect(c[3].body).toEqual({ expectedRev: 1 }); expect(c[3].idempotencyKey).toMatch(/^m-/);
    await waitFor(() => expect(screen.getByText("Waiting")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("open-a1")); expect(mockPush).toHaveBeenCalledWith({ pathname: "/dental/patient", params: { ref: "p1" } });
  });
  it("an empty day says so", async () => {
    route({ "GET /chairs": { chairs: [{ id: "c1", label: "Chair 1", status: "ACTIVE" }] }, "GET /appointments": { appointments: [] } }); await wrap(<Schedule />); expect(await screen.findByTestId("no-visits")).toBeTruthy();
  });
  it("a server refusal shows its reason and changes nothing on screen", async () => {
    route({ "GET /chairs": { chairs: [{ id: "c1", label: "Chair 1", status: "ACTIVE" }] }, "GET /appointments": { appointments: [APPT({ state: { state: "IN_CHAIR" } })] }, "POST /appointments/a1/events/complete": new ApiError(409, "INVALID_TRANSITION", "not allowed from IN_CHAIR") });
    await wrap(<Schedule />); await screen.findByText("In chair"); await act(async () => { await fireEvent.press(screen.getByTestId("complete-a1")); }); await waitFor(() => expect(calls("POST", "complete").length).toBe(1)); expect(await screen.findByText(/not allowed from IN_CHAIR/)).toBeTruthy(); expect(screen.getByText("In chair")).toBeTruthy();
  });
  it("Arabic state names", async () => {
    route({ "GET /chairs": { chairs: [{ id: "c1", label: "Chair 1", status: "ACTIVE" }] }, "GET /appointments": { appointments: [APPT({ state: { state: "IN_CHAIR" } })] } }); await setLang("ar"); await wrap(<Schedule />); expect(await screen.findByText("على الكرسي")).toBeTruthy();
  });
  it("a hygienist cannot complete a visit: the button is not offered", async () => {
    mockBoot.current = boot(["dental.view", "dental.chart"]); route({ "GET /chairs": { chairs: [{ id: "c1", label: "Chair 1", status: "ACTIVE" }] }, "GET /appointments": { appointments: [APPT({ state: { state: "IN_CHAIR" } })] } }); await wrap(<Schedule />); expect(await screen.findByTestId("appt-a1")).toBeTruthy(); expect(screen.queryByTestId("complete-a1")).toBeNull();
  });
});

describe("patients", () => {
  it("searches the dental API and opens the chart", async () => {
    route({ "GET /patients": { patients: [{ patientRef: "p1", dob: "1990-01-01", age: 36, fullName: "Test Patient", alerts: 1 }] } }); await wrap(<Patients />); expect(await screen.findByTestId("patient-p1")).toBeTruthy(); expect(screen.getByText("Allergies: 1")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("patient-search"), "Test"); await waitFor(() => expect(mockRequest.mock.calls.some((c) => c[3]?.query?.q === "Test")).toBe(true));
    await fireEvent.press(screen.getByTestId("patient-p1")); expect(mockPush).toHaveBeenCalledWith({ pathname: "/dental/patient", params: { ref: "p1" } });
  });
  it("an empty result explains where new patients are registered", async () => { route({ "GET /patients": { patients: [] } }); await wrap(<Patients />); expect(await screen.findByText("No patients found")).toBeTruthy(); });
});

const SUMMARY = (o: any = {}) => ({ patient: { patientRef: "p1", age: 36, rev: 1, profile: { fullName: "Test Patient" }, alerts: [{ kind: "ALLERGY", text: "penicillin" }] }, latestExam: null, latestPerio: null, plans: [], upcoming: [], recalls: [], counts: { notes: 0, consents: 0, attachments: 0 }, balanceDueMinor: 0, ...o });
const EXAM = (o: any = {}) => ({ id: "e1", version: 1, status: "DRAFT", dentition: "PERMANENT", findings: { "16": [{ condition: "CARIES", surfaces: ["O"] }] }, rev: 3, ...o });
describe("patient screen: odontogram", () => {
  beforeEach(() => { mockParams = { ref: "p1" }; });
  it("shows the allergy alert first and the chart; tapping a tooth opens its findings; adding a surface finding sends the right payload", async () => {
    let exam = EXAM(); route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/exams": () => ({ exams: [exam] }), "PUT /exams/e1/teeth/26": (o: any) => { exam = { ...exam, rev: 4, findings: { ...exam.findings, "26": o.body.findings } }; return exam; } });
    await wrap(<Patient />); expect(await screen.findByTestId("alerts")).toBeTruthy(); expect(screen.getByText("penicillin")).toBeTruthy(); expect(await screen.findByTestId("tooth-16")).toBeTruthy(); expect(screen.getByTestId("tooth-16").props.accessibilityLabel).toContain("Caries");
    await fireEvent.press(screen.getByTestId("tooth-26")); expect(await screen.findByTestId("tooth-sheet")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("add-finding")); expect(await screen.findByTestId("chart-error")).toBeTruthy(); expect(calls("PUT", "/teeth/").length).toBe(0); // no surface chosen: refused before any request
    await fireEvent.press(screen.getByTestId("cond-RESTORATION")); await fireEvent.press(screen.getByTestId("surf-O")); await fireEvent.press(screen.getByTestId("surf-D")); await fireEvent.press(screen.getByTestId("add-finding"));
    await waitFor(() => expect(calls("PUT", "/exams/e1/teeth/26").length).toBe(1)); const c = calls("PUT", "/exams/e1/teeth/26")[0]!; expect(c[3].body).toEqual({ findings: [{ condition: "RESTORATION", surfaces: ["D", "O"], material: "COMPOSITE" }], expectedRev: 3 }); expect(c[3].idempotencyKey).toMatch(/^m-/);
  });
  it("Arabic tooth names and Western digits; Universal numbering changes the labels", async () => {
    route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/exams": { exams: [EXAM()] } }); await setLang("ar"); await wrap(<Patient />); await screen.findByTestId("tooth-16"); expect(screen.getByTestId("tooth-16").props.accessibilityLabel).toMatch(/16/); expect(screen.getByTestId("tooth-16").props.accessibilityLabel).toContain("تسوس");
    await setLang("en"); await fireEvent.press(screen.getByText("Universal")); expect(await screen.findByText("3")).toBeTruthy();
  });
  it("signing needs a confirmation; a signed chart is read only", async () => {
    let exam = EXAM(); route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/exams": () => ({ exams: [exam] }), "POST /exams/e1/sign": () => { exam = EXAM({ status: "SIGNED" }); return exam; } });
    await wrap(<Patient />); await fireEvent.press(await screen.findByTestId("chart-sign")); expect(calls("POST", "/sign").length).toBe(0); await fireEvent.press(await screen.findByTestId("sign-sheet-ok")); await waitFor(() => expect(calls("POST", "/exams/e1/sign").length).toBe(1));
    await waitFor(() => expect(screen.queryByTestId("chart-sign")).toBeNull()); expect(await screen.findByText(/Signed\. Start a new examination/)).toBeTruthy(); await fireEvent.press(screen.getByTestId("tooth-16")); expect(screen.queryByTestId("add-finding")).toBeNull();
  });
  it("no examination yet: a dentist can start one", async () => {
    route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/exams": { exams: [] }, "POST /exams": {} }); await wrap(<Patient />); await fireEvent.press(await screen.findByTestId("chart-start")); await waitFor(() => expect(calls("POST", "/exams").length).toBe(1)); expect(calls("POST", "/exams")[0]![3].body.dentition).toBe("PERMANENT");
  });
  it("no examination yet and no chart permission: nothing is offered", async () => {
    mockBoot.current = boot(["dental.view"]); route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/exams": { exams: [] } }); await wrap(<Patient />); await screen.findByText("No examination yet"); expect(screen.queryByTestId("chart-start")).toBeNull();
  });
  it("a version conflict tells the user to refresh instead of overwriting", async () => {
    route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/exams": { exams: [EXAM()] }, "PUT /exams/e1/teeth/26": new ApiError(409, "VERSION_CONFLICT", "expected revision 3") }); await wrap(<Patient />); await fireEvent.press(await screen.findByTestId("tooth-26")); await fireEvent.press(await screen.findByTestId("cond-MISSING")); await fireEvent.press(screen.getByTestId("add-finding")); await waitFor(() => expect(calls("PUT", "/teeth/26").length).toBe(1));
    expect(await screen.findByText(/Someone else changed this chart/)).toBeTruthy();
  });
});

const PLAN = (state = "ACCEPTED") => ({ id: "pl1", rev: 2, plan: { id: "pl1", version: 1, patientRef: "p1", clinical: { state }, items: [{ id: "i1", procedureCode: "KD-EXAM", phase: 1, status: "PLANNED", sessionsPlanned: 1, sessionsDone: 0, dependsOn: [], payment: { state: "UNBILLED" }, insurance: { state: "NOT_APPLICABLE" } }, { id: "i2", procedureCode: "KD-EXTRACT", phase: 2, tooth: 38, status: "PLANNED", sessionsPlanned: 1, sessionsDone: 0, dependsOn: ["i1"], payment: { state: "UNBILLED" }, insurance: { state: "DENIED" } }] } });
describe("patient screen: plans and notes", () => {
  beforeEach(() => { mockParams = { ref: "p1" }; });
  it("completing a session asks first, then sends the revision; the screen shows phases and progress", async () => {
    route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/plans": { plans: [PLAN()] }, "POST /plans/pl1/items/i1/session": {} }); await wrap(<Patient />); await fireEvent.press(await screen.findByText("Plans")); expect(await screen.findByTestId("plan-pl1")).toBeTruthy(); expect(screen.getByText("Phase 1")).toBeTruthy(); expect(screen.getByText("Phase 2")).toBeTruthy(); expect(screen.getByText("0 of 2 items done")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("complete-i1")); expect(calls("POST", "/session").length).toBe(0); await fireEvent.press(await screen.findByTestId("complete-sheet-ok")); await waitFor(() => expect(calls("POST", "/plans/pl1/items/i1/session").length).toBe(1)); expect(calls("POST", "/session")[0]![3].body).toEqual({ expectedRev: 2 });
  });
  it("accepting a presented plan needs a consent the legal reviewer approved; with none approved the sheet says so and nothing is sent", async () => {
    route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/plans": { plans: [PLAN("PRESENTED")] }, "GET /consent-templates": { templates: [{ id: "t1", template: { kind: "GENERAL_TREATMENT", titleEn: "General", titleAr: "عام", bodyEn: "text", bodyAr: "نص", status: "DRAFT", version: 1 } }] } });
    await wrap(<Patient />); await fireEvent.press(await screen.findByText("Plans")); await fireEvent.press(await screen.findByTestId("accept-pl1")); expect(await screen.findByTestId("consent-none")).toBeTruthy(); expect(calls("POST", "/consents").length + calls("POST", "/accept").length).toBe(0);
  });
  it("with an approved form, signing records the consent and then the acceptance that cites it", async () => {
    route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/plans": { plans: [PLAN("PRESENTED")] }, "GET /consent-templates": { templates: [{ id: "t1", template: { kind: "GENERAL_TREATMENT", titleEn: "General", titleAr: "عام", bodyEn: "text", bodyAr: "نص", status: "APPROVED", version: 1 } }] }, "POST /consents": {}, "POST /plans/pl1/accept": {} });
    await wrap(<Patient />); await fireEvent.press(await screen.findByText("Plans")); await fireEvent.press(await screen.findByTestId("accept-pl1")); await fireEvent.changeText(await screen.findByTestId("consent-name"), "Test Signer"); await fireEvent.press(screen.getByTestId("consent-sign"));
    await waitFor(() => expect(calls("POST", "/plans/pl1/accept").length).toBe(1)); const cons = calls("POST", "/consents")[0]![3].body; expect(cons).toMatchObject({ templateId: "t1", by: "PATIENT", signerName: "Test Signer", planId: "pl1", method: "TYPED" }); expect(calls("POST", "/plans/pl1/accept")[0]![3].body.consentRef).toBe(cons.consentId);
  });
  it("a new note is validated before sending; a draft is signed after confirmation", async () => {
    route({ "GET /patients/p1/summary": SUMMARY(), "GET /patients/p1/notes": { notes: [{ id: "n1", rev: 1, sealValid: null, note: { kind: "SOAP", status: "DRAFT", author: "dr-1", createdAt: "2027-02-10T09:00:00.000Z", body: { objective: "caries 16" }, teeth: [] } }] }, "POST /notes": {}, "POST /notes/n1/sign": {} });
    await wrap(<Patient />); await fireEvent.press(await screen.findByText("Notes")); expect(await screen.findByTestId("note-n1")).toBeTruthy(); await fireEvent.press(screen.getByTestId("note-new")); await fireEvent.press(await screen.findByTestId("note-save")); expect(await screen.findByTestId("note-error")).toBeTruthy(); expect(calls("POST", "/notes").length).toBe(0);
    await fireEvent.changeText(screen.getByTestId("note-assessment"), "reversible pulpitis"); await fireEvent.press(screen.getByTestId("note-save")); await waitFor(() => expect(calls("POST", "/notes").length).toBe(1)); expect(calls("POST", "/notes")[0]![3].body).toMatchObject({ patientRef: "p1", kind: "SOAP", body: { assessment: "reversible pulpitis" } });
    await fireEvent.press(screen.getByTestId("note-sign-n1")); await fireEvent.press(await screen.findByTestId("note-sign-sheet-ok")); await waitFor(() => expect(calls("POST", "/notes/n1/sign").length).toBe(1));
  });
});

describe("sterilization screen", () => {
  const CYC = [{ id: "c1", sterilizerId: "S1", cycleNumber: 5, program: "P134", status: "RELEASED", reasons: [], biologicalIndicator: "PASS", at: "2027-02-10T08:00:00.000Z" }, { id: "c2", sterilizerId: "S1", cycleNumber: 6, program: "P134", status: "QUARANTINED", reasons: ["BIOLOGICAL_INDICATOR_PENDING"], biologicalIndicator: "PENDING", at: "2027-02-10T09:00:00.000Z" }];
  const PK = [{ id: "k1", label: "S1 #5", cycleId: "c1", expiresAt: "2999-01-01T00:00:00.000Z", used: false, recalled: false, decision: "RELEASED" }, { id: "k2", label: "recalled", cycleId: "c1", expiresAt: "2999-01-01T00:00:00.000Z", used: false, recalled: true, decision: "RELEASED" }, { id: "k3", label: "held", cycleId: "c2", expiresAt: "2999-01-01T00:00:00.000Z", used: false, recalled: false, decision: "QUARANTINED" }];
  it("offers Use only for a ready pack; recalled and held packs show why and have no override; using needs patient and visit", async () => {
    route({ "GET /sterilizer-cycles": { cycles: CYC }, "GET /packs": { packs: PK }, "GET /config/effective": { config: {} }, "POST /packs/k1/use": {} });
    await wrap(<Sterilization />); expect(await screen.findByTestId("no-policy")).toBeTruthy(); expect(await screen.findByTestId("use-k1")).toBeTruthy(); expect(screen.queryByTestId("use-k2")).toBeNull(); expect(screen.queryByTestId("use-k3")).toBeNull(); expect(screen.getByText("Recalled: do not use")).toBeTruthy(); expect(screen.getByText("Cycle not released: do not use")).toBeTruthy(); expect(screen.getByText(/Waiting for the biological indicator/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("use-k1")); await fireEvent.press(await screen.findByTestId("use-confirm")); expect(calls("POST", "/use").length).toBe(0); await fireEvent.changeText(screen.getByTestId("use-patient"), "p1"); await fireEvent.changeText(screen.getByTestId("use-visit"), "v1"); await fireEvent.press(screen.getByTestId("use-confirm"));
    await waitFor(() => expect(calls("POST", "/packs/k1/use").length).toBe(1)); expect(calls("POST", "/packs/k1/use")[0]![3].body).toEqual({ patientRef: "p1", visitRef: "v1" });
  });
  it("records a cycle and a pending indicator result; a failed indicator is a recall decision of the server, not of this screen", async () => {
    route({ "GET /sterilizer-cycles": { cycles: CYC }, "GET /packs": { packs: [] }, "GET /config/effective": { config: { sterilization: { programs: { P134: {} } } } }, "POST /sterilizer-cycles": {}, "POST /sterilizer-cycles/c2/bi-result": {} });
    await wrap(<Sterilization />); await screen.findByTestId("cycle-c2"); await fireEvent.press(screen.getByTestId("bi-fail-c2")); await waitFor(() => expect(calls("POST", "/sterilizer-cycles/c2/bi-result").length).toBe(1)); expect(calls("POST", "/bi-result")[0]![3].body).toEqual({ result: "FAIL" });
    await fireEvent.press(screen.getByTestId("cycle-record")); for (const [k, v] of [["sterilizerId", "S2"], ["cycleNumber", "9"], ["program", "P134"], ["temperatureC", "135"], ["holdMinutes", "5"]]) await fireEvent.changeText(await screen.findByTestId(`cycle-${k}`), v); await fireEvent.press(screen.getByTestId("cycle-save"));
    await waitFor(() => expect(calls("POST", "/sterilizer-cycles").filter((c) => !String(c[2]).includes("bi-result")).length).toBe(1)); expect(calls("POST", "/sterilizer-cycles").find((c) => !String(c[2]).includes("bi-result"))![3].body).toMatchObject({ sterilizerId: "S2", cycleNumber: 9, measured: { temperatureC: 135, holdMinutes: 5 }, chemicalIndicator: "PASS", biologicalIndicator: "PENDING" });
  });
});

describe("work orders and recalls", () => {
  const WO = [{ id: "wo1", state: "DRAFT", overdue: false, remakes: 0, vendorKind: "EXTERNAL", dueAt: "2027-02-25T09:00:00.000Z", items: 1 }];
  it("sending a physical impression is blocked until disinfection is recorded, then the send is retried", async () => {
    let sent = 0; route({ "GET /mobile/work-orders": WO, "POST /work-orders/wo1/events/send": () => { sent++; if (sent === 1) throw new ApiError(409, "DISINFECTION_REQUIRED", "record impression disinfection before sending"); return {}; }, "POST /work-orders/wo1/disinfect": {} });
    await wrap(<WorkOrders />); await fireEvent.press(await screen.findByTestId("wo-send-wo1")); expect(await screen.findByTestId("disinfect-sheet")).toBeTruthy(); expect(await screen.findByTestId("disinfect-needed")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("disinfect-agent"), "sodium hypochlorite"); await fireEvent.press(screen.getByTestId("disinfect-save")); await waitFor(() => expect(calls("POST", "/work-orders/wo1/disinfect").length).toBe(1)); await waitFor(() => expect(sent).toBe(2));
  });
  it("a remake needs a reason", async () => {
    route({ "GET /mobile/work-orders": [{ ...WO[0]!, state: "RECEIVED" }], "POST /work-orders/wo1/events/request_remake": {} }); await wrap(<WorkOrders />); await fireEvent.press(await screen.findByTestId("wo-request_remake-wo1")); await fireEvent.press(await screen.findByTestId("remake-save")); expect(calls("POST", "request_remake").length).toBe(0);
    await fireEvent.changeText(screen.getByTestId("remake-reason"), "margin open"); await fireEvent.press(screen.getByTestId("remake-save")); await waitFor(() => expect(calls("POST", "request_remake").length).toBe(1)); expect(calls("POST", "request_remake")[0]![3].body).toEqual({ note: "margin open" });
  });
  it("recalls: overdue first with a remind button that reports when the patient has not agreed to messages", async () => {
    route({ "GET /recalls": { recalls: [{ id: "r1", rev: 1, patientRef: "p1", patientName: "Test Patient", overdue: true, optedIn: false, recall: { kind: "HYGIENE", dueOn: "2027-02-01", state: { state: "DUE" } } }] }, "POST /recalls/r1/remind": { queued: false, reason: "NO_OPT_IN" } });
    await wrap(<Recalls />); expect(await screen.findByTestId("recall-r1")).toBeTruthy(); expect(screen.getByText("Overdue")).toBeTruthy(); await fireEvent.press(screen.getByTestId("remind-r1")); await waitFor(() => expect(calls("POST", "/recalls/r1/remind").length).toBe(1)); expect(await screen.findByText(/No consent to message/)).toBeTruthy();
  });
  it("offline: writes are refused with an explanation and nothing is sent or queued", async () => {
    const { markOnline } = jest.requireActual("@/offline/network") as { markOnline: (v: boolean) => void }; route({ "GET /mobile/work-orders": WO }); await wrap(<WorkOrders />); await screen.findByTestId("wo-send-wo1"); await act(async () => { markOnline(false); }); await fireEvent.press(screen.getByTestId("wo-send-wo1")); await waitFor(() => expect(screen.getAllByText(/offline/i).length).toBeGreaterThan(0)); expect(calls("POST", "/events/send").length).toBe(0); await act(async () => { markOnline(true); });
  });
});
