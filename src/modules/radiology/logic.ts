/**
 * Kiorly Radiology module for the staff app. Presentation only: every rule (who may see what, which exams are shown) is decided by the Radiology API;
 * the app lists what `/mobile/bootstrap` enables and reads the worklists and the day schedule. Nothing here is a diagnostic tool.
 */
import type { Tile } from "@/modules/registry";

export const RADIOLOGY_TILES: Tile[] = [
  { key: "radiology.schedule", product: "radiology", route: "/radiology/schedule", icon: "calendar", quick: true },
  { key: "radiology.technician", product: "radiology", route: "/radiology/technician", icon: "scan", quick: true },
  { key: "radiology.reporting", product: "radiology", route: "/radiology/reporting", icon: "file" },
];

export interface ScheduleRow { booking_id: string; modality: string; state: string; starts_at: string; ends_at: string; equipment_id: string; equipment_name: string }
export interface ExamRow { id?: string; report_id?: string; accession: string; modality: string; state: string }

/** Rows grouped per equipment, keeping the server's order (equipment name, then start). */
export function groupByEquipment(rows: ScheduleRow[]): { id: string; name: string; items: ScheduleRow[] }[] {
  const m = new Map<string, { id: string; name: string; items: ScheduleRow[] }>();
  for (const r of rows) { if (!m.has(r.equipment_id)) m.set(r.equipment_id, { id: r.equipment_id, name: r.equipment_name, items: [] }); m.get(r.equipment_id)!.items.push(r); }
  return [...m.values()];
}
export const todayIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const shiftDay = (iso: string, days: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
/** HH:MM in UTC, Western digits (the schedule API addresses the day in UTC). */
export const hhmm = (iso: string) => new Date(iso).toISOString().slice(11, 16);
export const KNOWN_STATES = ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW", "SCREENED", "SCHEDULED_ON_EQUIPMENT", "ACQUIRED", "IMAGES_RECEIVED", "DRAFT", "IN_REVIEW"] as const;
export const stateKnown = (s: string) => (KNOWN_STATES as readonly string[]).includes(s);
export type WorklistKind = "technician" | "radiologist";
