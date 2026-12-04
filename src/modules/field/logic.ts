/**
 * Field module (world-class gaps S13 and S14): one phone workspace for a home nurse (Nurse edition) or a home physiotherapist (pack_physio):
 * today's route, the visit record, vitals, photos, SOS, a family update and sharing a home exercise programme.
 * It is built on the Clinic home-visit and nurse APIs; every clinical rule (scope of practice, signing, vitals thresholds, family consent) stays on the server.
 * Pure logic only, so it is unit-tested without a device.
 */
import type { Tile } from "@/modules/registry";
import type { Bootstrap } from "@/api/types";

export const FIELD_KEY = "clinic.field";
export const FIELD_TILE: Tile = { key: FIELD_KEY, product: "clinic", route: "/clinic/field", icon: "navigation", quick: true };

type Boot = { org?: { edition?: string; packs?: string[] } | null; flags?: Record<string, boolean> } | null | undefined;
export const isNurseOrg = (b: Boot) => b?.org?.edition === "NURSE";
export const isPhysioOrg = (b: Boot) => !!b?.org?.packs?.includes("pack_physio");
export type FieldKind = "nurse" | "physio" | "both";
export const fieldKind = (b: Boot): FieldKind => (isNurseOrg(b) && isPhysioOrg(b) ? "both" : isPhysioOrg(b) ? "physio" : "nurse");

/**
 * The module shows when the server enables `clinic.field`, or (until every Clinic server sends that key) next to an enabled home-visit module in a
 * Nurse-edition or pack_physio organisation. A general clinic never sees it (1.56.0 orgScope: editions NURSE, packs pack_physio).
 */
export function fieldAvailable(b: Boot | Pick<Bootstrap, "user">, on: ReadonlySet<string>): boolean {
  if (on.has(FIELD_KEY)) return true;
  const boot = b as Boot;
  // A Clinic server that sends the flags map (cfd45788 and later) also decides `clinic.field` by role and profession: trust it alone.
  if (boot?.flags && typeof boot.flags === "object") return false;
  return on.has("clinic.homevisits") && (isNurseOrg(boot) || isPhysioOrg(boot));
}

/** Flag reading for the field module. Missing flag = OFF for `clinic.field_offline` (safety: online only); feature buttons use `featureShown`. */
export const fieldOfflineOn = (b: Boot) => b?.flags?.["clinic.field_offline"] === true;
/** A button is shown unless the server said the flag is off; the server still refuses with FEATURE_DISABLED and the app words it. */
export const featureShown = (b: Boot, key: string) => b?.flags?.[key] !== false;

// ------------------------------------------------------------------------------------------------ S14: what may be written offline
export type FieldWrite = "arrive" | "depart" | "finish" | "vitals" | "note" | "sign" | "sos" | "photo" | "family" | "hep" | "mar" | "sample" | "abort";
/**
 * Offline policy (clinical review note in Docs/FIELD_MODE.md):
 * - queued: vitals, the visit note and its sign-off, departure and finish; each replays with its Idempotency-Key, in order, the sign-off only after its note;
 * - online only: arrival (location evidence must be live), SOS (an alarm must reach someone now: offline the phone offers the emergency number),
 *   photos (never stored on the phone), family updates and exercise programmes (messages to people), medication doses and sample collection
 *   (safety checks at the moment of the act), unsafe-visit abort (dispatch must know now).
 */
const QUEUEABLE: ReadonlySet<FieldWrite> = new Set(["vitals", "note", "sign", "depart", "finish"]);
export const canQueue = (w: FieldWrite, offlineOn: boolean) => offlineOn && QUEUEABLE.has(w);
export const isClinicalWrite = (w: FieldWrite) => w === "vitals" || w === "note" || w === "sign";

// ------------------------------------------------------------------------------------------------ visit steps
export type VisitState = string;
const CLOSED = new Set(["FINISHED", "ABORTED_UNSAFE", "ABORTED", "CANCELLED", "NO_SHOW"]);
export interface FieldVisit { id: string; appointmentId: string; state: VisitState; plannedStartsAt?: string; plannedEndsAt?: string; patient: { id: string; name: string }; address?: { line1?: string; masked?: boolean; lat?: number; lng?: number } | null; navigationUrl?: string; patient_phone?: never; district?: string }
export const FIELD_STEPS = ["travel", "arrive", "vitals", "record", "sign", "depart"] as const;
export type FieldStep = (typeof FIELD_STEPS)[number];
export interface VisitProgress { vitals: boolean; recorded: boolean; signed: boolean }
/** The next thing to do on a visit; the server's state decides travel and arrival, the record's state decides the rest. */
export function nextStep(state: VisitState, p: VisitProgress): FieldStep | "done" {
  if (CLOSED.has(state)) return "done";
  if (state === "CONFIRMED") return "travel";
  if (state === "ON_MY_WAY" || state === "EN_ROUTE") return "arrive";
  if (!p.vitals) return "vitals";
  if (!p.recorded) return "record";
  if (!p.signed) return "sign";
  return "depart";
}
export const isOpenVisit = (s: VisitState) => !CLOSED.has(s);
/** Today's route: open visits first in start order, then finished ones. */
export function sortRoute<T extends Pick<FieldVisit, "state" | "plannedStartsAt">>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(!isOpenVisit(a.state)) - Number(!isOpenVisit(b.state)) || (a.plannedStartsAt ?? "").localeCompare(b.plannedStartsAt ?? ""));
}
export function routeStats(rows: Pick<FieldVisit, "state">[]) {
  const done = rows.filter((r) => r.state === "FINISHED").length;
  return { total: rows.length, done, open: rows.filter((r) => isOpenVisit(r.state)).length };
}

// ------------------------------------------------------------------------------------------------ vitals
export const FIELD_VITALS = ["systolic", "diastolic", "pulse", "temperatureC", "spo2", "respiratoryRate", "glucoseMgDl", "painScore"] as const;
export type FieldVital = (typeof FIELD_VITALS)[number];
const LIMITS: Record<FieldVital, [number, number, boolean]> = { systolic: [40, 300, true], diastolic: [20, 200, true], pulse: [20, 250, true], temperatureC: [30, 45, false], spo2: [50, 100, true], respiratoryRate: [4, 60, true], glucoseMgDl: [10, 1000, true], painScore: [0, 10, true] };
/** Parses the typed vitals (Western or Arabic-Indic digits, comma or dot). Plausibility only: thresholds and escalation are the server's. */
export function parseVitals(input: Partial<Record<FieldVital, string>>): { ok: true; body: Partial<Record<FieldVital, number>> } | { ok: false; bad: FieldVital[] } {
  const body: Partial<Record<FieldVital, number>> = {}; const bad: FieldVital[] = [];
  for (const k of FIELD_VITALS) {
    const raw = (input[k] ?? "").trim(); if (!raw) continue;
    const n = Number(raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/, "."));
    const [lo, hi, int] = LIMITS[k];
    if (!Number.isFinite(n) || n < lo || n > hi || (int && !Number.isInteger(n))) bad.push(k); else body[k] = n;
  }
  if (bad.length) return { ok: false, bad };
  if (body.systolic !== undefined && body.diastolic !== undefined && body.diastolic >= body.systolic) return { ok: false, bad: ["diastolic"] };
  return Object.keys(body).length ? { ok: true, body } : { ok: false, bad: [] };
}
/** Request body for `POST /nurse/patients/:id/vitals`: the visit link and the time it was taken (kept when the write replays later). */
export const vitalsBody = (v: Partial<Record<FieldVital, number>>, appointmentId: string, recordedAt: string) => ({ ...v, appointmentId, recordedAt });

// ------------------------------------------------------------------------------------------------ record
export interface VisitRecord { id?: string; status?: string; assessment?: string | null; rev?: number; updatedAt?: string; signedAt?: string | null; replayed?: boolean }
/** Offline guard for a queued note: the record revision when the note was written (the server also refuses a stale expectedRev with RECORD_CHANGED). */
export const recordPrecondition = (appointmentId: string, r: VisitRecord | null | undefined) => (r?.rev !== undefined ? { path: `/nurse/visits/${appointmentId}/record`, field: "rev", base: String(r.rev) } : r?.updatedAt ? { path: `/nurse/visits/${appointmentId}/record`, field: "updatedAt", base: r.updatedAt } : undefined);
export const recordSigned = (r: VisitRecord | null | undefined) => !!r && (r.status === "SIGNED" || !!r.signedAt);
export const noteReady = (s: string) => s.trim().length >= 10;

// ------------------------------------------------------------------------------------------------ errors
const KNOWN = ["PHYSIO_PLAN_CLOSED", "PHYSIO_SESSIONS_EXHAUSTED", "AUTHORISED_SESSIONS_EXCEEDED", "CONSENT_REQUIRED", "VISIT_RECORD_LOCKED", "RECORDED_AT_INVALID", "FIELD_SCOPE_REQUIRED", "PHYSIO_PACK_REQUIRED", "FEATURE_DISABLED", "SCOPE_NOT_ALLOWED", "RECORD_SIGNED", "RECORD_CHANGED", "NO_FAMILY_CONSENT", "NO_FAMILY_CONTACT", "NO_HOME_PROGRAMME", "OUTSIDE_COVERAGE", "PHOTO_TOO_LARGE", "UPLOAD_QUARANTINED"] as const;
/** The server says this part does not apply to the organisation (or is not there yet): hide it instead of showing an error. */
export const HIDE_CODES = ["FEATURE_DISABLED", "FIELD_SCOPE_REQUIRED", "PHYSIO_PACK_REQUIRED"] as const;
export const hiddenBy = (e: { status?: number; code?: string } | null | undefined) => !!e && (e.status === 404 || (e.status === 403 && (HIDE_CODES as readonly string[]).includes(e.code ?? "")));
export function fieldErrorKey(e: { status?: number; code?: string; isNetwork?: boolean; details?: Record<string, unknown> } | null | undefined): string {
  if (!e) return "common.failed";
  if (e.isNetwork || e.status === 0) return "wcStaff.field.err.OFFLINE";
  // Clinic answers some refusals as { errorCode } next to the Nest error name
  const code = [e.code, typeof e.details?.errorCode === "string" ? e.details.errorCode : undefined].find((c) => c && (KNOWN as readonly string[]).includes(c));
  if (code) return `wcStaff.field.err.${code}`;
  if (e.status === 403) return "common.notAllowed";
  if (e.status === 404) return "wcStaff.field.err.NOT_AVAILABLE";
  return "common.failed";
}

/** Emergency number offered when SOS cannot reach the server (Egypt ambulance 123; per market when the bootstrap sends one). */
export const emergencyNumber = (marketCode?: string | null) => (marketCode === "SA" ? "997" : marketCode === "AE" ? "998" : "123");

// ------------------------------------------------------------------------------------------------ physio progress note (S13, pack_physio)
export interface PhysioPlanRow { id: string; status: string; hasHomeProgramme?: boolean }
export interface PhysioNote { subjective: string; intervention: string; response: string; nextPlan: string }
export const activePlans = (rows: PhysioPlanRow[] | { items?: PhysioPlanRow[] } | undefined) => ((Array.isArray(rows) ? rows : rows?.items) ?? []).filter((p) => p.status === "ACTIVE");
export const physioNoteReady = (n: PhysioNote) => n.intervention.trim().length >= 3 && (n.subjective.trim() + n.response.trim()).length >= 3;
/** Body for `POST /clinical/physio/plans/:id/progress-notes`. Online only: each note uses one planned session (the server counts them). */
export const physioNoteBody = (n: PhysioNote, appointmentId: string, acknowledgeOverCap = false) => ({ appointmentId, subjective: n.subjective.trim(), intervention: n.intervention.trim(), response: n.response.trim(), nextPlan: n.nextPlan.trim(), ...(acknowledgeOverCap ? { acknowledgeOverCap: true } : {}) });
