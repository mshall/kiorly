/** Dental billing summary for one patient (Dental API `GET /v1/invoices?patientRef=`, permission `dental.billing.view`). Read only on the phone; issuing, payments and refunds stay on the web. */
export interface InvoiceRow { id: string; number?: string | null; state: string; totalMinor: number; paidMinor: number; balanceMinor: number; invoice?: { currency?: string; issuedAt?: string | null; createdAt?: string } }
export function billingTotals(rows: InvoiceRow[]) {
  const live = rows.filter((r) => r.state !== "VOID" && r.state !== "DRAFT");
  return { invoiced: live.reduce((n, r) => n + (r.totalMinor || 0), 0), paid: live.reduce((n, r) => n + (r.paidMinor || 0), 0), balance: live.reduce((n, r) => n + (r.balanceMinor || 0), 0), drafts: rows.filter((r) => r.state === "DRAFT").length };
}
export const invoiceTone = (s: string): "success" | "warning" | "muted" | "ocean" => (s === "PAID" ? "success" : s === "PARTIALLY_PAID" || s === "UNPAID" ? "warning" : s === "VOID" || s === "DRAFT" ? "muted" : "ocean");
