import { ApiError } from "@/api/errors";
import {
  addTest, amendBody, cancelBody, cancelValid, canSendWrite, classifyLabError, createBody, emptyOrderForm, errorCodeOf, formFromOrder, formValid, labActions, labStatusTone, labUiStatus, openCriticalByOrder,
  pickFromCatalogue, refText, removeTest, updateBody, valueText, type LabOrderRow,
} from "@/modules/clinic/labOrders";

const order = (o: Partial<LabOrderRow> = {}): LabOrderRow => ({ id: "o1", status: "ORDERED", labDocStatus: "ISSUED", labVersion: 1, items: [{ nameEn: "CBC" }], ...o });
const err = (status: number, errorCode: string, extra: Record<string, unknown> = {}) => new ApiError(status, `HTTP_${status}`, "m", { errorCode, ...extra });

describe("labUiStatus", () => {
  it.each([
    [{ status: "DRAFT", labDocStatus: null }, false, "draft"],
    [{ status: "ORDERED", labDocStatus: "ISSUED" }, false, "ordered"],
    [{ status: "ORDERED", labDocStatus: "ISSUED", labStatus: "AWAITING_COLLECTION" }, false, "sent"],
    [{ status: "IN_PROGRESS", labDocStatus: "ISSUED" }, false, "inProgress"],
    [{ status: "ORDERED", labDocStatus: "ISSUED", labStatus: "IN_LAB" }, false, "inProgress"],
    [{ status: "RESULTS_READY", labDocStatus: "ISSUED" }, false, "resulted"],
    [{ status: "ORDERED", labDocStatus: "ISSUED", labStatus: "RELEASED" }, false, "resulted"],
    [{ status: "ORDERED", labDocStatus: "ISSUED", resultCount: 1 }, false, "resulted"],
    [{ status: "RESULTS_READY", labDocStatus: "ISSUED" }, true, "critical"],
    [{ status: "CANCELLED", labDocStatus: "CANCELLED" }, true, "cancelled"],
    [{ status: "ORDERED", labDocStatus: "CANCELLED" }, false, "cancelled"],
  ] as const)("%j critical=%s -> %s", (o, c, want) => { expect(labUiStatus(o, c)).toBe(want); });
  it("tones: critical is danger, resulted success, cancelled muted", () => {
    expect(labStatusTone("critical")).toBe("danger"); expect(labStatusTone("resulted")).toBe("success"); expect(labStatusTone("cancelled")).toBe("muted");
  });
  it("only OPEN alerts mark an order critical", () => {
    const s = openCriticalByOrder([{ id: "a", clinicalOrderId: "o1", level: 1, status: "OPEN" }, { id: "b", clinicalOrderId: "o2", level: 1, status: "ACKNOWLEDGED" }, { id: "c", clinicalOrderId: null, level: 1, status: "OPEN" }]);
    expect([...s]).toEqual(["o1"]);
    expect(openCriticalByOrder(undefined).size).toBe(0);
  });
});

describe("labActions mirrors the server rules", () => {
  it("draft: issue + edit only", () => { expect(labActions({ status: "DRAFT", labDocStatus: null, labVersion: 0 }, true)).toEqual({ issue: true, edit: true, amend: false, cancel: false, repeat: false }); });
  it("issued without results: amend, cancel, repeat", () => { expect(labActions(order(), true)).toEqual({ issue: false, edit: false, amend: true, cancel: true, repeat: true }); });
  it("once results exist the order cannot be amended or cancelled (LAB_ORDER_HAS_RESULTS), repeat stays", () => {
    expect(labActions(order({ status: "RESULTS_READY" }), true)).toEqual({ issue: false, edit: false, amend: false, cancel: false, repeat: true });
    expect(labActions(order({ resultCount: 2 }), true).cancel).toBe(false);
  });
  it("cancelled: repeat only", () => { expect(labActions(order({ status: "CANCELLED", labDocStatus: "CANCELLED" }), true)).toEqual({ issue: false, edit: false, amend: false, cancel: false, repeat: true }); });
  it("a role without write access gets nothing", () => { expect(Object.values(labActions(order(), false)).some(Boolean)).toBe(false); });
});

describe("error classification (fail closed, real server codes)", () => {
  it("prescriber verification gate", () => { expect(classifyLabError(err(403, "PRACTITIONER_NOT_VERIFIED", { reason: "NOT_VERIFIED" }))).toEqual({ kind: "notVerified", reason: "NOT_VERIFIED" }); });
  it("restricted-test policy keeps the test list", () => {
    const tests = [{ nameEn: "Morphine level", classification: "CONTROLLED", reason: "controlled" }];
    expect(classifyLabError(err(422, "LAB_TEST_RESTRICTED", { tests }))).toEqual({ kind: "restricted", tests });
  });
  it("duplicate needs an explicit acknowledgement", () => { expect(classifyLabError(err(409, "LAB_ORDER_DUPLICATE", { duplicates: [{ orderId: "x" }] }))).toEqual({ kind: "duplicate", duplicates: [{ orderId: "x" }] }); });
  it.each([["LAB_ORDER_NO_CONSENT", "noConsent"], ["LAB_ORDER_HAS_RESULTS", "hasResults"], ["LAB_ORDER_CANCELLED", "cancelled"], ["LAB_ORDER_NOT_OWNER", "notOwner"]])("%s", (c, k) => { expect(classifyLabError(err(409, c)).kind).toBe(k); });
  it("feature flag off, plain 403, network", () => {
    expect(classifyLabError(new ApiError(403, "FEATURE_DISABLED", "off")).kind).toBe("featureOff");
    expect(classifyLabError(new ApiError(403, "HTTP_403", "no")).kind).toBe("notAllowed");
    expect(classifyLabError(new ApiError(0, "NETWORK", "x")).kind).toBe("unknown");
    expect(classifyLabError(new ApiError(500, "HTTP_500", "boom"))).toEqual({ kind: "other", code: "HTTP_500", message: "boom" });
  });
  it("errorCodeOf prefers the body errorCode over the HTTP code", () => { expect(errorCodeOf(err(422, "X"))).toBe("X"); expect(errorCodeOf(new ApiError(404, "NOT_FOUND", ""))).toBe("NOT_FOUND"); expect(errorCodeOf(new Error("e"))).toBe("UNKNOWN"); });
});

describe("write gate and bodies", () => {
  it("offline never sends", () => { expect(canSendWrite(false)).toBe(false); expect(canSendWrite(true)).toBe(true); });
  it("create body: catalogue picks send only the id (server brings the LOINC mapping), free text only names", () => {
    let f = emptyOrderForm();
    f = { ...f, priority: "URGENT", clinicalInfo: " fasting ", tests: addTest(addTest(f.tests, pickFromCatalogue({ catalogItemId: "c1", nameEn: "CBC", loincNum: "58410-2" })), { nameEn: " Zinc ", nameAr: "" }) };
    expect(createBody(f, { clinicId: "k", patientId: "p" })).toEqual({ clinicId: "k", patientId: "p", priority: "URGENT", collectionType: "EITHER", clinicalInfo: "fasting", tests: [{ catalogItemId: "c1" }, { nameEn: "Zinc" }] });
  });
  it("addTest ignores duplicates and caps at 80; removeTest drops by index", () => {
    const a = addTest([], { nameEn: "CBC" });
    expect(addTest(a, { nameEn: "cbc " })).toHaveLength(1);
    expect(addTest([...Array(80)].map((_, i) => ({ nameEn: `t${i}` })), { nameEn: "extra" })).toHaveLength(80);
    expect(removeTest([{ nameEn: "a" }, { nameEn: "b" }], 0)).toEqual([{ nameEn: "b" }]);
  });
  it("formValid needs 1..80 tests, named, clinical info <= 500", () => {
    expect(formValid(emptyOrderForm())).toBe(false);
    expect(formValid({ ...emptyOrderForm(), tests: [{ nameEn: "x" }] })).toBe(false);
    expect(formValid({ ...emptyOrderForm(), tests: [{ nameEn: "CBC" }] })).toBe(true);
    expect(formValid({ ...emptyOrderForm(), clinicalInfo: "a".repeat(501), tests: [{ nameEn: "CBC" }] })).toBe(false);
  });
  it("amend resends stored codes, carries reasonCode and the duplicate acknowledgement; update drops reasonCode", () => {
    const f = formFromOrder(order({ labPriority: "STAT", items: [{ nameEn: "CBC", code: "CBC", loincNum: "58410-2", fasting: false }] }));
    const b = amendBody(f, "TESTS_ADDED", true);
    expect(b).toMatchObject({ reasonCode: "TESTS_ADDED", priority: "STAT", acknowledgeDuplicates: true, tests: [{ code: "CBC", nameEn: "CBC", loincNum: "58410-2", fasting: false }] });
    expect("reasonCode" in updateBody(f)).toBe(false);
    expect("acknowledgeDuplicates" in amendBody(f, "AMENDED")).toBe(false);
  });
  it("cancel needs a 3-500 character reason", () => {
    expect(cancelValid("ab")).toBe(false); expect(cancelValid("  abc ")).toBe(true); expect(cancelValid("a".repeat(501))).toBe(false);
    expect(cancelBody("PATIENT_REQUEST", " moved ")).toEqual({ reasonCode: "PATIENT_REQUEST", reason: "moved" });
  });
  it("result value helpers keep the original value and interval", () => {
    expect(valueText({ id: "1", analyteName: "Hb", valueNum: "13.50000000" })).toBe("13.5");
    expect(valueText({ id: "2", analyteName: "x", valueText: "positive" })).toBe("positive");
    expect(refText({ id: "1", analyteName: "Hb", refLow: "12.0", refHigh: "16" })).toBe("12-16");
    expect(refText({ id: "1", analyteName: "Hb", refText: "<5" })).toBe("<5");
  });
});

import { clinicLabOrderStrings } from "@/i18n/modules/clinic-lab-orders";
describe("lab order strings", () => {
  const keys = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
  const en = (clinicLabOrderStrings.en.clinic as { labOrders: unknown }).labOrders; const ar = (clinicLabOrderStrings.ar.clinic as { labOrders: unknown }).labOrders;
  it("EN and AR have exactly the same keys", () => { expect(keys(ar).sort()).toEqual(keys(en).sort()); });
  it("no empty strings and Arabic uses Western digits only", () => { for (const v of [...Object.values(flat(en)), ...Object.values(flat(ar))]) { expect(v.trim()).not.toBe(""); expect(v).not.toMatch(/[٠-٩]/); } });
  function flat(o: unknown): Record<string, string> { return Object.fromEntries(keys(o).map((k) => [k, k.split(".").reduce((a: any, s) => a[s], o) as string])); }
});
