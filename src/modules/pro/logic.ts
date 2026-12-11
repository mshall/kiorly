/** Action Center lifecycle, as the platform enforces it (it stays authoritative and refuses anything else). */
export const ACTION_NEXT: Record<string, string[]> = {
  DETECTED: ["UNDER_REVIEW", "ASSIGNED", "DISMISSED"], UNDER_REVIEW: ["ASSIGNED", "APPROVAL_REQUIRED", "DISMISSED"], ASSIGNED: ["APPROVAL_REQUIRED", "IN_PROGRESS", "DISMISSED"],
  APPROVAL_REQUIRED: ["APPROVED", "DISMISSED", "UNDER_REVIEW"], APPROVED: ["IN_PROGRESS", "DISMISSED"], IN_PROGRESS: ["COMPLETED", "DISMISSED"],
  COMPLETED: ["VERIFIED", "REOPENED"], VERIFIED: ["REOPENED"], DISMISSED: ["REOPENED"], REOPENED: ["UNDER_REVIEW", "ASSIGNED", "APPROVAL_REQUIRED"],
};
export const DRIVER_STEPS = ["EN_ROUTE", "ON_BOARD", "COMPLETED"] as const;
/** The next driver step for a task, or null when it is finished or cancelled. */
export const nextDriverStep = (status: string): (typeof DRIVER_STEPS)[number] | null => {
  if (status === "COMPLETED" || status === "CANCELLED") return null;
  return DRIVER_STEPS[DRIVER_STEPS.indexOf(status as (typeof DRIVER_STEPS)[number]) + 1] ?? null;
};
/** "YYYY-MM-DD HH:mm" in the device's time zone to ISO; null when it is not a real time. */
export const parseWhen = (v: string): string | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const at = new Date(y, mo - 1, d, h, mi);
  return at.getMonth() === mo - 1 && at.getDate() === d && h < 24 && mi < 60 ? at.toISOString() : null;
};
export const TWIN_FIELDS = ["casesPerMonth", "avgRevenue", "avgHotel", "avgTransport", "avgOther", "coordinators", "perCoordinator", "coordinatorCost"] as const;
export const TWIN_CHANGES = ["demandChange", "priceChange", "hotelChange", "transportChange", "coordinatorChange"] as const;
/** Builds the simulation request from text fields (money in major units, changes in percent); null when a field is not a whole number. */
export function twinBody(currency: string, f: Record<string, string>) {
  const n = (k: string, allowNegative = false) => { const v = (f[k] ?? "").trim() || (allowNegative ? "0" : ""); return (allowNegative ? /^-?\d+$/ : /^\d+$/).test(v) ? Number(v) : NaN; };
  const base = TWIN_FIELDS.map((k) => n(k)); const change = TWIN_CHANGES.map((k) => n(k, true));
  if (!/^[A-Z]{3}$/.test(currency) || [...base, ...change].some(Number.isNaN)) return null;
  const [casesPerMonth, rev, hotel, transport, other, coordinators, perCoordinator, cost] = base;
  const [demand, price, hotelPct, transportPct, people] = change;
  return {
    baseline: { currency, casesPerMonth, avgRevenueMinor: rev * 100, avgHotelCostMinor: hotel * 100, avgTransportCostMinor: transport * 100, avgOtherVariableCostMinor: other * 100, coordinators, casesPerCoordinator: perCoordinator, coordinatorMonthlyCostMinor: cost * 100 },
    change: { casesDeltaBps: demand * 100, priceDeltaBps: price * 100, hotelCostDeltaBps: hotelPct * 100, transportCostDeltaBps: transportPct * 100, coordinatorsDelta: people },
  };
}
