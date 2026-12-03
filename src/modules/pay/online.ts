/**
 * Kiorly Pay at the front desk (WS5): online payment links through the gateway for Radiology bookings and Dental invoices, read from each product's
 * own API (kiorly-radiology 0b2a9a6). Pure logic. A payment counts as PAID only when its status is SUCCEEDED or PARTIALLY_REFUNDED, and the status
 * changes only from the gateway's signed callback, never because someone opened the link. Writes are never queued offline. No provider name here.
 */
import { ApiError } from "@/api/errors";

export type PayProduct = "radiology" | "dental";
export interface OnlineRefund { refundId: string; amountMinor: number; status: string }
export interface OnlinePayment { intentId: string; purpose: "DEPOSIT" | "FULL" | "PARTIAL" | string; model?: "STANDALONE" | "MARKETPLACE" | string; amountMinor: number; currency: string; status: string; capturedMinor?: number; refundedMinor?: number; payUrl?: string | null; replayed?: boolean; refunds?: OnlineRefund[] }

/** Where a subject's payments live in each product API. */
export const paymentsPath = (product: PayProduct, subjectId: string) => (product === "radiology" ? `/bookings/${encodeURIComponent(subjectId)}/online-payments` : `/invoices/${encodeURIComponent(subjectId)}/online-payments`);
/** Radiology answers an array, Dental `{ payments }`. */
export const paymentsOf = (x: unknown): OnlinePayment[] => (Array.isArray(x) ? (x as OnlinePayment[]) : Array.isArray((x as { payments?: unknown })?.payments) ? ((x as { payments: OnlinePayment[] }).payments) : []);

export type PayUi = "paid" | "refunded" | "pending" | "failed";
export function payUi(status: string): PayUi {
  if (status === "SUCCEEDED" || status === "PARTIALLY_REFUNDED") return "paid";
  if (status === "REFUNDED") return "refunded";
  if (status === "FAILED" || status === "CANCELED" || status === "CANCELLED" || status === "EXPIRED") return "failed";
  return "pending"; // REQUIRES_*, PROCESSING, AUTHORIZED, UNKNOWN: wait for the signed callback
}
export const payTone = (u: PayUi): "success" | "muted" | "ocean" | "danger" => ({ paid: "success", refunded: "muted", pending: "ocean", failed: "danger" } as const)[u];
/** The open link to show as a QR: the newest payment still pending with a gateway URL. */
export const openLink = (ps: OnlinePayment[]) => ps.find((p) => payUi(p.status) === "pending" && !!p.payUrl && /^https:\/\//.test(p.payUrl)) ?? null;

/** Body for creating a link. Radiology: DEPOSIT or FULL. Dental: omit amount for the whole balance, or a smaller integer amount for a part payment. */
export function createBody(product: PayProduct, o: { purpose?: "DEPOSIT" | "FULL"; amountMinor?: number | null }) {
  return product === "radiology" ? { purpose: o.purpose ?? "FULL", channel: "pos" } : { ...(o.amountMinor && o.amountMinor > 0 ? { amountMinor: Math.round(o.amountMinor) } : {}), channel: "pos" };
}
/** Cash recording uses each product's existing route (unchanged by Kiorly Pay). */
export function cashRequest(product: PayProduct, subjectId: string, o: { amountMinor?: number; expectedRev?: number }) {
  return product === "radiology"
    ? { path: `/bookings/${encodeURIComponent(subjectId)}/pay`, body: { how: "CASH" } }
    : { path: `/invoices/${encodeURIComponent(subjectId)}/payments`, body: { amountMinor: o.amountMinor ?? 0, method: "CASH", expectedRev: o.expectedRev } };
}
/** Major-unit text typed at the desk ("150", "150.5") to integer minor units (2-decimal currencies), or null when invalid. */
export function parseAmount(text: string): number | null {
  const t = text.trim().replace(/,/g, "."); if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null;
  const [a, b = ""] = t.split("."); const v = Number(a) * 100 + Number((b + "00").slice(0, 2)); return v > 0 ? v : null;
}
export const PAY_REFUSALS = ["FEATURE_DISABLED", "ONLINE_PAY_NOT_CONFIGURED", "PAY_NOT_CONFIGURED", "PAY_UNAVAILABLE", "NOTHING_DUE", "OVERPAYMENT", "REFUND_EXCEEDS_PAID", "REFUND_TOO_LARGE", "USE_KIORLY_PAY", "VERSION_CONFLICT", "MARKETPLACE_PAYMENT_NOT_ENABLED"] as const;
export type PayFailure = "offline" | "unknown" | "forbidden" | (typeof PAY_REFUSALS)[number] | "generic";
export function classifyPayError(e: unknown): PayFailure {
  if (!(e instanceof ApiError)) return "generic";
  if (e.isNetwork) return "unknown";
  const d = (e.details ?? {}) as { code?: string; error?: string; errorCode?: string };
  const c = d.code ?? d.error ?? d.errorCode ?? e.code;
  if ((PAY_REFUSALS as readonly string[]).includes(c)) return c as PayFailure;
  if (typeof c === "string" && c.startsWith("PAY_")) return "PAY_UNAVAILABLE";
  if (e.status === 403) return "forbidden";
  return "generic";
}
/** Flags: Radiology says so on `GET /v1/me` (`kiorlyPay`), Dental in the bootstrap flags (`dental.kiorly_pay`). Missing = OFF. */
export const radiologyPayOn = (me: { kiorlyPay?: boolean } | undefined) => me?.kiorlyPay === true;
export const dentalPayOn = (flags: Record<string, boolean> | undefined) => flags?.["dental.kiorly_pay"] === true;
export const payKey = (subjectId: string, now = Date.now()) => `desk.${subjectId.replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 60)}.${now.toString(36)}`;
