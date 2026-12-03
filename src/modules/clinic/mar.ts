/**
 * Nurse medication administration (Clinic API `/nurse/mar`, flag `nurse.mar`, launch-locked). The safety checks (doctor order, expiry, allergy,
 * duplicate, controlled witness) run on the server and are not flags; the app only words their refusal. Never queued offline.
 */
import { ApiError } from "@/api/errors";
import { errorCodeOf } from "./labOrders";

export interface OrderLine { medicineName: string; dose?: string; route?: string; frequency?: string; minIntervalMinutes?: number }
export interface DoctorOrder { id: string; patientId: string; source: string; prescriberName: string; orderedOn: string; expiresOn: string; controlled: boolean; lines: OrderLine[] | null; status: string }
export interface Administration { id: string; medicineName: string; dose: string; route: string; administeredAt: string; doctorOrderId: string | null }

/** Active and not past its end date (the server also checks this at the moment of recording). */
export const orderActive = (o: Pick<DoctorOrder, "status" | "expiresOn">, today = new Date().toISOString().slice(0, 10)) => o.status === "ACTIVE" && o.expiresOn >= today;
export const MAR_REFUSALS = ["DOCTOR_ORDER_REQUIRED", "ORDER_PATIENT_MISMATCH", "ORDER_REVOKED", "ORDER_EXPIRED", "MEDICINE_NOT_IN_ORDER", "CONTROLLED_REQUIRES_WITNESS", "ALLERGY_CONFLICT", "DUPLICATE_ADMINISTRATION", "VISIT_RECORD_LOCKED"] as const;
export type MarFailure = "offline" | "unknown" | "featureOff" | "notAllowed" | (typeof MAR_REFUSALS)[number] | "generic";
export function classifyMarError(e: unknown): MarFailure {
  if (!(e instanceof ApiError)) return "generic";
  if (e.isNetwork) return "unknown";
  const d = e.details as { code?: string } | undefined;
  const c = d?.code ?? errorCodeOf(e);
  if ((MAR_REFUSALS as readonly string[]).includes(c)) return c as MarFailure;
  if (c === "FEATURE_DISABLED") return "featureOff";
  if (e.status === 403) return "notAllowed";
  return "generic";
}
/** Only the DTO fields; a controlled line needs a named witness before the app sends anything. */
export function administrationBody(i: { patientId: string; order: DoctorOrder; line: OrderLine; appointmentId?: string; witnessName?: string }) {
  return { patientId: i.patientId, doctorOrderId: i.order.id, ...(i.appointmentId ? { visitAppointmentId: i.appointmentId } : {}), medicineName: i.line.medicineName, dose: i.line.dose ?? "", route: i.line.route ?? "", ...(i.order.controlled && i.witnessName?.trim() ? { witnessName: i.witnessName.trim() } : {}) };
}
export const canRecord = (order: DoctorOrder, line: OrderLine, witnessName: string) => !!line.dose?.trim() && !!line.route?.trim() && (!order.controlled || witnessName.trim().length >= 2);
