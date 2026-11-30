/**
 * Self-registration inbox (Clinic API `/registration/submissions`, patient identity engine ADR-097). Pure logic.
 * A request is matched only on staff request; accepting either links to ONE existing patient staff picked or creates a NEW one. Nothing is merged. Writes are never queued offline.
 */
import { ApiError } from "@/api/errors";
import { errorCodeOf } from "./labOrders";

export interface SubmissionFields { nameAr?: string; nameEn?: string; phone?: string; nationalId?: string; dob?: string; sex?: "male" | "female"; locality?: string; email?: string }
export interface Submission { id: string; clinicId: string; clinicNameEn?: string; clinicNameAr?: string; status: "PENDING_REVIEW" | "ACCEPTED" | "REJECTED" | "EXPIRED"; queueRef?: string | null; fields: SubmissionFields | null; createdAt: string; createdPatientId?: string | null; matchedPatientId?: string | null }
export interface MatchCandidate { patientId: string; mrn?: string; fullNameEn: string; fullNameAr: string | null; birthYear: number | null; sex?: string | null; nationalIdMasked?: string | null; phoneMasked?: string | null; outcome: string; score?: number; reasons: { attribute: string; result: string; similarity?: number }[] }
export interface MatchResult { outcome: string; sufficient: boolean; candidates: MatchCandidate[] }

/** Outcomes the matcher returns for a candidate, from "same person almost certainly" to "weak". The UI never auto-links: the order only decides the wording and the warning tone. */
export type MatchTone = "danger" | "warning" | "muted";
export const matchTone = (outcome: string): MatchTone => (/EXACT|STRONG|CERTAIN|HIGH/.test(outcome) ? "danger" : /POSSIBLE|PROBABLE|MEDIUM|REVIEW/.test(outcome) ? "warning" : "muted");

/** Splits "First Last Name" into a first and a last part for the create form; staff review and correct both. */
export function splitName(full: string | undefined): { first: string; last: string } {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { first: parts[0] ?? "", last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}
export interface CreateForm { firstNameEn: string; lastNameEn: string; firstNameAr: string; lastNameAr: string; gender: "M" | "F" | "UNKNOWN" }
export function createFormFrom(f: SubmissionFields | null): CreateForm {
  const en = splitName(f?.nameEn); const ar = splitName(f?.nameAr);
  return { firstNameEn: en.first || ar.first, lastNameEn: en.last || ar.last, firstNameAr: ar.first || en.first, lastNameAr: ar.last || en.last, gender: f?.sex === "male" ? "M" : f?.sex === "female" ? "F" : "UNKNOWN" };
}
export const createFormValid = (c: CreateForm) => [c.firstNameEn, c.lastNameEn, c.firstNameAr, c.lastNameAr].every((x) => x.trim().length >= 1 && x.trim().length <= 120);
/** The reviewed patient form: the registrant's own fields only, channel OTHER (the QR link is not a marketing channel the clinic can attribute). */
export const acceptCreateBody = (c: CreateForm, f: SubmissionFields | null, extra: { identityMismatchAcknowledged?: boolean; sharedPhoneConfirmed?: boolean } = {}) => ({
  mode: "create" as const,
  patient: { acquisitionChannel: "OTHER", firstNameEn: c.firstNameEn.trim(), lastNameEn: c.lastNameEn.trim(), firstNameAr: c.firstNameAr.trim(), lastNameAr: c.lastNameAr.trim(), gender: c.gender, phone: f?.phone ?? "",
    ...(f?.dob ? { dob: f.dob } : {}), ...(f?.nationalId ? { nationalId: f.nationalId } : {}), ...(f?.email ? { email: f.email } : {}), ...(extra.identityMismatchAcknowledged ? { identityMismatchAcknowledged: true } : {}), ...(extra.sharedPhoneConfirmed ? { sharedPhoneConfirmed: true } : {}) },
});
export const acceptLinkBody = (patientId: string) => ({ mode: "link" as const, patientId });

export type RegFailure = { kind: "offline" } | { kind: "unknown" } | { kind: "reviewed" } | { kind: "nationalId"; code: string } | { kind: "sharedPhone" } | { kind: "featureOff" } | { kind: "notAllowed" } | { kind: "other"; message: string };
export function classifyRegError(e: unknown): RegFailure {
  if (!(e instanceof ApiError)) return { kind: "other", message: (e as Error)?.message ?? "" };
  if (e.isNetwork) return { kind: "unknown" };
  const code = errorCodeOf(e);
  if (code === "SUBMISSION_NOT_PENDING") return { kind: "reviewed" };
  if (/^NATIONAL_ID_|IDENTITY_MISMATCH|DOB_MISMATCH|SEX_MISMATCH/.test(code)) return { kind: "nationalId", code };
  if (/SHARED_PHONE|PHONE_/.test(code) || (e.status === 409 && /phone/i.test(e.message))) return { kind: "sharedPhone" };
  if (code === "FEATURE_DISABLED") return { kind: "featureOff" };
  if (e.status === 403) return { kind: "notAllowed" };
  return { kind: "other", message: e.message };
}
