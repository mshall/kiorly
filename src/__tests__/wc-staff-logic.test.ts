import { ApiError } from "@/api/errors";
import * as q from "@/offline/queue";
import { tilesFor } from "@/modules/registry";
import { activePlans, physioNoteBody, physioNoteReady, FIELD_KEY, hiddenBy, recordPrecondition, canQueue, emergencyNumber, featureShown, fieldAvailable, fieldErrorKey, fieldKind, fieldOfflineOn, isClinicalWrite, nextStep, parseVitals, routeStats, sortRoute, vitalsBody } from "@/modules/field/logic";
import { approvalView, approveErrorKey, stockQuery, stockTone } from "@/modules/pharmacy/owner";
import { billableItems, canApproveForms, canBill, canRegister, deskErrorKey, draftInvoiceBody, legalRefOk, registrationBody, sortForms, validateRegistration, type RegistrationForm } from "@/modules/dental/frontdesk";
import { trendRows, changeBars, clampPd, clampRec, hasFurcation, previousChart, siteTone, validateTooth } from "@/modules/dental/perio";
import { dentalDeskTiles } from "@/modules/dental/product";
import { exchangeBody, needsExchange, orgChoiceOf, OrgChoiceRequired, signInToProduct } from "@/auth/productExchange";
import type { PlanView } from "@/modules/dental/work";

jest.mock("@/lib/storage", () => ({ prefs: { get: jest.fn(async () => null), set: jest.fn(async () => {}) }, secureStore: { get: jest.fn(), set: jest.fn(), remove: jest.fn() } }));
const mockRequest = jest.fn();
jest.mock("@/api/client", () => ({ request: (...a: unknown[]) => mockRequest(...a), api: {}, configureClient: jest.fn() }));

describe("Passport sign-in to Radiology and Dental (product exchange)", () => {
  test("only the vertical-framework products exchange", () => {
    expect(needsExchange("dental")).toBe(true); expect(needsExchange("radiology")).toBe(true);
    expect(needsExchange("clinic")).toBe(false); expect(needsExchange("pharmacy")).toBe(false); expect(needsExchange("lab")).toBe(false);
  });
  test("body carries the ID token with its nonce, or the chosen org with the ticket, never both", () => {
    expect(exchangeBody({ idToken: "idt", nonce: "n0nce-123" })).toEqual({ client: "mobile", idToken: "idt", nonce: "n0nce-123" });
    expect(exchangeBody({ orgId: "o2", ticket: "tk" })).toEqual({ client: "mobile", orgId: "o2", ticket: "tk" });
  });
  test("ORG_CHOICE_REQUIRED is read from the product's error body", () => {
    const e = new ApiError(409, "ORG_CHOICE_REQUIRED", "Choose", { orgs: [{ id: "o1", name: "Smile" }, { id: "o2" }, null], ticket: "tk" });
    const c = orgChoiceOf(e)!; expect(c).toBeInstanceOf(OrgChoiceRequired); expect(c.orgs).toEqual([{ id: "o1", name: "Smile" }, { id: "o2", name: "o2" }]); expect(c.ticket).toBe("tk");
    expect(orgChoiceOf(new ApiError(403, "NOT_STAFF", "x"))).toBeNull();
    expect(orgChoiceOf(new ApiError(409, "ORG_CHOICE_REQUIRED", "x", { orgs: [] }))).toBeNull();
  });
  test("signInToProduct asks for a practice and retries with the ticket; cancel stops", async () => {
    mockRequest.mockReset();
    mockRequest.mockImplementationOnce(async () => { throw new ApiError(409, "ORG_CHOICE_REQUIRED", "c", { orgs: [{ id: "o1", name: "A" }, { id: "o2", name: "B" }], ticket: "tk" }); })
      .mockImplementationOnce(async () => ({ token: "dental-session", orgId: "o2", orgName: "B", role: "dentist" }));
    const choose = jest.fn(async () => "o2");
    const s = await signInToProduct("dental", "idt", "nonce-1234", choose);
    expect(s.token).toBe("dental-session"); expect(choose).toHaveBeenCalledWith([{ id: "o1", name: "A" }, { id: "o2", name: "B" }]);
    expect(mockRequest.mock.calls.map((c) => [c[0], c[1], c[2], (c[3] as { body: unknown; auth: unknown }).body, (c[3] as { auth: unknown }).auth])).toEqual([
      ["dental", "POST", "/auth/passport", { client: "mobile", idToken: "idt", nonce: "nonce-1234" }, null],
      ["dental", "POST", "/auth/passport", { client: "mobile", orgId: "o2", ticket: "tk" }, null],
    ]);
    mockRequest.mockImplementationOnce(async () => { throw new ApiError(409, "ORG_CHOICE_REQUIRED", "c", { orgs: [{ id: "o1", name: "A" }], ticket: "tk" }); });
    await expect(signInToProduct("radiology", "idt", "nonce-1234", async () => null)).rejects.toMatchObject({ code: "ORG_CHOICE_CANCELLED" });
  });
});

describe("field module (S13)", () => {
  const nurse = { org: { edition: "NURSE" } }; const physio = { org: { edition: "CLINIC", packs: ["pack_physio"] } }; const general = { org: { edition: "CLINIC", packs: [] } };
  test("shown for Nurse edition and pack_physio next to home visits; never for a general clinic", () => {
    const hv = new Set(["clinic.homevisits"]);
    expect(fieldAvailable(nurse, hv)).toBe(true); expect(fieldAvailable(physio, hv)).toBe(true); expect(fieldAvailable(general, hv)).toBe(false);
    expect(fieldAvailable(nurse, new Set())).toBe(false);
    expect(fieldAvailable(general, new Set([FIELD_KEY]))).toBe(true); // the server decides when it sends the key
  });
  test("a Clinic server that sends the flags map decides the module alone (role and profession are its call)", () => {
    const hv = new Set(["clinic.homevisits"]);
    expect(fieldAvailable({ ...nurse, flags: {} }, hv)).toBe(false); expect(fieldAvailable({ ...nurse, flags: {} }, new Set([FIELD_KEY]))).toBe(true);
  });
  test("parts hide on 404 and on organisation-scope refusals only", () => {
    expect(hiddenBy({ status: 403, code: "FIELD_SCOPE_REQUIRED" })).toBe(true); expect(hiddenBy({ status: 403, code: "PHYSIO_PACK_REQUIRED" })).toBe(true); expect(hiddenBy({ status: 404 })).toBe(true);
    expect(hiddenBy({ status: 403, code: "FORBIDDEN" })).toBe(false); expect(hiddenBy({ status: 400, code: "CONSENT_REQUIRED" })).toBe(false); expect(hiddenBy(null)).toBe(false);
    expect(fieldErrorKey({ status: 409, code: "VISIT_RECORD_LOCKED" })).toBe("wcStaff.field.err.VISIT_RECORD_LOCKED"); expect(fieldErrorKey({ status: 400, code: "RECORDED_AT_INVALID" })).toBe("wcStaff.field.err.RECORDED_AT_INVALID");
  });
  test("a queued note is guarded by the record revision", () => {
    expect(recordPrecondition("ap1", { rev: 4 })).toEqual({ path: "/nurse/visits/ap1/record", field: "rev", base: "4" });
    expect(recordPrecondition("ap1", { updatedAt: "t" })).toEqual({ path: "/nurse/visits/ap1/record", field: "updatedAt", base: "t" }); expect(recordPrecondition("ap1", null)).toBeUndefined();
  });
  test("tilesFor adds the Field tile only where it applies", () => {
    const mods = [{ key: "clinic.homevisits", enabled: true }];
    expect(tilesFor("clinic", mods, nurse as never).map((t) => t.key)).toEqual(["clinic.homevisits", FIELD_KEY]);
    expect(tilesFor("clinic", mods, general as never).map((t) => t.key)).toEqual(["clinic.homevisits"]);
    expect(tilesFor("clinic", mods).map((t) => t.key)).toEqual(["clinic.homevisits"]);
  });
  test("kind and flags: missing field_offline is off; a feature hides only when explicitly off", () => {
    expect(fieldKind(nurse)).toBe("nurse"); expect(fieldKind(physio)).toBe("physio"); expect(fieldKind({ org: { edition: "NURSE", packs: ["pack_physio"] } })).toBe("both");
    expect(fieldOfflineOn(nurse)).toBe(false); expect(fieldOfflineOn({ flags: { "clinic.field_offline": true } })).toBe(true);
    expect(featureShown({}, "nurse.family_updates")).toBe(true); expect(featureShown({ flags: { "nurse.family_updates": false } }, "nurse.family_updates")).toBe(false);
  });
  test("visit steps follow the server state, then the record", () => {
    const p = { vitals: false, recorded: false, signed: false };
    expect(nextStep("CONFIRMED", p)).toBe("travel"); expect(nextStep("ON_MY_WAY", p)).toBe("arrive"); expect(nextStep("EN_ROUTE", p)).toBe("arrive");
    expect(nextStep("ARRIVED", p)).toBe("vitals"); expect(nextStep("ARRIVED", { ...p, vitals: true })).toBe("record");
    expect(nextStep("ARRIVED", { vitals: true, recorded: true, signed: false })).toBe("sign"); expect(nextStep("ARRIVED", { vitals: true, recorded: true, signed: true })).toBe("depart");
    for (const s of ["FINISHED", "ABORTED_UNSAFE", "CANCELLED", "NO_SHOW"]) expect(nextStep(s, p)).toBe("done");
  });
  test("route: open visits first by time, finished last; counts", () => {
    const rows = [{ id: "a", state: "FINISHED", plannedStartsAt: "2026-12-04T08:00:00Z" }, { id: "b", state: "CONFIRMED", plannedStartsAt: "2026-12-04T11:00:00Z" }, { id: "c", state: "ARRIVED", plannedStartsAt: "2026-12-04T09:00:00Z" }];
    expect(sortRoute(rows).map((r) => r.id)).toEqual(["c", "b", "a"]); expect(routeStats(rows)).toEqual({ total: 3, done: 1, open: 2 });
  });
  test("vitals: Arabic digits and decimal comma accepted; implausible values refused; diastolic below systolic", () => {
    expect(parseVitals({ systolic: "١٢٠", diastolic: "80", temperatureC: "37,2", spo2: "" })).toEqual({ ok: true, body: { systolic: 120, diastolic: 80, temperatureC: 37.2 } });
    expect(parseVitals({ pulse: "72.5", spo2: "130" })).toEqual({ ok: false, bad: ["pulse", "spo2"] });
    expect(parseVitals({ systolic: "80", diastolic: "90" })).toEqual({ ok: false, bad: ["diastolic"] });
    expect(parseVitals({})).toEqual({ ok: false, bad: [] });
    expect(vitalsBody({ pulse: 70 }, "ap1", "2026-12-04T09:00:00.000Z")).toEqual({ pulse: 70, appointmentId: "ap1", recordedAt: "2026-12-04T09:00:00.000Z" });
  });
  test("errors are worded; emergency number per market", () => {
    expect(fieldErrorKey({ status: 0 })).toBe("wcStaff.field.err.OFFLINE"); expect(fieldErrorKey({ status: 409, code: "RECORD_CHANGED" })).toBe("wcStaff.field.err.RECORD_CHANGED");
    expect(fieldErrorKey({ status: 403, code: "FORBIDDEN" })).toBe("common.notAllowed"); expect(fieldErrorKey({ status: 500, code: "X" })).toBe("common.failed");
    expect(emergencyNumber("EG")).toBe("123"); expect(emergencyNumber(undefined)).toBe("123"); expect(emergencyNumber("SA")).toBe("997");
  });
});

describe("physio session note (S13)", () => {
  test("active plan, readiness, body; Clinic errorCode refusals are worded", () => {
    expect(activePlans([{ id: "a", status: "DISCHARGED" }, { id: "b", status: "ACTIVE" }]).map((p) => p.id)).toEqual(["b"]); expect(activePlans({ items: [] })).toEqual([]); expect(activePlans(undefined)).toEqual([]);
    const n = { subjective: " Less pain ", intervention: "Knee mobilisation", response: "", nextPlan: " Add squats " };
    expect(physioNoteReady(n)).toBe(true); expect(physioNoteReady({ ...n, intervention: " " })).toBe(false);
    expect(physioNoteBody(n, "ap1")).toEqual({ appointmentId: "ap1", subjective: "Less pain", intervention: "Knee mobilisation", response: "", nextPlan: "Add squats" });
    expect(physioNoteBody(n, "ap1", true)).toMatchObject({ acknowledgeOverCap: true });
    expect(fieldErrorKey({ status: 409, code: "CONFLICT", details: { errorCode: "PHYSIO_SESSIONS_EXHAUSTED" } })).toBe("wcStaff.field.err.PHYSIO_SESSIONS_EXHAUSTED");
  });
});

describe("offline field writes (S14)", () => {
  beforeEach(() => q.__resetForTests());
  test("only vitals, note, sign-off, depart and finish queue, and only with clinic.field_offline on", () => {
    for (const w of ["vitals", "note", "sign", "depart", "finish"] as const) { expect(canQueue(w, true)).toBe(true); expect(canQueue(w, false)).toBe(false); }
    for (const w of ["arrive", "sos", "photo", "family", "hep", "mar", "sample", "abort"] as const) expect(canQueue(w, true)).toBe(false);
    expect(isClinicalWrite("sign")).toBe(true); expect(isClinicalWrite("depart")).toBe(false);
  });
  const base = { product: "clinic" as const, owner: "n@x.test", method: "PUT" as const, path: "/nurse/visits/a1/record", body: { assessment: "x" }, label: "Visit note", clinical: true };
  test("a sign-off never replays before its note; a note conflict holds the sign-off", async () => {
    const note = await q.enqueue({ ...base, precondition: { path: "/nurse/visits/a1/record", base: "v1" } });
    await q.enqueue({ ...base, method: "POST", path: "/nurse/visits/a1/record/sign", label: "Sign", after: note.id });
    const sent: string[] = [];
    const r = await q.flush({ owner: base.owner, send: async (op) => { sent.push(op.path); return {}; }, read: async () => ({ updatedAt: "v2" }) });
    expect(sent).toEqual([]); expect(r.conflicts).toBe(1); expect(q.getQueue().map((o) => o.status)).toEqual(["conflict", "pending"]);
    await q.resolve(note.id, "keepMine");
    await q.flush({ owner: base.owner, send: async (op) => { sent.push(op.path); return {}; } });
    expect(sent).toEqual(["/nurse/visits/a1/record", "/nurse/visits/a1/record/sign"]); expect(q.getQueue()).toHaveLength(0);
  });
  test("a clinical op needs confirmation to discard, and takes its chained sign-off with it", async () => {
    const note = await q.enqueue(base); await q.enqueue({ ...base, method: "POST", path: "/sign", label: "Sign", after: note.id }); await q.enqueue({ ...base, clinical: false, label: "other" });
    expect(q.dependentsOf(note.id)).toHaveLength(1);
    expect(await q.resolve(note.id, "discard")).toBe(false); expect(q.getQueue()).toHaveLength(3);
    expect(await q.resolve(note.id, "discard", { confirmClinical: true })).toBe(true); expect(q.getQueue().map((o) => o.label)).toEqual(["other"]);
  });
});

describe("pharmacy owner screens (P09)", () => {
  test("stock query and tone", () => {
    expect(stockQuery("  pana ", true)).toEqual({ pageSize: 200, q: "pana", lowOnly: "true" }); expect(stockQuery("", false)).toEqual({ pageSize: 200, q: undefined, lowOnly: undefined });
    expect(stockTone({ low: false, sellable: 0, blocked: 0 })).toBe("danger"); expect(stockTone({ low: true, sellable: 3, blocked: 0 })).toBe("warning"); expect(stockTone({ low: false, sellable: 9, blocked: 1 })).toBe("success");
  });
  test("approval words come from the server's numbers", () => {
    const s = { policyEnabled: true, total: "60000.00", required: 3, approved: 1, remaining: 2, satisfied: false, approvals: [] };
    expect(approvalView(s)).toEqual({ key: "needs", n: 2 }); expect(approvalView({ ...s, approved: 3, remaining: 0, satisfied: true })).toEqual({ key: "ready", n: 0 }); expect(approvalView({ ...s, policyEnabled: false })).toEqual({ key: "notRequired", n: 0 });
  });
  test("refusals are worded", () => {
    expect(approveErrorKey(new ApiError(409, "REQUESTER_CANNOT_APPROVE", "x"))).toBe("wcStaff.ph.err.REQUESTER_CANNOT_APPROVE");
    expect(approveErrorKey(new ApiError(403, "FORBIDDEN", "x"))).toBe("wcStaff.ph.approveNotAllowed");
    expect(approveErrorKey(new ApiError(403, "FEATURE_DISABLED", "x"))).toBe("wcStaff.ph.purchasingOff");
    expect(approveErrorKey(new ApiError(0, "NETWORK", "x"))).toBe("pharmacy.offlineOnly");
  });
});

describe("dental front desk (D07)", () => {
  const f: RegistrationForm = { patientRef: "p-abc1", fullName: "  Mona Adel ", dob: "1990-05-01", phone: "+20 100 000 0001", locale: "ar", allergies: "penicillin، latex, ", anticoagulant: true, messagingOptIn: false };
  test("validation", () => {
    expect(validateRegistration(f, "2026-12-04")).toEqual([]);
    expect(validateRegistration({ ...f, patientRef: "bad ref", fullName: "M", dob: "1990-02-30", phone: "abc" }, "2026-12-04")).toEqual(["ref", "name", "dob", "phone"]);
    expect(validateRegistration({ ...f, dob: "2030-01-01" }, "2026-12-04")).toEqual(["dobFuture"]);
  });
  test("registration body: trimmed, allergies split on Latin and Arabic commas", () => {
    expect(registrationBody(f)).toEqual({ patientRef: "p-abc1", dob: "1990-05-01", profile: { fullName: "Mona Adel", phone: "+201000000001", locale: "ar", messagingOptIn: false, allergies: ["penicillin", "latex"], conditions: [], medications: [], anticoagulant: true } });
  });
  test("billable items: not cancelled and unbilled", () => {
    const pv = { id: "x", rev: 1, plan: { id: "pl1", version: 1, clinical: { state: "ACCEPTED" }, patientRef: "p", items: [
      { id: "i1", status: "PLANNED", payment: { state: "UNBILLED" } }, { id: "i2", status: "CANCELLED", payment: { state: "UNBILLED" } }, { id: "i3", status: "DONE", payment: { state: "INVOICED" } }] } } as unknown as PlanView;
    expect(billableItems(pv).map((i) => i.id)).toEqual(["i1"]); expect(billableItems(undefined)).toEqual([]);
    expect(draftInvoiceBody("p", "pl1", ["i1"], "inv-1")).toEqual({ invoiceId: "inv-1", patientRef: "p", planId: "pl1", itemIds: ["i1"] });
  });
  test("permissions, forms order, legal reference and errors", () => {
    expect(canRegister(["dental.view", "dental.front_desk"])).toBe(true); expect(canRegister(["dental.view", "dental.billing.manage"])).toBe(false);
    expect(canBill(["dental.billing.manage"])).toBe(true); expect(canApproveForms(["dental.consent.manage"])).toBe(true); expect(canApproveForms(["dental.admin"])).toBe(false);
    const t = (id: string, kind: string, status: string, version: number) => ({ id, rev: 1, template: { kind, titleEn: id, titleAr: id, status, version } });
    expect(sortForms([t("a", "PROCEDURE", "APPROVED", 1), t("b", "IMPLANT", "RETIRED", 1), t("c", "PROCEDURE", "DRAFT", 2), t("d", "GENERAL_TREATMENT", "DRAFT", 1)]).map((x) => x.id)).toEqual(["d", "c", "a", "b"]);
    expect(legalRefOk("  ")).toBe(false); expect(legalRefOk("LR-2026-14")).toBe(true);
    expect(deskErrorKey(new ApiError(409, "PRICE_MISSING", "x"))).toBe("wcStaff.dental.err.PRICE_MISSING");
    expect(deskErrorKey(new ApiError(409, "CONFLICT", "duplicate key value"))).toBe("wcStaff.dental.err.DUPLICATE");
    expect(deskErrorKey(new ApiError(400, "BAD_REQUEST", "x"))).toBeNull();
  });
  test("desk tiles appear next to patients, by permission", () => {
    const on = new Set(["dental.patients"]);
    expect(dentalDeskTiles(on, ["dental.view", "dental.front_desk"])).toEqual(["dental.register"]);
    expect(dentalDeskTiles(on, ["dental.view", "dental.consent.manage"])).toEqual(["dental.forms"]);
    expect(dentalDeskTiles(new Set(), ["dental.front_desk"])).toEqual([]);
    expect(tilesFor("dental", [{ key: "dental.patients", enabled: true }], { permissions: ["dental.view", "dental.front_desk"] } as never).map((t) => t.key)).toEqual(["dental.patients", "dental.register"]);
  });
});

describe("perio grid (D06)", () => {
  test("furcation only on molars and upper first premolars", () => {
    expect([16, 26, 36, 46, 14, 24, 34, 44, 11, 55, 74, 53].map(hasFurcation)).toEqual([true, true, true, true, true, true, false, false, false, true, true, false]);
  });
  test("validation mirrors the Dental domain", () => {
    expect(validateTooth(16, { sites: { DB: { pdMm: 3, recessionMm: 1, bop: true } }, furcation: 2 })).toEqual([]);
    expect(validateTooth(11, { sites: { B: { pdMm: 16, recessionMm: 0, bop: false }, L: { pdMm: 2, recessionMm: -3, bop: false } }, furcation: 1 })).toEqual(["B:pd", "L:cal", "furcation"]);
    expect(clampPd(17)).toBe(15); expect(clampPd(-1)).toBe(0); expect(clampRec(-12)).toBe(-10);
    expect(siteTone(undefined)).toBe("muted"); expect(siteTone({ pdMm: 6, recessionMm: 0, bop: false })).toBe("danger"); expect(siteTone({ pdMm: 2, recessionMm: 0, bop: true })).toBe("warning"); expect(siteTone({ pdMm: 3, recessionMm: 0, bop: false })).toBe("success");
  });
  test("compares with the newest earlier SIGNED chart; bars worst first", () => {
    const rows = [{ id: "p1", version: 1, status: "SIGNED" }, { id: "p2", version: 2, status: "SIGNED" }, { id: "p3", version: 3, status: "DRAFT" }, { id: "p4", version: 4, status: "DRAFT" }];
    expect(previousChart(rows, "p4")?.id).toBe("p2"); expect(previousChart(rows, "p1")).toBeNull(); expect(previousChart(rows, "zz")).toBeNull();
    expect(changeBars({ worsened: [{ site: "16MB", pdFrom: 3, pdTo: 5, calFrom: 3, calTo: 6 }], improved: [{ site: "26B", pdFrom: 6, pdTo: 4, calFrom: 6, calTo: 4 }, { site: "11B", pdFrom: 5, pdTo: 1, calFrom: 5, calTo: 1 }], changedTeeth: 3 }))
      .toEqual([{ site: "11B", delta: -4, kind: "better" }, { site: "16MB", delta: 3, kind: "worse" }, { site: "26B", delta: -2, kind: "better" }]);
  });
});

describe("perio trend (D06)", () => {
  test("worse-by-2mm sites first, then deepest latest; needs two exams and two readings", () => {
    const tr = { charts: [{ id: "a", version: 1, status: "SIGNED" }, { id: "b", version: 2, status: "SIGNED" }, { id: "c", version: 3, status: "DRAFT" }], sites: { "11B": [2, 2, 3], "16MB": [3, 4, 6], "26DB": [5, null, 7], "31L": [null, null, 4] }, worsenedBy2mm: ["16MB"] };
    expect(trendRows(tr).map((r) => [r.site, r.worse])).toEqual([["16MB", true], ["26DB", false], ["11B", false]]);
    expect(trendRows({ ...tr, charts: tr.charts.slice(0, 1) })).toEqual([]); expect(trendRows(undefined)).toEqual([]);
  });
});

describe("EN and AR strings", () => {
  const { wcStaffStrings } = jest.requireActual("@/i18n/modules/wc-staff") as typeof import("@/i18n/modules/wc-staff");
  const keys = (o: unknown, p = ""): string[] => Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k.replace(/_(one|other)$/, "")}`]));
  test("every English key has an Arabic string and the reverse", () => {
    const en = new Set(keys(wcStaffStrings.en)); const ar = new Set(keys(wcStaffStrings.ar));
    expect([...en].filter((k) => !ar.has(k))).toEqual([]); expect([...ar].filter((k) => !en.has(k))).toEqual([]);
  });
  test("Arabic strings use Western digits only", () => {
    const vals = (o: unknown): string[] => Object.values(o as Record<string, unknown>).flatMap((v) => (v && typeof v === "object" ? vals(v) : [String(v)]));
    expect(vals(wcStaffStrings.ar).filter((s) => /[٠-٩]/.test(s))).toEqual([]);
  });
});
