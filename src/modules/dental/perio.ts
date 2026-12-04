/**
 * Six-site periodontal chart on the phone (gap D06). Mirrors the Dental domain rules (packages/dental-domain/src/perio.ts) for instant feedback;
 * the Dental API validates again and computes every summary and comparison (thresholds from the practice configuration). Never a stage or grade.
 */
export type PerioSite = "DB" | "B" | "MB" | "DL" | "L" | "ML";
export const FACIAL: readonly PerioSite[] = ["DB", "B", "MB"];
export const ORAL: readonly PerioSite[] = ["DL", "L", "ML"];
export const PERIO_SITES: readonly PerioSite[] = [...FACIAL, ...ORAL];
export interface SiteMeasure { pdMm: number; recessionMm: number; bop: boolean; plaque?: boolean; suppuration?: boolean }
export interface PerioTooth { sites: Partial<Record<PerioSite, SiteMeasure>>; mobility?: 0 | 1 | 2 | 3; furcation?: 0 | 1 | 2 | 3; implant?: boolean }
export interface PerioChart { id: string; chartId: string; version: number; status: "DRAFT" | "SIGNED"; findings: Record<string, PerioTooth[]>; rev: number; signedAt?: string | null }
export interface PerioListRow { id: string; version: number; status: string; takenAt?: string }
export interface SiteChange { site: string; pdFrom: number; pdTo: number; calFrom: number; calTo: number }
export interface PerioCompare { worsened: SiteChange[]; improved: SiteChange[]; changedTeeth: number }

/** Furcation is charted on molars and upper first premolars only (FDI position 6-8, or 4 on an upper tooth; primary molars 4-5). */
export function hasFurcation(fdi: number): boolean {
  const q = Math.floor(fdi / 10), p = fdi % 10;
  if (q >= 5) return p >= 4;
  return p >= 6 || (p === 4 && (q === 1 || q === 2));
}
export const isUpper = (fdi: number) => [1, 2, 5, 6].includes(Math.floor(fdi / 10));

/** The tooth as charted, or an empty one. */
export const toothOf = (c: Pick<PerioChart, "findings"> | null | undefined, fdi: number): PerioTooth => c?.findings?.[String(fdi)]?.[0] ?? { sites: {} };
export const blankSite = (): SiteMeasure => ({ pdMm: 0, recessionMm: 0, bop: false, plaque: false });

export function validateTooth(fdi: number, t: PerioTooth): string[] {
  const out: string[] = [];
  for (const [k, m] of Object.entries(t.sites)) {
    if (!m) continue;
    if (!Number.isInteger(m.pdMm) || m.pdMm < 0 || m.pdMm > 15) out.push(`${k}:pd`);
    if (!Number.isInteger(m.recessionMm) || m.recessionMm < -10 || m.recessionMm > 15) out.push(`${k}:rec`);
    if (Number.isInteger(m.pdMm) && Number.isInteger(m.recessionMm) && m.pdMm + m.recessionMm < 0) out.push(`${k}:cal`);
  }
  if (t.mobility !== undefined && ![0, 1, 2, 3].includes(t.mobility)) out.push("mobility");
  if (t.furcation !== undefined && t.furcation > 0 && !hasFurcation(fdi)) out.push("furcation");
  return out;
}

/** Number tapped on a site stepper, clamped to the domain range. */
export const clampPd = (n: number) => Math.max(0, Math.min(15, Math.round(n)));
export const clampRec = (n: number) => Math.max(-10, Math.min(15, Math.round(n)));
export const cal = (m: SiteMeasure) => m.pdMm + m.recessionMm;

/** Tone of one site for the grid (never colour alone: the number is always shown). Limits from the server config when known. */
export function siteTone(m: SiteMeasure | undefined, th = { pocketFlagMm: 4, deepPocketMm: 6 }): "muted" | "success" | "warning" | "danger" {
  if (!m) return "muted";
  if (m.pdMm >= th.deepPocketMm) return "danger";
  if (m.pdMm >= th.pocketFlagMm || m.bop) return "warning";
  return "success";
}
export const sitesMeasured = (t: PerioTooth) => PERIO_SITES.filter((s) => t.sites[s]).length;

/** The earlier chart to compare with: the newest SIGNED chart older than the current one. */
export function previousChart(rows: PerioListRow[], currentId: string): PerioListRow | null {
  const cur = rows.find((r) => r.id === currentId); if (!cur) return null;
  return [...rows].filter((r) => r.id !== currentId && r.version < cur.version && r.status === "SIGNED").sort((a, b) => b.version - a.version)[0] ?? null;
}
/** Comparison rows sorted by the size of the change (worst first), for the chart and the list. */
export function changeBars(c: PerioCompare, limit = 12): { site: string; delta: number; kind: "worse" | "better" }[] {
  const rows = [...c.worsened.map((x) => ({ site: x.site, delta: Math.max(x.pdTo - x.pdFrom, x.calTo - x.calFrom), kind: "worse" as const })), ...c.improved.map((x) => ({ site: x.site, delta: Math.min(x.pdTo - x.pdFrom, x.calTo - x.calFrom), kind: "better" as const }))];
  return rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, limit);
}

/** `GET /v1/patients/:ref/perio-trend`: depth per site over the last four charts (oldest first; null = not measured that time). */
export interface PerioTrend { charts: { id: string; version: number; status: string; takenAt?: string }[]; sites: Record<string, (number | null)[]>; worsenedBy2mm: string[] }
/** Sites to show: the server's "worse by 2 mm or more" first, then the deepest latest readings; at most `limit`. */
export function trendRows(tr: PerioTrend | undefined, limit = 10): { site: string; values: (number | null)[]; worse: boolean }[] {
  if (!tr || tr.charts.length < 2) return [];
  const worse = new Set(tr.worsenedBy2mm);
  const last = (v: (number | null)[]) => [...v].reverse().find((x) => x !== null) ?? -1;
  return Object.entries(tr.sites).filter(([, v]) => v.filter((x) => x !== null).length >= 2)
    .sort(([a, va], [b, vb]) => Number(worse.has(b)) - Number(worse.has(a)) || last(vb) - last(va) || a.localeCompare(b))
    .slice(0, limit).map(([site, values]) => ({ site, values, worse: worse.has(site) }));
}
