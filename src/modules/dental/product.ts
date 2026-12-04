/**
 * Kiorly Dental as its own product in the staff app (own Dental API, bootstrap and sign-in), next to the Clinic-fronted chart screens.
 * The app lists what `/mobile/bootstrap` enables; every rule stays on the server. Working screens: schedule, patients (odontogram, gums, plans, notes), recalls, sterilization, lab work orders.
 */
import type { Tile } from "@/modules/registry";

export const DENTAL_PRODUCT_TILES: Tile[] = [
  { key: "dental.schedule", product: "dental", route: "/dental/schedule", icon: "calendar", quick: true },
  { key: "dental.patients", product: "dental", route: "/dental/patients", icon: "users", quick: true },
  { key: "dental.recalls", product: "dental", route: "/dental/recalls", icon: "clock" },
  { key: "dental.sterilization", product: "dental", route: "/dental/sterilization", icon: "shield", quick: true },
  { key: "dental.workorders", product: "dental", route: "/dental/workorders", icon: "clipboard" },
];
/** Front-desk tiles (gap D07). The Dental bootstrap has no module key for them yet; they show next to `dental.patients` when the person's permissions allow. */
export const DENTAL_DESK_TILES: Tile[] = [
  { key: "dental.register", product: "dental", route: "/dental/register", icon: "plus" },
  { key: "dental.forms", product: "dental", route: "/dental/forms", icon: "file" },
];
export function dentalDeskTiles(on: ReadonlySet<string>, perms: readonly string[]): string[] {
  if (!on.has("dental.patients")) return [];
  const out: string[] = [];
  if (["dental.front_desk", "dental.chart", "dental.plan", "dental.admin"].some((p) => perms.includes(p))) out.push("dental.register");
  if (perms.includes("dental.consent.manage") || perms.includes("dental.admin")) out.push("dental.forms");
  return out;
}
export interface WorkOrderRow { id: string; state: string; overdue: boolean; remakes: number; vendorKind: string; dueAt: string; items: number }
export const WORK_ORDER_STATES = ["DRAFT", "SENT", "ACCEPTED_BY_VENDOR", "IN_PRODUCTION", "SHIPPED", "RECEIVED", "TRY_IN", "COMPLETED", "REMAKE_REQUESTED", "REJECTED_BY_VENDOR", "CANCELLED"] as const;
export const workOrderStateKnown = (s: string) => (WORK_ORDER_STATES as readonly string[]).includes(s);
/** Overdue first, then by due date. The server already marks overdue; the app never recomputes it from the phone's clock. */
export const sortWorkOrders = (rows: WorkOrderRow[]) => [...rows].sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.dueAt.localeCompare(b.dueAt));
