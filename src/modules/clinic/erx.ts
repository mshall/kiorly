/** eRx lifecycle on the Clinic (`GET/POST /encounters/:id/prescription/state|cancel`): version history, cancel with a closed reason code. Pure logic; a cancel is a clinical act and is never queued offline. */
import { ApiError } from "@/api/errors";
import { errorCodeOf } from "./labOrders";

export const RX_CANCEL_CODES = ["ISSUED_IN_ERROR", "CLINICAL_CHANGE", "PATIENT_REQUEST", "SAFETY", "OTHER"] as const;
export type RxCancelCode = (typeof RX_CANCEL_CODES)[number];
export interface RxVersion { version: number; status: "ISSUED" | "SUPERSEDED" | "CANCELLED" | string; issuedAt: string; supersededAt: string | null; cancelledAt: string | null; cancelReason: string | null }
export interface RxState { awaitingResign: boolean; sentToPharmacy: boolean; versions: RxVersion[] }

/** The newest version decides: cancelled, awaiting re-sign after an amendment, or active. */
export function rxHeadline(s: RxState | undefined): "none" | "active" | "cancelled" | "awaitingResign" {
  if (!s || !s.versions.length) return "none";
  if (s.versions[0].status === "CANCELLED") return "cancelled";
  return s.awaitingResign ? "awaitingResign" : "active";
}
export const canCancelRx = (s: RxState | undefined, mayWrite: boolean) => mayWrite && rxHeadline(s) === "active";
export const rxCancelValid = (reason: string) => reason.trim().length >= 3 && reason.trim().length <= 500;
export const rxCancelBody = (reasonCode: RxCancelCode, reason: string) => ({ reasonCode, reason: reason.trim() });
export type RxCancelFailure = "offline" | "reasonRequired" | "notAllowed" | "notOwner" | "alreadyCancelled" | "unknown" | "other";
export function classifyRxCancelError(e: unknown): RxCancelFailure {
  if (!(e instanceof ApiError)) return "other";
  if (e.isNetwork) return "unknown";
  const c = errorCodeOf(e);
  if (c === "RX_CANCEL_REASON_REQUIRED" || c === "RX_CANCEL_REASON_CODE_INVALID") return "reasonRequired";
  if (e.status === 403) return /prescribing doctor|supervisor/i.test(e.message) ? "notOwner" : "notAllowed";
  if (e.status === 409) return "alreadyCancelled";
  return "other";
}
