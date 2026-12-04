import { ApiError } from "@/api/errors";

/** Owner screens on the phone (gap P09): stock levels and purchase-order approval. Pharmacy API decides everything; the app only shows it. */
export interface StockItem { drugId: string; brandName: string; brandNameAr?: string | null; strength?: string | null; onHand: number; reserved: number; sellable: number; blocked: number; nextExpiry: string | null; minQty: number | null; maxQty: number | null; low: boolean; controlledSchedule?: string | null }
export interface StockPage { total: number; items: StockItem[] }
export interface PoApprovalStatus { policyEnabled: boolean; total: string; required: number; approved: number; remaining: number; satisfied: boolean; approvals: { approverId: string; approvedAt: string }[] }

/** Query for `GET /inventory/stock` (the signed-in branch; the server resolves it). */
export const stockQuery = (q: string, lowOnly: boolean) => ({ pageSize: 200, q: q.trim() || undefined, lowOnly: lowOnly ? "true" : undefined });
export const stockTone = (i: Pick<StockItem, "low" | "sellable" | "blocked">): "danger" | "warning" | "success" => (i.sellable <= 0 ? "danger" : i.low ? "warning" : "success");

/** Approval progress words: the server's numbers, never recomputed. */
export function approvalView(s: PoApprovalStatus | undefined): { key: "notRequired" | "ready" | "needs"; n: number } {
  if (!s) return { key: "needs", n: 0 };
  if (!s.policyEnabled) return { key: "notRequired", n: 0 };
  return s.satisfied ? { key: "ready", n: 0 } : { key: "needs", n: s.remaining };
}

export const PO_APPROVE_ERRORS = ["REQUESTER_CANNOT_APPROVE", "ALREADY_APPROVED", "PO_NOT_DRAFT", "PO_APPROVAL_REQUIRED"] as const;
/** i18n key for an approval refusal (403 without a plan cause = the role cannot approve). */
export function approveErrorKey(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.isNetwork) return "pharmacy.offlineOnly";
    if (e.status === 403 && !e.isFeatureDisabled) return "wcStaff.ph.approveNotAllowed";
    if (e.isFeatureDisabled) return "wcStaff.ph.purchasingOff";
    if ((PO_APPROVE_ERRORS as readonly string[]).includes(e.code)) return `wcStaff.ph.err.${e.code}`;
  }
  return "common.failed";
}
