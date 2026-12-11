/**
 * Onboarding in the staff app (backlog OB-31): the signed-in professional sees their provider application's tasks and credential status,
 * captures documents with the camera (quality hints first), and accepts Passport invitations that require a credential.
 * Shapes follow kiorex-contracts `openapi/kiorex-provider-onboarding.v1.openapi.json` (1.72.0+). Every decision (task status, verification,
 * activation gates) is the server's: a task becomes VERIFIED only by a person, never by the phone, and FIXTURE or SIMULATED evidence never opens a gate.
 * Pure logic only (unit-tested).
 */
export type TaskKind = "DOCUMENT" | "CREDENTIAL" | "AGREEMENT" | "KYC" | "KYB" | "PAYMENT" | "PROVISIONING" | "TRAINING";
export type TaskStatus = "NOT_REQUESTED" | "REQUIRED" | "SUBMITTED" | "PROCESSING" | "VERIFIED" | "UNVERIFIED" | "INCONCLUSIVE" | "REJECTED" | "EXPIRED" | "REVOKED" | "SUPERSEDED";
export interface ApplicationTask { taskKey: string; kind: TaskKind; status: TaskStatus; required?: boolean; evidenceRefs?: string[]; verificationSource?: "FIXTURE" | "SIMULATED" | "PRODUCTION" | "HUMAN"; dueAt?: string | null }
export interface ProviderApplication { applicationId: string; market: string; verticals: string[]; organizationType: string; operatingMode: string; status: string; verificationMode: string; tasks: ApplicationTask[]; createdAt: string; updatedAt: string }
export interface ActivationGate { gate: string; scope: { level: string; ref: string }; open: boolean; evaluatedAt: string; blockingReasons?: string[] }

/**
 * Flag. No catalogued key exists yet for the staff-app part of onboarding, so it is OFF unless the build sets EXPO_PUBLIC_KIORLY_ONBOARDING=on
 * or a product bootstrap carries `kiorex.staff_onboarding: true` (proposed key; any explicit false wins).
 */
export function onboardingEnabled(env: string | undefined, flags: (Record<string, boolean> | undefined)[]): boolean {
  if (flags.some((f) => f?.["kiorex.staff_onboarding"] === false)) return false;
  return env === "on" || flags.some((f) => f?.["kiorex.staff_onboarding"] === true);
}

/** What the person must do on a task (nothing for a task waiting on a person at Kiorly). */
export type TaskAction = "upload" | "wait" | "done" | "redo" | "none";
export function taskAction(t: ApplicationTask): TaskAction {
  if (t.status === "VERIFIED") return "done";
  if (t.status === "SUBMITTED" || t.status === "PROCESSING") return "wait";
  if (t.status === "REJECTED" || t.status === "EXPIRED" || t.status === "REVOKED" || t.status === "UNVERIFIED" || t.status === "INCONCLUSIVE") return capturable(t) ? "redo" : "none";
  if (t.status === "REQUIRED") return capturable(t) ? "upload" : "none";
  return "none";
}
/** Only document-like tasks are captured on the phone; KYC, payment, provisioning and training happen elsewhere. */
export const capturable = (t: Pick<ApplicationTask, "kind">) => t.kind === "DOCUMENT" || t.kind === "CREDENTIAL" || t.kind === "KYB" || t.kind === "AGREEMENT";
export const taskTone = (s: TaskStatus): "success" | "warning" | "danger" | "ocean" | "muted" =>
  s === "VERIFIED" ? "success" : s === "SUBMITTED" || s === "PROCESSING" ? "ocean" : s === "REQUIRED" ? "warning" : s === "REJECTED" || s === "EXPIRED" || s === "REVOKED" || s === "UNVERIFIED" ? "danger" : "muted";

/** To-do first (needs the person), then waiting, then done; required before optional; then by due date. */
export function sortTasks(tasks: ApplicationTask[]): ApplicationTask[] {
  const rank: Record<TaskAction, number> = { redo: 0, upload: 1, wait: 2, none: 3, done: 4 };
  return [...tasks].filter((t) => t.status !== "NOT_REQUESTED" && t.status !== "SUPERSEDED")
    .sort((a, b) => rank[taskAction(a)] - rank[taskAction(b)] || Number(b.required ?? false) - Number(a.required ?? false) || (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9") || a.taskKey.localeCompare(b.taskKey));
}
export function progress(tasks: ApplicationTask[]) {
  const live = tasks.filter((t) => t.status !== "NOT_REQUESTED" && t.status !== "SUPERSEDED" && (t.required ?? true));
  return { done: live.filter((t) => t.status === "VERIFIED").length, total: live.length, todo: live.filter((t) => ["upload", "redo"].includes(taskAction(t))).length };
}

/** Credential status for the professional: the CREDENTIAL tasks, with the strongest problem first. FIXTURE/SIMULATED never reads as verified. */
export type CredentialState = "verified" | "pending" | "action" | "problem" | "none";
export function credentialState(tasks: ApplicationTask[]): { state: CredentialState; verifiedBy?: string } {
  const c = tasks.filter((t) => t.kind === "CREDENTIAL" && t.status !== "NOT_REQUESTED" && t.status !== "SUPERSEDED");
  if (!c.length) return { state: "none" };
  if (c.some((t) => ["EXPIRED", "REVOKED", "REJECTED", "UNVERIFIED"].includes(t.status))) return { state: "problem" };
  if (c.some((t) => t.status === "REQUIRED" || t.status === "INCONCLUSIVE")) return { state: "action" };
  if (c.some((t) => t.status === "SUBMITTED" || t.status === "PROCESSING")) return { state: "pending" };
  const real = c.every((t) => t.status === "VERIFIED" && (t.verificationSource === "HUMAN" || t.verificationSource === "PRODUCTION"));
  return real ? { state: "verified" } : { state: "pending" };
}

// ------------------------------------------------------------------------------------------------ document capture quality
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // object-store cap (engines object-store rules)
export const MIN_LONG_SIDE = 1200;
export type QualityHint = "tooSmall" | "tooLarge" | "rotate" | "ok";
/** Checks a captured photo before upload. The server still sniffs the type, scans and caps the size. */
export function qualityHints(p: { width?: number; height?: number; bytes?: number | null }): QualityHint[] {
  const out: QualityHint[] = [];
  const w = p.width ?? 0, h = p.height ?? 0;
  if (Math.max(w, h) < MIN_LONG_SIDE) out.push("tooSmall");
  if (p.bytes != null && p.bytes > MAX_UPLOAD_BYTES) out.push("tooLarge");
  if (w > 0 && h > 0 && Math.max(w, h) / Math.min(w, h) > 2.2) out.push("rotate");
  return out.length ? out : ["ok"];
}
export const blocking = (h: QualityHint[]) => h.includes("tooLarge");

// ------------------------------------------------------------------------------------------------ Passport invitations
export interface Invitation { invitation_id: string; org_id: string; legal_name: string; role_hint: string; expires_at: string; invited_by_name?: string | null; credential_required?: { kind: string; taskKey?: string } | null }
/** An invitation that requires a credential can be accepted only after the credential document was captured (evidence reference). */
export const acceptBody = (inv: Invitation, evidenceRef: string | null) => (inv.credential_required ? (evidenceRef ? { credential_evidence_ref: evidenceRef } : null) : {});

const KNOWN = ["TASK_CLOSED", "UPLOAD_QUARANTINED", "FILE_TOO_LARGE", "UNSUPPORTED_TYPE", "INVITATION_NOT_FOUND", "INVITATION_USED", "INVITATION_REVOKED", "INVITATION_EXPIRED", "CREDENTIAL_REQUIRED", "FEATURE_DISABLED"] as const;
export function onboardingErrorKey(e: { status?: number; code?: string } | null | undefined): string {
  if (!e) return "common.failed";
  if (e.status === 0) return "onboarding.err.OFFLINE";
  if (e.code && (KNOWN as readonly string[]).includes(e.code)) return `onboarding.err.${e.code}`;
  if (e.status === 401) return "onboarding.err.SIGN_IN";
  if (e.status === 403) return "common.notAllowed";
  return "common.failed";
}
