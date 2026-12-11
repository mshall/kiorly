/**
 * Kiorly Health Passport scan at the front desk (Clinic API `/patients/passport`). Pure logic.
 * Nothing is created or linked until staff confirm. The scanned text is sent once and never kept; writes are never queued offline.
 */
import { ApiError } from "@/api/errors";
import { errorCodeOf } from "./labOrders";
import type { MatchCandidate } from "./registrations";

export const PASSPORT_WORKFLOWS = ["registration", "check_in", "lookup"] as const;
export type PassportWorkflow = (typeof PASSPORT_WORKFLOWS)[number];

export interface PassportDraft { nameAr?: string; nameEn?: string; firstNameAr?: string; lastNameAr?: string; firstNameEn?: string; lastNameEn?: string; dob?: string; gender?: "M" | "F"; phone?: string; nationalIdLast4?: string }
export interface PassportMatch { outcome: string; candidates: MatchCandidate[]; refAlreadyLinked: boolean; refOutOfScope: boolean }
export type PassportView =
  | { approvalRef: string; status: "PENDING_PATIENT_APPROVAL"; pollAfterSeconds?: number }
  | { approvalRef: string; status: "RELEASED"; match: PassportMatch; draft: PassportDraft; missingForCreate: string[] }
  | { approvalRef: string; status: "CONFIRMED"; patientId?: string | null }
  | { approvalRef: string; status: "DECLINED" | "DENIED" | "EXPIRED" | "FAILED" | "REVOKED" };

export interface PassportForm { firstNameEn: string; lastNameEn: string; firstNameAr: string; lastNameAr: string; phone: string; gender: "M" | "F" | "" }
/** Only what the patient released is filled in. The Arabic and English names are never copied into each other. */
export const passportForm = (d: PassportDraft): PassportForm => ({ firstNameEn: d.firstNameEn ?? "", lastNameEn: d.lastNameEn ?? "", firstNameAr: d.firstNameAr ?? "", lastNameAr: d.lastNameAr ?? "", phone: d.phone ?? "", gender: d.gender ?? "" });
export const passportFormValid = (f: PassportForm) => [f.firstNameEn, f.lastNameEn, f.firstNameAr, f.lastNameAr, f.phone, f.gender].every((x) => x.trim().length > 0);
export const confirmCreateBody = (approvalRef: string, f: PassportForm) => ({
  approvalRef, action: "create" as const,
  overrides: { firstNameEn: f.firstNameEn.trim(), lastNameEn: f.lastNameEn.trim(), firstNameAr: f.firstNameAr.trim(), lastNameAr: f.lastNameAr.trim(), phone: f.phone.trim(), gender: f.gender as "M" | "F" },
});
export const confirmLinkBody = (approvalRef: string, patientId: string) => ({ approvalRef, action: "link" as const, patientId });

/** Server codes that have their own wording under `clinic.passportScan.err.*`. */
const KNOWN = [
  "PASSPORT_TOKEN_INVALID", "PASSPORT_TOKEN_EXPIRED", "PASSPORT_TOKEN_REPLAYED", "PASSPORT_TOKEN_REVOKED", "PASSPORT_WRONG_SCOPE", "PASSPORT_WRONG_PURPOSE", "PASSPORT_SUBJECT_UNAVAILABLE",
  "PASSPORT_GRANT_REQUIRED", "PARTNER_RATE_LIMITED", "PASSPORT_UNAVAILABLE", "PASSPORT_SCAN_ALREADY_CONFIRMED", "PASSPORT_SCAN_NOT_RELEASED", "PASSPORT_DRAFT_INCOMPLETE", "PASSPORT_REF_ALREADY_LINKED", "PATIENT_ALREADY_HAS_PASSPORT_LINK",
];
export function passportErrorKey(e: unknown): string {
  if (!(e instanceof ApiError)) return "other";
  if (e.isNetwork) return "unknown";
  const code = errorCodeOf(e);
  if (KNOWN.includes(code)) return code;
  return e.status === 403 ? "notAllowed" : "other";
}
