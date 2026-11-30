/**
 * Electronic lab orders (Clinic API `/clinical/lab-orders`, L-P1-1). Pure logic: status mapping, server-error classification, request bodies, write gate.
 * Fail closed: a clinical order write is NEVER queued for later. When the device is offline (or the call fails without an answer) nothing is sent or stored and the user is told so.
 */
import { ApiError } from "@/api/errors";

export type LabPriority = "ROUTINE" | "URGENT" | "STAT";
export type LabCollection = "LAB_VISIT" | "HOME" | "EITHER";
export const PRIORITIES: readonly LabPriority[] = ["ROUTINE", "URGENT", "STAT"];
export const COLLECTIONS: readonly LabCollection[] = ["LAB_VISIT", "HOME", "EITHER"];
export const AMEND_REASONS = ["AMENDED", "TESTS_ADDED", "TESTS_REMOVED", "CORRECTED", "OTHER"] as const;
export const CANCEL_REASONS = ["ISSUED_IN_ERROR", "CLINICAL_CHANGE", "PATIENT_REQUEST", "DUPLICATE", "OTHER"] as const;
export type AmendReason = (typeof AMEND_REASONS)[number];
export type CancelReason = (typeof CANCEL_REASONS)[number];

export interface LabOrderItem { id?: string; code?: string | null; nameEn: string; nameAr?: string | null; loincNum?: string | null; labTestCode?: string | null; specimenType?: string | null; fasting?: boolean | null; unmapped?: boolean }
export interface LabOrderRow {
  id: string; status: string; labDocStatus?: string | null; labStatus?: string | null; labVersion?: number; labPriority?: LabPriority | null; collectionType?: LabCollection | null; clinicalInfo?: string | null;
  preferredLabName?: string | null; performingLabName?: string | null; labOrderNumber?: string | null; orderedAt?: string | null; createdAt?: string; clinicId?: string; patientId?: string;
  items: LabOrderItem[]; snapshot?: { version: number; validUntil: string; status: string; expired: boolean } | null; resultCount?: number; withdrawnCount?: number;
}
export interface CriticalAlert { id: string; alertId?: string; clinicalOrderId?: string | null; level: number; status: "OPEN" | "ACKNOWLEDGED"; escalatedAt?: string; acknowledgedAt?: string | null; mine?: boolean }

/** The six states the list shows, plus `draft` (not yet issued, so not an order the lab can see). */
export type LabUiStatus = "draft" | "ordered" | "sent" | "inProgress" | "resulted" | "critical" | "cancelled";
const LAB_PROGRESS = new Set(["COLLECTED", "IN_LAB", "PARTIALLY_RESULTED", "AWAITING_VALIDATION", "VALIDATED"]);

/**
 * critical wins over everything except cancelled while an alert is still OPEN (the doctor must act); resulted = results released or received;
 * inProgress = sample collected / in the lab; sent = the lab has the order and awaits the sample; ordered = issued, no lab-side news yet.
 */
export function labUiStatus(o: Pick<LabOrderRow, "status" | "labStatus" | "labDocStatus" | "resultCount">, openCritical = false): LabUiStatus {
  if (o.status === "CANCELLED" || o.labDocStatus === "CANCELLED") return "cancelled";
  if (openCritical) return "critical";
  if (o.status === "RESULTS_READY" || o.labStatus === "RELEASED" || (o.resultCount ?? 0) > 0) return "resulted";
  if (o.status === "DRAFT" && !o.labDocStatus) return "draft";
  if (o.status === "IN_PROGRESS" || (o.labStatus && LAB_PROGRESS.has(o.labStatus))) return "inProgress";
  if (o.labStatus === "AWAITING_COLLECTION") return "sent";
  return "ordered";
}
export type Tone = "ink" | "ocean" | "success" | "warning" | "danger" | "muted";
export const labStatusTone = (s: LabUiStatus): Tone => ({ draft: "muted", ordered: "ink", sent: "ocean", inProgress: "ocean", resulted: "success", critical: "danger", cancelled: "muted" } as const)[s];

/** Which actions the detail sheet offers. Mirrors the server rules (draft edit/issue; issued amend/cancel while no results; repeat once issued) so the UI never invites a call the server will refuse. */
export function labActions(o: Pick<LabOrderRow, "status" | "labDocStatus" | "labVersion" | "resultCount">, mayWrite: boolean) {
  const ui = o.status === "CANCELLED" || o.labDocStatus === "CANCELLED" ? "cancelled" : o.status === "DRAFT" && !o.labDocStatus ? "draft" : "issued";
  const hasResults = o.status === "RESULTS_READY" || (o.resultCount ?? 0) > 0;
  return {
    issue: mayWrite && ui === "draft", edit: mayWrite && ui === "draft",
    amend: mayWrite && ui === "issued" && !hasResults, cancel: mayWrite && ui === "issued" && !hasResults,
    repeat: mayWrite && (ui === "issued" || ui === "cancelled") && (o.labVersion ?? 0) >= 1,
  };
}

export const errorCodeOf = (e: unknown): string => {
  if (!(e instanceof ApiError)) return "UNKNOWN";
  const d = e.details as { errorCode?: unknown } | undefined;
  return typeof d?.errorCode === "string" ? d.errorCode : e.code;
};

export type LabWriteFailure =
  | { kind: "offline" }                                        // nothing was sent, nothing was stored
  | { kind: "unknown" }                                        // request left the device but no answer came: the server may have applied it; check the list before trying again
  | { kind: "notVerified"; reason?: string }                   // PRACTITIONER_NOT_VERIFIED
  | { kind: "restricted"; tests: { nameEn: string; classification: string; reason: string }[] } // LAB_TEST_RESTRICTED
  | { kind: "duplicate"; duplicates: unknown[] }               // LAB_ORDER_DUPLICATE: explicit acknowledgement needed
  | { kind: "noConsent" } | { kind: "featureOff" } | { kind: "notAllowed" } | { kind: "hasResults" } | { kind: "cancelled" } | { kind: "notOwner" }
  | { kind: "other"; code: string; message: string };

export function classifyLabError(e: unknown): LabWriteFailure {
  if (!(e instanceof ApiError)) return { kind: "other", code: "UNKNOWN", message: (e as Error)?.message ?? "" };
  if (e.isNetwork) return { kind: "unknown" };
  const code = errorCodeOf(e);
  const d = (e.details ?? {}) as { reason?: unknown; tests?: unknown; duplicates?: unknown };
  switch (code) {
    case "PRACTITIONER_NOT_VERIFIED": return { kind: "notVerified", reason: typeof d.reason === "string" ? d.reason : undefined };
    case "LAB_TEST_RESTRICTED": return { kind: "restricted", tests: Array.isArray(d.tests) ? (d.tests as { nameEn: string; classification: string; reason: string }[]) : [] };
    case "LAB_ORDER_DUPLICATE": return { kind: "duplicate", duplicates: Array.isArray(d.duplicates) ? d.duplicates : [] };
    case "LAB_ORDER_NO_CONSENT": return { kind: "noConsent" };
    case "LAB_ORDER_HAS_RESULTS": return { kind: "hasResults" };
    case "LAB_ORDER_CANCELLED": return { kind: "cancelled" };
    case "LAB_ORDER_NOT_OWNER": return { kind: "notOwner" };
    case "FEATURE_DISABLED": return { kind: "featureOff" };
    default: return e.status === 403 ? { kind: "notAllowed" } : { kind: "other", code, message: e.message };
  }
}

/** Write gate: an order is a clinical act, so offline means "do nothing" (never queued). */
export const canSendWrite = (online: boolean) => online;

export interface TestPick { catalogItemId?: string; nameEn: string; nameAr?: string; code?: string; loincNum?: string | null; labTestCode?: string | null; specimenType?: string | null; fasting?: boolean | null }
export interface CatalogueHit { catalogItemId: string; code?: string; nameEn: string; nameAr?: string; category?: string; loincNum?: string | null; labTestCode?: string | null; specimenType?: string | null; fasting?: boolean | null; mapped?: boolean }
export const pickFromCatalogue = (h: CatalogueHit): TestPick => ({ catalogItemId: h.catalogItemId, nameEn: h.nameEn, nameAr: h.nameAr, code: h.code, loincNum: h.loincNum, labTestCode: h.labTestCode, specimenType: h.specimenType, fasting: h.fasting });
/** Only the fields the DTO knows (the API validates strictly); a catalogue pick sends the id so the server brings the LOINC mapping. */
export const testBody = (t: TestPick) => (t.catalogItemId ? { catalogItemId: t.catalogItemId } : { nameEn: t.nameEn.trim(), ...(t.nameAr?.trim() ? { nameAr: t.nameAr.trim() } : {}) });
export const addTest = (list: TestPick[], t: TestPick): TestPick[] => (list.some((x) => (t.catalogItemId && x.catalogItemId === t.catalogItemId) || (!t.catalogItemId && !x.catalogItemId && x.nameEn.trim().toLowerCase() === t.nameEn.trim().toLowerCase())) || list.length >= 80 ? list : [...list, t]);
export const removeTest = (list: TestPick[], i: number) => list.filter((_, n) => n !== i);

export interface OrderForm { priority: LabPriority; collectionType: LabCollection; clinicalInfo: string; tests: TestPick[] }
export const emptyOrderForm = (): OrderForm => ({ priority: "ROUTINE", collectionType: "EITHER", clinicalInfo: "", tests: [] });
export const formFromOrder = (o: LabOrderRow): OrderForm => ({ priority: o.labPriority ?? "ROUTINE", collectionType: o.collectionType ?? "EITHER", clinicalInfo: o.clinicalInfo ?? "", tests: o.items.map((i) => ({ nameEn: i.nameEn, nameAr: i.nameAr ?? undefined, code: i.code ?? undefined, loincNum: i.loincNum, labTestCode: i.labTestCode, specimenType: i.specimenType, fasting: i.fasting })) });
export const formValid = (f: OrderForm) => f.tests.length >= 1 && f.tests.length <= 80 && f.clinicalInfo.length <= 500 && f.tests.every((t) => t.catalogItemId || t.nameEn.trim().length >= 2);

export const createBody = (f: OrderForm, ids: { clinicId: string; patientId: string; encounterId?: string }) => ({ ...ids, priority: f.priority, collectionType: f.collectionType, ...(f.clinicalInfo.trim() ? { clinicalInfo: f.clinicalInfo.trim() } : {}), tests: f.tests.map(testBody) });
/** Amend re-sends the whole test list (the server replaces it). Existing items without a catalogue id are re-sent by name + their stored codes so nothing is silently dropped. */
export const amendBody = (f: OrderForm, reasonCode: AmendReason, acknowledgeDuplicates = false) => ({
  reasonCode, priority: f.priority, collectionType: f.collectionType, clinicalInfo: f.clinicalInfo.trim(),
  tests: f.tests.map((t) => (t.catalogItemId ? { catalogItemId: t.catalogItemId } : { ...(t.code ? { code: t.code } : {}), nameEn: t.nameEn, ...(t.nameAr ? { nameAr: t.nameAr } : {}), ...(t.loincNum ? { loincNum: t.loincNum } : {}), ...(t.labTestCode ? { labTestCode: t.labTestCode } : {}), ...(t.specimenType ? { specimenType: t.specimenType } : {}), ...(typeof t.fasting === "boolean" ? { fasting: t.fasting } : {}) })),
  ...(acknowledgeDuplicates ? { acknowledgeDuplicates: true } : {}),
});
export const updateBody = (f: OrderForm) => { const { reasonCode: _r, ...rest } = amendBody(f, "AMENDED"); return rest; };
export const cancelBody = (reasonCode: CancelReason, reason: string) => ({ reasonCode, reason: reason.trim() });
export const cancelValid = (reason: string) => reason.trim().length >= 3 && reason.trim().length <= 500;
export const ackBody = (note: string) => (note.trim() ? { note: note.trim().slice(0, 500) } : {});

/** Open (unacknowledged) critical alerts keyed by Clinic order id. */
export const openCriticalByOrder = (alerts: CriticalAlert[] | undefined) => { const m = new Set<string>(); for (const a of alerts ?? []) if (a.status === "OPEN" && a.clinicalOrderId) m.add(a.clinicalOrderId); return m; };

export interface ResultValue { id: string; analyteName: string; valueNum?: string | number | null; valueText?: string | null; unit?: string | null; refLow?: string | number | null; refHigh?: string | number | null; refText?: string | null; flag?: string | null; withdrawn?: boolean }
export const valueText = (v: ResultValue) => (v.valueNum != null && v.valueNum !== "" ? String(Number(v.valueNum)) : v.valueText ?? "-");
export const refText = (v: ResultValue) => v.refText || (v.refLow != null || v.refHigh != null ? `${v.refLow != null ? Number(v.refLow) : ""}-${v.refHigh != null ? Number(v.refHigh) : ""}` : "");
