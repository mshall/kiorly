/**
 * Kiorly Dental as its own product in the staff app (own Dental API, bootstrap and sign-in), next to the Clinic-fronted chart screens.
 * The app lists what `/mobile/bootstrap` enables; every rule stays on the server. Read only: orders are created and sent on the web workspace.
 */
import type { Tile } from "@/modules/registry";

export const DENTAL_PRODUCT_TILES: Tile[] = [
  { key: "dental.workorders", product: "dental", route: "/dental/workorders", icon: "clipboard", quick: true },
];
export interface WorkOrderRow { id: string; state: string; overdue: boolean; remakes: number; vendorKind: string; dueAt: string; items: number }
export const WORK_ORDER_STATES = ["DRAFT", "SENT", "ACCEPTED_BY_VENDOR", "IN_PRODUCTION", "SHIPPED", "RECEIVED", "TRY_IN", "COMPLETED", "REMAKE_REQUESTED", "REJECTED_BY_VENDOR", "CANCELLED"] as const;
export const workOrderStateKnown = (s: string) => (WORK_ORDER_STATES as readonly string[]).includes(s);
/** Overdue first, then by due date. The server already marks overdue; the app never recomputes it from the phone's clock. */
export const sortWorkOrders = (rows: WorkOrderRow[]) => [...rows].sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.dueAt.localeCompare(b.dueAt));
