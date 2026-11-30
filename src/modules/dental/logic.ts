/**
 * Kiorly Dental module (ADR-095): visibility gate, tooth numbering and the sterilization-pack status mapping.
 * The app talks to product APIs only; nothing here is imported from the dental engine (`kiorly-radiology/packages/dental-domain`),
 * the numbering tables below are a display-side copy covered by tests (FDI 36 = Universal 19 = Palmer LL6).
 */
import type { Bootstrap } from "@/api/types";
import type { Tile } from "@/modules/registry";

export const DENTAL_FLAG = "dental.staff_app";
export const DENTAL_CHARTING_FLAG = "dental.enabled";
export const DENTAL_ENTITLEMENT = "dental.access";
export const DENTAL_ROLES = ["DENTIST", "DENTAL_ASSISTANT"] as const;

type Gate = Partial<Pick<Bootstrap, "flags" | "entitlements">> & { user?: Pick<Bootstrap["user"], "role" | "roles"> };

/**
 * The Dental module is visible only when ALL hold: the resolved flag `dental.staff_app` is true (absent = OFF), the org has the `dental.access` entitlement,
 * and the user is a dentist or dental assistant. The sterilization check is a safety control (ADR-025): once the module is visible it is always offered.
 */
export function dentalVisible(b: Gate | null | undefined): boolean {
  if (!b || b.flags?.[DENTAL_FLAG] !== true) return false;
  if (!b.entitlements?.includes(DENTAL_ENTITLEMENT)) return false;
  const roles = new Set([b.user?.role, ...(b.user?.roles ?? [])].filter(Boolean) as string[]);
  return DENTAL_ROLES.some((r) => roles.has(r));
}
/** Chairs and the odontogram are clinical read screens: they additionally need the dental charting flag. Sterilization never does. */
export const dentalChartingVisible = (b: Gate | null | undefined) => dentalVisible(b) && b?.flags?.[DENTAL_CHARTING_FLAG] === true;

export const DENTAL_TILES: Tile[] = [
  { key: "dental.chairs", product: "clinic", route: "/dental/chairs", icon: "calendar", quick: true },
  { key: "dental.odontogram", product: "clinic", route: "/dental/odontogram", icon: "stethoscope" },
  { key: "dental.sterilization", product: "clinic", route: "/dental/sterilization", icon: "shield", quick: true },
];
export function dentalTilesFor(b: Gate | null | undefined): Tile[] {
  if (!dentalVisible(b)) return [];
  const charting = dentalChartingVisible(b);
  return DENTAL_TILES.filter((t) => t.key === "dental.sterilization" || charting);
}

// ---- Tooth numbering (FDI canonical; Universal and Palmer are display formats) ----
export type Numbering = "FDI" | "UNIVERSAL" | "PALMER";
export const NUMBERINGS: readonly Numbering[] = ["FDI", "UNIVERSAL", "PALMER"];
export type Dentition = "PERMANENT" | "PRIMARY" | "MIXED";

export interface ToothInfo { fdi: number; primary: boolean; quadrant: number; position: number; arch: "UPPER" | "LOWER"; side: "RIGHT" | "LEFT" }
export function toothInfo(fdi: number): ToothInfo | null {
  if (!Number.isInteger(fdi)) return null;
  const q = Math.floor(fdi / 10); const p = fdi % 10; const primary = q >= 5 && q <= 8;
  if (q < 1 || q > 8 || p < 1 || p > (primary ? 5 : 8)) return null;
  const qq = primary ? q - 4 : q;
  return { fdi, primary, quadrant: q, position: p, arch: qq <= 2 ? "UPPER" : "LOWER", side: qq === 1 || qq === 4 ? "RIGHT" : "LEFT" };
}
const LETTERS = "ABCDEFGHIJKLMNOPQRST";
export function fdiToUniversal(fdi: number): string {
  const t = toothInfo(fdi); if (!t) return String(fdi); const p = t.position;
  if (!t.primary) return String([0, 9 - p, 8 + p, 25 - p, 24 + p][t.quadrant]);
  return LETTERS[[0, 0, 0, 0, 0, 5 - p, 4 + p, 15 - p, 14 + p][t.quadrant]] as string;
}
const QUAD = ["", "UR", "UL", "LL", "LR"] as const;
export function fdiToPalmer(fdi: number): string {
  const t = toothInfo(fdi); if (!t) return String(fdi);
  return `${QUAD[t.primary ? t.quadrant - 4 : t.quadrant]}${t.primary ? "ABCDE"[t.position - 1] : t.position}`;
}
export const formatTooth = (fdi: number, n: Numbering) => (n === "FDI" ? String(fdi) : n === "UNIVERSAL" ? fdiToUniversal(fdi) : fdiToPalmer(fdi));

const range = (a: number, b: number) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => (a <= b ? a + i : a - i));
/** Chart rows as the dentist sees the patient: upper arch right to left of the chart, lower arch likewise (viewer's left = patient's right). */
export const ARCH_ROWS = {
  permanent: { upper: [...range(18, 11), ...range(21, 28)], lower: [...range(48, 41), ...range(31, 38)] },
  primary: { upper: [...range(55, 51), ...range(61, 65)], lower: [...range(85, 81), ...range(71, 75)] },
} as const;
export const rowsFor = (d: Dentition) => [
  ...(d !== "PRIMARY" ? [{ id: "permanent", ...ARCH_ROWS.permanent }] : []),
  ...(d !== "PERMANENT" ? [{ id: "primary", ...ARCH_ROWS.primary }] : []),
];

/** Short on-tooth label for a condition (never colour alone). Unknown server codes show a generic mark. */
export const CONDITION_CODES = ["CARIES", "RESTORATION", "SEALANT", "FRACTURE", "WEAR", "CROWN", "VENEER", "ROOT_CANAL_TREATED", "IMPLANT", "PONTIC", "MISSING", "UNERUPTED", "PARTIALLY_ERUPTED", "IMPACTED", "RETAINED_ROOT", "PERIAPICAL_LESION", "DISCOLORATION"] as const;
export const conditionKnown = (c: string) => (CONDITION_CODES as readonly string[]).includes(c);
export type BadgeTone = "danger" | "warning" | "ocean" | "muted" | "success";
export const conditionTone = (c: string): BadgeTone =>
  ["CARIES", "FRACTURE", "PERIAPICAL_LESION", "RETAINED_ROOT"].includes(c) ? "danger" : ["MISSING", "IMPACTED", "UNERUPTED", "PARTIALLY_ERUPTED"].includes(c) ? "muted" : ["WEAR", "DISCOLORATION"].includes(c) ? "warning" : "ocean";

// ---- Sterilization pack check ----
/** Status strings the server returns. Only RELEASED allows use; anything else (including an unknown value) is a refusal. */
export const PACK_STATUSES = ["RELEASED", "QUARANTINED", "FAILED", "EXPIRED", "ALREADY_USED"] as const;
export type PackStatus = (typeof PACK_STATUSES)[number];
export interface PackCheck { packId: string; status: string; label?: string; reasons?: string[]; expiresAt?: string | null; usedAt?: string | null }
/** Normalises `already used` spellings; unknown stays unknown and is treated as NOT usable. */
export function packStatusOf(raw: unknown): PackStatus | "UNKNOWN" {
  const s = typeof raw === "string" ? raw.trim().toUpperCase().replace(/[\s-]+/g, "_") : "";
  if (s === "USED") return "ALREADY_USED";
  return (PACK_STATUSES as readonly string[]).includes(s) ? (s as PackStatus) : "UNKNOWN";
}
export const packUsable = (c: Pick<PackCheck, "status"> | null | undefined) => !!c && packStatusOf(c.status) === "RELEASED";
export const packPath = (id: string) => `/dental/sterilization/packs/${encodeURIComponent(id.trim())}/check`;
