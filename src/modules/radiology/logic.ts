/**
 * Kiorly Radiology module for the staff app. Presentation only: every rule (who may see what, which exams are shown) is decided by the Radiology API;
 * the app lists what `/mobile/bootstrap` enables and reads the worklists and the day schedule. Nothing here is a diagnostic tool.
 */
import type { Tile } from "@/modules/registry";

export const RADIOLOGY_TILES: Tile[] = [
  { key: "radiology.schedule", product: "radiology", route: "/radiology/schedule", icon: "calendar", quick: true },
  { key: "radiology.technician", product: "radiology", route: "/radiology/technician", icon: "scan", quick: true },
  { key: "radiology.reporting", product: "radiology", route: "/radiology/reporting", icon: "file" },
  { key: "radiology.critical", product: "radiology", route: "/radiology/critical", icon: "alert" },
  { key: "radiology.intake", product: "radiology", route: "/radiology/intake", icon: "clipboard" },
];

export interface ScheduleRow { booking_id: string; modality: string; state: string; starts_at: string; ends_at: string; starts_local?: string; ends_local?: string; equipment_id: string; equipment_name: string; patient_name?: string }
export interface ExamRow { id?: string; report_id?: string; accession: string; modality: string; state: string; identity_confirmed?: boolean; booked_equipment_id?: string | null }

/** Rows grouped per equipment, keeping the server's order (equipment name, then start). */
export function groupByEquipment(rows: ScheduleRow[]): { id: string; name: string; items: ScheduleRow[] }[] {
  const m = new Map<string, { id: string; name: string; items: ScheduleRow[] }>();
  for (const r of rows) { if (!m.has(r.equipment_id)) m.set(r.equipment_id, { id: r.equipment_id, name: r.equipment_name, items: [] }); m.get(r.equipment_id)!.items.push(r); }
  return [...m.values()];
}
export const todayIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const shiftDay = (iso: string, days: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
/** HH:MM in UTC, Western digits (the schedule API addresses the day in UTC). */
export const hhmm = (iso: string) => new Date(iso).toISOString().slice(11, 16);
/** The centre's own clock time when the server sent it (starts_local), otherwise UTC. */
export const localTime = (r: { starts_at: string; starts_local?: string }, end = false, e?: { ends_at: string; ends_local?: string }) => (end ? (e?.ends_local ?? hhmm(e?.ends_at ?? r.starts_at)) : (r.starts_local ?? hhmm(r.starts_at)));
export const KNOWN_STATES = ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW", "SCREENED", "SCHEDULED_ON_EQUIPMENT", "ACQUIRED", "IMAGES_RECEIVED", "DRAFT", "IN_REVIEW", "REQUESTED", "SIGNED", "RELEASED", "QC_PASSED", "QC_FAILED", "INCOMPLETE", "TRANSFER_FAILED", "REPEAT_REQUIRED", "RESCHEDULED", "AWAITING_SCREENING", "SUPERSEDED", "IDENTITY_HOLD", "SCREENING_HOLD"] as const;
export const stateKnown = (s: string) => (KNOWN_STATES as readonly string[]).includes(s);
export type WorklistKind = "technician" | "radiologist";

// ---- actions (the server enforces every rule; these only decide which buttons to offer) ----
export interface Act { key: string; path: string; body?: unknown; tone?: "primary" | "secondary" | "danger"; confirm?: boolean }
const enc = encodeURIComponent;
export function techActions(r: { id?: string; state: string; identity_confirmed?: boolean; booked_equipment_id?: string | null }): Act[] {
  const id = enc(r.id ?? "");
  switch (r.state) {
    // pre-exam: the ID check is recorded against the signed-in user by the server; safety screening is a clinician decision on the web console
    case "AWAITING_SCREENING": return r.identity_confirmed ? [] : [{ key: "idChecked", path: `/exams/${id}/identity`, body: { proof: { method: "ID_SIGHTED" } }, tone: "primary" }];
    case "SCREENED": return r.booked_equipment_id ? [{ key: "placeOnMachine", path: `/exams/${id}/schedule`, body: { equipmentId: r.booked_equipment_id }, tone: "primary" }] : [];
    case "SCHEDULED_ON_EQUIPMENT": return [{ key: "start", path: `/exams/${id}/start`, tone: "primary" }];
    case "IN_PROGRESS": return [{ key: "complete", path: `/exams/${id}/acquisition`, body: { outcome: "COMPLETE" }, tone: "primary" }, { key: "incomplete", path: `/exams/${id}/acquisition`, body: { outcome: "INCOMPLETE" }, tone: "secondary", confirm: true }];
    case "IMAGES_RECEIVED": return [{ key: "qcPass", path: `/exams/${id}/qc`, body: { pass: true }, tone: "primary" }, { key: "qcFail", path: `/exams/${id}/qc`, body: { pass: false }, tone: "danger", confirm: true }];
    default: return [];
  }
}
export function bookingActions(state: string, canRegister: boolean): Act[] {
  if (!canRegister) return [];
  const base = (_id: string) => `/bookings/${enc("{id}")}`;
  return state === "REQUESTED" ? [{ key: "confirm", path: `${base("{id}")}/confirm`, tone: "primary" }, { key: "cancel", path: `${base("{id}")}/cancel`, tone: "danger", confirm: true }]
    : state === "CONFIRMED" ? [{ key: "checkIn", path: `${base("{id}")}/check-in`, tone: "primary" }, { key: "noShow", path: `${base("{id}")}/mark-no-show`, tone: "secondary", confirm: true }, { key: "cancel", path: `${base("{id}")}/cancel`, tone: "danger", confirm: true }]
    : state === "CHECKED_IN" ? [{ key: "cancel", path: `${base("{id}")}/cancel`, tone: "danger", confirm: true }] : [];
}
export const bookingPath = (a: Act, id: string) => a.path.replace(enc("{id}"), enc(id));
export interface ReportVersionLite { versionNo: number; kind: string; state: string; content: { language: "en" | "ar"; technique: string; findings: string; impression: string } }
export interface ReportLite { reportId: string; currentVersion: number; versions: ReportVersionLite[] }
export const currentVersion = (r: ReportLite) => r.versions.find((v) => v.versionNo === r.currentVersion) ?? r.versions[r.versions.length - 1]!;
export function reportButtons(state: string): ("save" | "review" | "sign" | "release")[] {
  return state === "DRAFT" ? ["save", "review", "sign"] : state === "IN_REVIEW" ? ["sign"] : state === "SIGNED" ? ["release"] : [];
}
export const reportBody = (f: { language: "en" | "ar"; technique: string; findings: string; impression: string }) => ({ content: { language: f.language, technique: f.technique, findings: f.findings, impression: f.impression }, aiAssisted: false });
export interface CriticalRow { id: string; report_id: string; accession: string; acknowledged: boolean; description: string; raised_at: string; manual_fallback: boolean; level: number }
/** Server error codes this app words itself; anything else shows the generic message (no raw server text). */
export const KNOWN_ERRORS = ["FORBIDDEN", "NOT_ASSIGNED_RADIOLOGIST", "SIGNED_IMMUTABLE", "PEER_REVIEW_REQUIRED", "SELF_REVIEW_FORBIDDEN", "INVALID_TRANSITION", "CANNOT_START", "CANNOT_RELEASE", "EMPTY_REPORT", "CREDENTIAL_NOT_VERIFIED", "LICENCE_EXPIRED", "NOT_AUTHORISED_TO_ACKNOWLEDGE", "SLOT_UNAVAILABLE", "STAFF_NOT_QUALIFIED", "VERSION_CONFLICT", "REFERRAL_NOT_VALID", "REFERRAL_WITHDRAWN", "INVALID_INPUT"] as const;
export const errorKey = (code?: string) => ((KNOWN_ERRORS as readonly string[]).includes(code ?? "") ? `radiology.err.${code}` : "radiology.err.generic");

// ---- referral inbox: referrals another product announced (Clinic through Kiorex). The centre accepts one with the patient's consent token. ----
export type IntakeStatus = "RECEIVED" | "CANCELLED" | "SUPERSEDED" | "CONSENT_REVOKED";
export interface IntakeRow { source: string; referral_id: string; version: number; status: IntakeStatus | string; modality: string | null; priority: string | null; valid_until: string | null; local_referral_id?: string | null }
export const intakeTone = (s: string): "success" | "warning" | "danger" | "muted" => (s === "RECEIVED" ? "success" : s === "SUPERSEDED" ? "warning" : s === "CANCELLED" || s === "CONSENT_REVOKED" ? "danger" : "muted");
/** Only a RECEIVED announcement that has not been accepted yet can be accepted; a withdrawn one shows why work stopped. */
export const canAccept = (r: IntakeRow) => r.status === "RECEIVED" && !r.local_referral_id;
export const withdrawn = (r: IntakeRow) => r.status === "CANCELLED" || r.status === "SUPERSEDED" || r.status === "CONSENT_REVOKED";
/** The body the API expects; trims and uppercases the body region. Returns null when a required field is missing (the button stays disabled). */
export function acceptBody(r: IntakeRow, f: { patientKey: string; consentToken: string; procedureCode: string; bodyRegion: string }) {
  const v = { patientKey: f.patientKey.trim(), consentToken: f.consentToken.trim(), procedureCode: f.procedureCode.trim(), bodyRegion: f.bodyRegion.trim().toUpperCase().replace(/\s+/g, "_") };
  if (!v.patientKey || !v.consentToken || !/^[A-Za-z0-9_.-]{1,40}$/.test(v.procedureCode) || !/^[A-Z_]{2,30}$/.test(v.bodyRegion)) return null;
  return { source: r.source, referralId: r.referral_id, ...v };
}
