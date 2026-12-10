/** Send a patient a registration link (Clinic API `/patients/registration/invites`). The server writes the message: clinic name and secure link only. Never queued offline. */
import { ApiError } from "@/api/errors";
import { errorCodeOf } from "./labOrders";

export const INVITE_CHANNELS = ["WHATSAPP", "SMS", "EMAIL"] as const;
export type InviteChannel = (typeof INVITE_CHANNELS)[number];
export const INVITE_HOURS = 48;

export interface InviteForm { clinicId: string; channel: InviteChannel; phone: string; email: string; locale: "ar" | "en" }
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export const inviteValid = (f: InviteForm) => !!f.clinicId && (f.channel === "EMAIL" ? emailOk(f.email.trim()) : f.phone.trim().length >= 5 && (!f.email.trim() || emailOk(f.email.trim())));
export const inviteBody = (f: InviteForm) => ({
  clinicId: f.clinicId, channel: f.channel, locale: f.locale, expiresInHours: INVITE_HOURS,
  ...(f.phone.trim() ? { phone: f.phone.trim() } : {}), ...(f.email.trim() ? { email: f.email.trim() } : {}),
});

export function inviteErrorKey(e: unknown): "unknown" | "featureOff" | "notAllowed" | "other" {
  if (!(e instanceof ApiError)) return "other";
  if (e.isNetwork) return "unknown";
  if (errorCodeOf(e) === "FEATURE_DISABLED") return "featureOff";
  return e.status === 403 ? "notAllowed" : "other";
}
