/**
 * Electronic radiology referrals (Clinic API `/clinical/radiology-referrals`, contracts 1.19.0). Pure logic: status mapping, server-error classification, request bodies, write gate.
 * Fail closed like lab orders: a referral write is NEVER queued for later; offline = nothing sent, nothing stored. The patient reference (QR/token) is never shown or logged here.
 */
import { ApiError } from "@/api/errors";
import { errorCodeOf, canSendWrite, cancelValid, type Tone } from "./labOrders";

export { canSendWrite, cancelValid };
export const MODALITIES = ["XR", "US", "CT", "MR", "MG", "DX", "NM", "PT", "FL", "BMD", "OPG", "CBCT", "CEPH", "OTHER"] as const;
export type Modality = (typeof MODALITIES)[number];
export const RAD_PRIORITIES = ["ROUTINE", "URGENT", "STAT"] as const;
export type RadPriority = (typeof RAD_PRIORITIES)[number];
export const LATERALITIES = ["LEFT", "RIGHT", "BILATERAL", "NA"] as const;
export type Laterality = (typeof LATERALITIES)[number];
export const SUPERSEDE_REASONS = ["AMENDED", "MODALITY_CHANGED", "CORRECTED", "OTHER"] as const;
export const RAD_CANCEL_REASONS = ["ISSUED_IN_ERROR", "CLINICAL_CHANGE", "PATIENT_REQUEST", "DUPLICATE", "OTHER"] as const;
export type SupersedeReason = (typeof SUPERSEDE_REASONS)[number];
export type RadCancelReason = (typeof RAD_CANCEL_REASONS)[number];

export interface RadExam { code?: string | null; nameEn: string; nameAr?: string | null; bodyRegion?: string | null; laterality?: Laterality | null; contrast?: boolean | null }
export interface RadSnapshotLite { version: number; status: string; validUntil: string; expired: boolean; digestSha256?: string; trustLevel?: string; integrityOk?: boolean; supersedeReasonCode?: string | null; cancelReasonCode?: string | null }
export interface RadReferralRow {
  id: string; status: "DRAFT" | "ISSUED" | "CANCELLED" | string; version: number; modality: Modality | string; priority: RadPriority | string; clinicalInfo?: string | null; exams: RadExam[];
  preferredCentreName?: string | null; createdAt?: string; updatedAt?: string; snapshot?: RadSnapshotLite | null; snapshots?: RadSnapshotLite[];
}

/** The states the list shows: draft (not issued, nothing left the Clinic), issued, expired (issued but past its validity), amended (a newer version exists), cancelled. */
export type RadUiStatus = "draft" | "issued" | "expired" | "cancelled";
export function radUiStatus(r: Pick<RadReferralRow, "status" | "snapshot">): RadUiStatus {
  if (r.status === "CANCELLED") return "cancelled";
  if (r.status === "DRAFT") return "draft";
  return r.snapshot?.expired ? "expired" : "issued";
}
export const radStatusTone = (s: RadUiStatus): Tone => ({ draft: "muted", issued: "success", expired: "warning", cancelled: "muted" } as const)[s];

/** Actions the detail sheet offers; mirrors the server (draft edit/issue; issued amend/cancel; cancelled none). */
export function radActions(r: Pick<RadReferralRow, "status">, mayWrite: boolean) {
  const draft = r.status === "DRAFT"; const issued = r.status === "ISSUED";
  return { issue: mayWrite && draft, edit: mayWrite && draft, amend: mayWrite && issued, cancel: mayWrite && issued };
}

export type RadFailure =
  | { kind: "offline" } | { kind: "unknown" }
  | { kind: "notVerified"; reason?: string } | { kind: "duplicate"; duplicates: unknown[] }
  | { kind: "noConsent" } | { kind: "featureOff" } | { kind: "notAllowed" } | { kind: "cancelled" } | { kind: "notOwner" } | { kind: "notIssued" } | { kind: "sample" }
  | { kind: "other"; code: string; message: string };

export function classifyRadError(e: unknown): RadFailure {
  if (!(e instanceof ApiError)) return { kind: "other", code: "UNKNOWN", message: (e as Error)?.message ?? "" };
  if (e.isNetwork) return { kind: "unknown" };
  const code = errorCodeOf(e);
  const d = (e.details ?? {}) as { reason?: unknown; duplicates?: unknown };
  switch (code) {
    case "PRACTITIONER_NOT_VERIFIED": return { kind: "notVerified", reason: typeof d.reason === "string" ? d.reason : undefined };
    case "RADIOLOGY_REFERRAL_DUPLICATE": return { kind: "duplicate", duplicates: Array.isArray(d.duplicates) ? d.duplicates : [] };
    case "RADIOLOGY_REFERRAL_NO_CONSENT": return { kind: "noConsent" };
    case "RADIOLOGY_REFERRAL_CANCELLED": return { kind: "cancelled" };
    case "RADIOLOGY_REFERRAL_NOT_OWNER": return { kind: "notOwner" };
    case "RADIOLOGY_REFERRAL_NOT_ISSUED": case "RADIOLOGY_REFERRAL_NOT_DRAFT": return { kind: "notIssued" };
    case "RADIOLOGY_REFERRAL_SAMPLE": return { kind: "sample" };
    case "FEATURE_DISABLED": return { kind: "featureOff" };
    default: return e.status === 403 ? { kind: "notAllowed" } : { kind: "other", code, message: e.message };
  }
}

export interface RadForm { modality: Modality; priority: RadPriority; clinicalInfo: string; preferredCentreName: string; exams: RadExam[] }
export const emptyRadForm = (): RadForm => ({ modality: "XR", priority: "ROUTINE", clinicalInfo: "", preferredCentreName: "", exams: [] });
export const radFormFromRow = (r: RadReferralRow): RadForm => ({ modality: (MODALITIES as readonly string[]).includes(r.modality) ? (r.modality as Modality) : "OTHER", priority: (RAD_PRIORITIES as readonly string[]).includes(r.priority) ? (r.priority as RadPriority) : "ROUTINE", clinicalInfo: r.clinicalInfo ?? "", preferredCentreName: r.preferredCentreName ?? "", exams: (r.exams ?? []).map((e) => ({ ...e })) });
export const radFormValid = (f: RadForm) => f.exams.length >= 1 && f.exams.length <= 20 && f.clinicalInfo.length <= 500 && f.exams.every((e) => e.nameEn.trim().length >= 2 && e.nameEn.trim().length <= 200);
export const addExam = (list: RadExam[], name: string): RadExam[] => { const n = name.trim(); return n.length < 2 || list.length >= 20 || list.some((e) => e.nameEn.trim().toLowerCase() === n.toLowerCase()) ? list : [...list, { nameEn: n }]; };
export const removeExam = (list: RadExam[], i: number) => list.filter((_, n) => n !== i);
const examBody = (e: RadExam) => ({ nameEn: e.nameEn.trim(), ...(e.code ? { code: e.code } : {}), ...(e.nameAr?.trim() ? { nameAr: e.nameAr.trim() } : {}), ...(e.bodyRegion ? { bodyRegion: e.bodyRegion } : {}), ...(e.laterality ? { laterality: e.laterality } : {}), ...(typeof e.contrast === "boolean" ? { contrast: e.contrast } : {}) });
const fields = (f: RadForm) => ({ modality: f.modality, priority: f.priority, clinicalInfo: f.clinicalInfo.trim(), preferredCentreName: f.preferredCentreName.trim() || null, exams: f.exams.map(examBody) });
export const createRadBody = (f: RadForm, ids: { clinicId: string; patientId: string; encounterId?: string }) => ({ ...ids, ...fields(f), ...(f.clinicalInfo.trim() ? {} : { clinicalInfo: undefined }) });
export const updateRadBody = (f: RadForm) => fields(f);
export const amendRadBody = (f: RadForm, reasonCode: SupersedeReason, acknowledgeDuplicates = false) => ({ reasonCode, ...fields(f), ...(acknowledgeDuplicates ? { acknowledgeDuplicates: true } : {}) });
export const cancelRadBody = (reasonCode: RadCancelReason, reason: string) => ({ reasonCode, reason: reason.trim() });
export const issueRadBody = (acknowledgeDuplicates = false) => (acknowledgeDuplicates ? { acknowledgeDuplicates: true } : {});
