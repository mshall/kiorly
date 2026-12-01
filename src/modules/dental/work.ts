/**
 * Dental working screens of the staff app (Kiorly Dental API, product `dental`): schedule, patients with the odontogram, plans, notes, recalls, sterilization, lab.
 * Every rule stays on the server; this file only shapes requests, labels and small pure helpers (covered by tests). Digits are Western 0-9 in both languages.
 */
import { api } from "@/api/client";
import type { BadgeTone } from "@/modules/dental/logic";

/** Idempotency key for one user action. A retry of the same action reuses the key, so it can never be applied twice. */
export const newKey = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const post = <T = unknown>(path: string, body: unknown = {}, key = newKey()) => api.post<T>("dental", path, body, { idempotencyKey: key });
export const put = <T = unknown>(path: string, body: unknown = {}, key = newKey()) => api.put<T>("dental", path, body, { idempotencyKey: key });

export interface Appt { id: string; rev: number; patientName: string; appointment: { id: string; patientRef: string; chairId: string; dentistId: string; start: string; end: string; reason: string; state: { state: string } } }
export interface Chair { id: string; label: string; status: string }
export const APPT_NEXT: Record<string, { event: string; key: string }[]> = {
  BOOKED: [{ event: "confirm", key: "confirm" }, { event: "check_in", key: "checkIn" }], CONFIRMED: [{ event: "check_in", key: "checkIn" }], CHECKED_IN: [{ event: "seat", key: "seat" }], IN_CHAIR: [{ event: "complete", key: "complete" }],
};
/** The next steps the person may take. The server decides again; this only avoids offering buttons that cannot work. */
export const apptActions = (state: string, perms: readonly string[]) => (APPT_NEXT[state] ?? []).filter((a) => a.event !== "complete" || perms.includes("dental.plan") || perms.includes("dental.treat"));
export const apptTone = (s: string): BadgeTone => (s === "COMPLETED" ? "success" : s === "IN_CHAIR" || s === "CHECKED_IN" ? "warning" : s === "CANCELLED" || s === "NO_SHOW" || s === "RESCHEDULED" ? "muted" : "ocean");
export const byChair = (appts: Appt[], chairs: Chair[]) => chairs.map((c) => ({ chair: c, appts: appts.filter((a) => a.appointment.chairId === c.id).sort((a, b) => a.appointment.start.localeCompare(b.appointment.start)) }));
export const dayRange = (d = new Date()) => { const s = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); return { from: s.toISOString(), to: new Date(s.getTime() + 86_400_000).toISOString() }; };

export interface PatientRow { patientRef: string; dob: string; age: number; fullName: string | null; alerts: number }
export interface Summary { patient: { patientRef: string; age: number; profile?: { fullName: string }; alerts: { kind: string; text: string }[]; rev: number }; latestExam: { id: string; version: number; status: string; dentition: string } | null; latestPerio: { id: string; version: number; status: string } | null; plans: { id: string; state: string }[]; upcoming: { id: string; state: string; start: string }[]; recalls: { id: string; kind: string; dueOn: string; state: string }[]; counts: { notes: number; consents: number; attachments: number }; balanceDueMinor: number }
export interface Finding { condition: string; surfaces?: string[]; material?: string; note?: string }
export interface Exam { id: string; version: number; status: "DRAFT" | "SIGNED"; dentition: "PERMANENT" | "PRIMARY" | "MIXED"; findings: Record<string, Finding[]>; rev: number }
export const SURFACE_CONDITIONS = ["CARIES", "RESTORATION", "SEALANT", "FRACTURE", "WEAR"] as const;
export const WHOLE_CONDITIONS = ["CROWN", "VENEER", "ROOT_CANAL_TREATED", "IMPLANT", "PONTIC", "MISSING", "UNERUPTED", "PARTIALLY_ERUPTED", "IMPACTED", "RETAINED_ROOT", "PERIAPICAL_LESION", "DISCOLORATION"] as const;
export const MATERIAL_CONDITIONS = ["RESTORATION", "CROWN"];
export const isSurfaceCondition = (c: string) => (SURFACE_CONDITIONS as readonly string[]).includes(c);
/** Surfaces that exist on a tooth (same rule as the server: O on back teeth, I on front teeth, P above, L below). */
export function surfacesOf(fdi: number): string[] {
  const q = Math.floor(fdi / 10), p = fdi % 10, primary = q >= 5, qq = primary ? q - 4 : q, anterior = p <= 3;
  return ["M", "D", "B", qq <= 2 ? "P" : "L", anterior ? "I" : "O"];
}
/** Builds the finding to send for a tooth, or the reason it cannot be sent yet (shown to the user). */
export function buildFinding(condition: string, surfaces: string[], material: string | null, fdi: number): { ok: true; finding: Finding } | { ok: false; reason: "needSurface" | "badSurface" } {
  if (isSurfaceCondition(condition)) {
    if (!surfaces.length) return { ok: false, reason: "needSurface" };
    const valid = new Set(surfacesOf(fdi)); if (surfaces.some((s) => !valid.has(s))) return { ok: false, reason: "badSurface" };
    return { ok: true, finding: { condition, surfaces: surfacesOf(fdi).filter((s) => surfaces.includes(s)), ...(MATERIAL_CONDITIONS.includes(condition) && material ? { material } : {}) } };
  }
  return { ok: true, finding: { condition, ...(MATERIAL_CONDITIONS.includes(condition) && material ? { material } : {}) } };
}
export const toothFindings = (e: Pick<Exam, "findings"> | null | undefined, fdi: number): Finding[] => e?.findings?.[String(fdi)] ?? [];

export interface PlanItem { id: string; procedureCode: string; phase: number; tooth?: number; surfaces?: string[]; status: string; sessionsPlanned: number; sessionsDone: number; consentRef?: string; dependsOn: string[]; payment: { state: string }; insurance: { state: string } }
export interface PlanView { id: string; rev: number; plan: { id: string; version: number; clinical: { state: string }; items: PlanItem[]; patientRef: string } }
export const planPhases = (items: PlanItem[]) => [...new Set(items.map((i) => i.phase))].sort((a, b) => a - b).map((phase) => ({ phase, items: items.filter((i) => i.phase === phase) }));
export const canCompleteSession = (state: string, item: Pick<PlanItem, "status">) => (state === "ACCEPTED" || state === "IN_PROGRESS") && (item.status === "PLANNED" || item.status === "IN_PROGRESS");
export const itemProgress = (items: PlanItem[]) => { const live = items.filter((i) => i.status !== "CANCELLED"); return { done: live.filter((i) => i.status === "DONE").length, total: live.length }; };

export interface NoteRow { id: string; rev: number; sealValid: boolean | null; note: { kind: string; status: "DRAFT" | "SIGNED"; author: string; createdAt: string; body: Record<string, string>; teeth: number[] } }
export const noteBody = (v: { subjective: string; objective: string; assessment: string; plan: string; text: string }) => Object.fromEntries(Object.entries(v).filter(([, x]) => x.trim()).map(([k, x]) => [k, x.trim()]));
export const noteReady = (kind: string, b: Record<string, string>) => Object.keys(b).length > 0 && (kind !== "SOAP" || !!(b.objective || b.assessment));

export interface RecallRow { id: string; rev: number; patientRef: string; patientName: string; overdue: boolean; optedIn: boolean; recall: { kind: string; dueOn: string; state: { state: string } } }
export interface CycleRow { id: string; sterilizerId: string; cycleNumber: number; program: string; status: string; reasons: string[]; biologicalIndicator: string; at: string }
export interface PackRow { id: string; label: string; cycleId: string; expiresAt: string; used: boolean; recalled: boolean; decision: string }
/** A pack may be used only when its cycle was released, it is not recalled, not used, and not past its expiry. The server refuses anyway; the screen never offers a refused action. */
export const packUsableNow = (p: PackRow, nowIso: string) => p.decision === "RELEASED" && !p.recalled && !p.used && p.expiresAt > nowIso;
export const packVerdict = (p: PackRow, nowIso: string): "RECALLED" | "USED" | "EXPIRED" | "NOT_RELEASED" | "READY" => (p.recalled ? "RECALLED" : p.used ? "USED" : p.expiresAt <= nowIso ? "EXPIRED" : p.decision !== "RELEASED" ? "NOT_RELEASED" : "READY");

export interface WorkOrderRow { id: string; state: string; overdue: boolean; remakes: number; vendorKind: string; dueAt: string; items: number }
export const WO_NEXT: Record<string, string[]> = { DRAFT: ["send"], SENT: ["vendor_accept", "vendor_reject"], ACCEPTED_BY_VENDOR: ["start_production"], IN_PRODUCTION: ["ship"], SHIPPED: ["receive"], RECEIVED: ["try_in", "complete", "request_remake"], TRY_IN: ["adjust", "complete", "request_remake"], REMAKE_REQUESTED: ["start_production"] };
export const woNext = (state: string) => WO_NEXT[state] ?? [];
