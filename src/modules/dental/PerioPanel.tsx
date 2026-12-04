import { useState } from "react";
import { Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Button, Card, Checkbox, Chip, Row, Sheet, T } from "@/components/ui";
import { KV, QueryView } from "@/components/kit";
import { useRead } from "@/hooks/useRead";
import { ApiError } from "@/api/errors";
import { radius, useTheme } from "@/theme";
import { ARCH_ROWS } from "@/modules/dental/logic";
import { post, put } from "@/modules/dental/work";
import { Confirm, OfflineNote, toothName, useDental, useWrite } from "@/modules/dental/shared";
import type { PanelCtx } from "@/modules/dental/panels";
import { FACIAL, ORAL, blankSite, changeBars, clampPd, clampRec, hasFurcation, isUpper, previousChart, siteTone, trendRows, type PerioTrend, sitesMeasured, toothOf, validateTooth, type PerioChart, type PerioCompare, type PerioListRow, type PerioSite, type PerioTooth, type SiteMeasure } from "@/modules/dental/perio";

interface Summary { sitesMeasured: number; bopPercent: number; plaquePercent: number | null; meanPdMm: number; meanCalMm?: number; sitesAtOrAboveDeep: number; teethWithMobility?: number; teethWithFurcation?: number }
const ORDER = [...ARCH_ROWS.permanent.upper, ...ARCH_ROWS.permanent.lower];

/** Gum chart on the phone (gap D06): the full six-site grid with bleeding and plaque, mobility and furcation, signing, and the change since the last signed exam. */
export function PerioPanel({ ref, summary, reload }: PanelCtx) {
  const { t } = useTranslation(); const { colors } = useTheme(); const d = useDental(); const w = useWrite();
  const id = summary.latestPerio?.id;
  const chart = useRead<PerioChart>("dental", `/perio/${id}`, { enabled: !!id });
  const sum = useRead<Summary>("dental", `/perio/${id}/summary`, { enabled: !!id });
  const [sel, setSel] = useState<number | null>(null); const [signing, setSigning] = useState(false);
  const canChart = d.can("dental.chart");
  const start = async () => { if (await w.run(() => post("/perio", { perioId: `perio-${Date.now().toString(36)}`, patientRef: ref }))) reload(); };
  if (!id) return <View style={{ gap: 12 }}><T weight="semibold">{t("dental.w.gums.none")}</T><T muted>{t("wcStaff.perio.noneHint")}</T>{canChart ? <Button title={t("wcStaff.perio.start")} testID="perio-start" loading={w.busy} onPress={start} /> : null}</View>;
  const c = chart.data; const draft = c?.status === "DRAFT" && canChart;
  const refetch = () => { void chart.refetch(); void sum.refetch(); };
  return <View style={{ gap: 12 }}>
    <OfflineNote online={w.online} />
    <QueryView q={sum}>{(s) => <Card style={{ gap: 6 }} testID="perio-summary">
      <KV k={t("dental.w.gums.sites")} v={s.sitesMeasured} /><KV k={t("dental.w.gums.bop")} v={`${s.bopPercent}%`} />
      {s.plaquePercent != null ? <KV k={t("wcStaff.perio.plaque")} v={`${s.plaquePercent}%`} /> : null}
      <KV k={t("dental.w.gums.meanPd")} v={`${s.meanPdMm} mm`} />{s.meanCalMm != null ? <KV k={t("wcStaff.perio.meanCal")} v={`${s.meanCalMm} mm`} /> : null}
      <KV k={t("dental.w.gums.deep")} v={s.sitesAtOrAboveDeep} /><T variant="caption" muted>{t("dental.w.gums.noStaging")}</T>
    </Card>}</QueryView>
    {c ? <>
      <Row style={{ flexWrap: "wrap" }}><Badge tone={c.status === "SIGNED" ? "success" : "warning"} label={c.status === "SIGNED" ? t("dental.w.chart.signed") : t("dental.w.chart.draft")} /><Badge tone="muted" label={t("dental.w.chart.version", { n: c.version })} /></Row>
      <T variant="caption" muted>{t("wcStaff.perio.gridHint")}</T>
      {(["upper", "lower"] as const).map((arch) => <View key={arch} style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }} testID={`perio-${arch}`}>
        {ARCH_ROWS.permanent[arch].map((fdi) => { const tt = toothOf(c, fdi); const n = sitesMeasured(tt); const max = Math.max(0, ...Object.values(tt.sites).map((m) => m?.pdMm ?? 0)); const tone = n ? siteTone({ pdMm: max, recessionMm: 0, bop: Object.values(tt.sites).some((m) => m?.bop) }) : "muted";
          return <Pressable key={fdi} testID={`perio-tooth-${fdi}`} accessibilityRole="button" accessibilityLabel={t("wcStaff.perio.toothA11y", { tooth: fdi, name: toothName(t, fdi), n, max })} onPress={() => setSel(fdi)}
            style={{ width: 40, minHeight: 52, borderRadius: radius, borderWidth: 1, borderColor: tone === "danger" ? colors.danger : tone === "warning" ? colors.warning : colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.raised }}>
            <T variant="small" weight="semibold" forceLatin>{fdi}</T><T variant="caption" muted forceLatin>{n ? `${max}` : "·"}</T>
          </Pressable>; })}
      </View>)}
      {draft && d.can("dental.sign") ? <Button title={t("wcStaff.perio.sign")} variant="secondary" testID="perio-sign" onPress={() => setSigning(true)} /> : null}
      {c.status === "SIGNED" && canChart ? <Button title={t("wcStaff.perio.newExam")} variant="secondary" testID="perio-new" loading={w.busy} onPress={start} /> : null}
      <Confirm visible={signing} title={t("wcStaff.perio.signTitle")} body={t("wcStaff.perio.signBody")} confirm={t("wcStaff.perio.sign")} busy={w.busy} testID="perio-sign-sheet" onClose={() => setSigning(false)}
        onConfirm={async () => { if (await w.run(() => post(`/perio/${c.id}/sign`, { expectedRev: c.rev }), t("dental.w.chart.signed"))) { setSigning(false); refetch(); reload(); } }} />
      <ToothEditor chart={c} fdi={sel} editable={draft} onClose={() => setSel(null)} onSaved={(next) => { refetch(); setSel(next); }} />
      <ComparePanel patientRef={ref} currentId={c.id} />
      <TrendPanel patientRef={ref} />
    </> : null}
  </View>;
}

function Stepper({ label, value, onChange, testID }: { label: string; value: number; onChange: (n: number) => void; testID: string }) {
  return <View style={{ alignItems: "center", gap: 2 }}>
    <T variant="caption" muted>{label}</T>
    <Row gap={2}>
      <Button small variant="secondary" title="−" onPress={() => onChange(value - 1)} testID={`${testID}-dec`} accessibilityLabel={`${label} −1`} />
      <T weight="semibold" forceLatin testID={`${testID}-val`} style={{ minWidth: 22, textAlign: "center" }}>{value}</T>
      <Button small variant="secondary" title="+" onPress={() => onChange(value + 1)} testID={`${testID}-inc`} accessibilityLabel={`${label} +1`} />
    </Row>
  </View>;
}

function ToothEditor({ chart, fdi, editable, onClose, onSaved }: { chart: PerioChart; fdi: number | null; editable: boolean; onClose: () => void; onSaved: (next: number | null) => void }) {
  const { t } = useTranslation(); const w = useWrite();
  const [draft, setDraft] = useState<PerioTooth | null>(null); const [forTooth, setForTooth] = useState<number | null>(null); const [bad, setBad] = useState<string[]>([]);
  if (fdi !== forTooth) { setForTooth(fdi); setDraft(fdi ? JSON.parse(JSON.stringify(toothOf(chart, fdi))) as PerioTooth : null); setBad([]); }
  if (!fdi || !draft) return null;
  const site = (s: PerioSite): SiteMeasure => draft.sites[s] ?? blankSite();
  const setSite = (s: PerioSite, m: Partial<SiteMeasure>) => setDraft((x) => (x ? { ...x, sites: { ...x.sites, [s]: { ...site(s), ...m } } } : x));
  const next = ORDER[ORDER.indexOf(fdi) + 1] ?? null;
  const save = async (go: number | null) => {
    const v = validateTooth(fdi, draft); setBad(v); if (v.length) return;
    if (await w.run(() => put(`/perio/${chart.id}/teeth/${fdi}`, { measures: draft, expectedRev: chart.rev }), t("dental.w.saved"))) onSaved(go);
  };
  const group = (sites: readonly PerioSite[], title: string) => <Card style={{ gap: 8 }}>
    <T weight="semibold">{title}</T>
    <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>{sites.map((s) => <View key={s} style={{ gap: 6, alignItems: "center", flex: 1 }} testID={`site-${s}`}>
      <T variant="small" weight="semibold" forceLatin>{s}</T>
      <Stepper label={t("wcStaff.perio.pd")} value={site(s).pdMm} onChange={(n) => editable && setSite(s, { pdMm: clampPd(n) })} testID={`pd-${s}`} />
      <Stepper label={t("wcStaff.perio.rec")} value={site(s).recessionMm} onChange={(n) => editable && setSite(s, { recessionMm: clampRec(n) })} testID={`rec-${s}`} />
      <Chip label={t("wcStaff.perio.bop")} selected={site(s).bop} onPress={() => editable && setSite(s, { bop: !site(s).bop })} testID={`bop-${s}`} />
      <Chip label={t("wcStaff.perio.plaqueShort")} selected={!!site(s).plaque} onPress={() => editable && setSite(s, { plaque: !site(s).plaque })} testID={`plaque-${s}`} />
    </View>)}</Row>
  </Card>;
  return <Sheet visible onClose={onClose} title={`${fdi} · ${toothName(t, fdi)}`} testID="perio-editor"
    footer={editable ? <Row><Button variant="secondary" title={t("dental.w.save")} onPress={() => void save(null)} loading={w.busy} testID="perio-save" />{next ? <Button title={t("wcStaff.perio.saveNext", { tooth: next })} onPress={() => void save(next)} loading={w.busy} testID="perio-save-next" /> : null}</Row> : undefined}>
    <View style={{ gap: 10 }}>
      {!editable ? <Banner tone="ink" body={t("wcStaff.perio.readOnly")} /> : null}
      {group(FACIAL, t("wcStaff.perio.facial"))}
      {group(ORAL, isUpper(fdi) ? t("wcStaff.perio.palatal") : t("wcStaff.perio.lingual"))}
      <T weight="semibold">{t("wcStaff.perio.mobility")}</T>
      <Row>{([0, 1, 2, 3] as const).map((n) => <Chip key={n} label={String(n)} selected={(draft.mobility ?? 0) === n} onPress={() => editable && setDraft({ ...draft, mobility: n })} testID={`mob-${n}`} />)}</Row>
      {hasFurcation(fdi) ? <><T weight="semibold">{t("wcStaff.perio.furcation")}</T><Row>{([0, 1, 2, 3] as const).map((n) => <Chip key={n} label={String(n)} selected={(draft.furcation ?? 0) === n} onPress={() => editable && setDraft({ ...draft, furcation: n })} testID={`furc-${n}`} />)}</Row></> : null}
      <Checkbox checked={!!draft.implant} onChange={(v) => editable && setDraft({ ...draft, implant: v })} label={t("wcStaff.perio.implant")} testID="perio-implant" />
      {bad.length ? <Banner tone="danger" body={t("wcStaff.perio.invalid")} testID="perio-invalid" /> : null}
      <T variant="caption" muted>{t("wcStaff.perio.voiceLater")}</T>
    </View>
  </Sheet>;
}

/** Change since the last signed exam: sites whose depth or attachment changed by at least the practice's limit (computed by the Dental API). */
function ComparePanel({ patientRef, currentId }: { patientRef: string; currentId: string }) {
  const { t } = useTranslation(); const { colors } = useTheme();
  const list = useRead<{ charts: PerioListRow[] }>("dental", `/patients/${encodeURIComponent(patientRef)}/perio`);
  const prev = list.data ? previousChart(list.data.charts, currentId) : null;
  const cmp = useRead<PerioCompare>("dental", `/perio/${currentId}/compare/${prev?.id}`, { enabled: !!prev });
  if (list.error instanceof ApiError && list.error.status === 404) return <T variant="caption" muted testID="perio-compare-unavailable">{t("wcStaff.perio.compareLater")}</T>;
  if (!prev) return list.data ? <T variant="caption" muted testID="perio-compare-none">{t("wcStaff.perio.compareNone")}</T> : null;
  return <QueryView q={cmp}>{(c) => { const bars = changeBars(c); const max = Math.max(1, ...bars.map((b) => Math.abs(b.delta)));
    return <Card style={{ gap: 8 }} testID="perio-compare">
      <T weight="semibold">{t("wcStaff.perio.compareTitle", { n: prev.version })}</T>
      <Row style={{ flexWrap: "wrap" }}><Badge tone={c.worsened.length ? "danger" : "success"} label={t("wcStaff.perio.worse", { count: c.worsened.length })} /><Badge tone="success" label={t("wcStaff.perio.better", { count: c.improved.length })} /><Badge tone="muted" label={t("wcStaff.perio.changedTeeth", { count: c.changedTeeth })} /></Row>
      {bars.map((b) => <Row key={b.site} gap={8} accessibilityLabel={t(b.kind === "worse" ? "wcStaff.perio.barWorse" : "wcStaff.perio.barBetter", { site: b.site, mm: Math.abs(b.delta) })}>
        <T variant="small" forceLatin style={{ width: 48 }}>{b.site}</T>
        <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.subtle }}><View style={{ width: `${(Math.abs(b.delta) / max) * 100}%`, height: 10, borderRadius: 5, backgroundColor: b.kind === "worse" ? colors.danger : colors.success }} /></View>
        <T variant="small" forceLatin style={{ width: 44, textAlign: "right" }}>{b.delta > 0 ? `+${b.delta}` : b.delta} mm</T>
      </Row>)}
      {!bars.length ? <T variant="small" muted>{t("wcStaff.perio.noChange")}</T> : null}
    </Card>; }}</QueryView>;
}

/** Depth per site over the last four exams (Dental `perio-trend`): sites 2 mm or more worse first. Text values, never colour alone. */
function TrendPanel({ patientRef }: { patientRef: string }) {
  const { t } = useTranslation();
  const q = useRead<PerioTrend>("dental", `/patients/${encodeURIComponent(patientRef)}/perio-trend`);
  if (q.error instanceof ApiError && q.error.status === 404) return null;
  const rows = trendRows(q.data);
  if (!q.data || !rows.length) return null;
  return <Card style={{ gap: 6 }} testID="perio-trend">
    <T weight="semibold">{t("wcStaff.perio.trendTitle", { n: q.data.charts.length })}</T>
    <T variant="caption" muted forceLatin>{q.data.charts.map((c) => `v${c.version}`).join(" → ")}</T>
    {rows.map((r) => <Row key={r.site} gap={8} testID={`trend-${r.site}`} accessibilityLabel={t("wcStaff.perio.trendA11y", { site: r.site, values: r.values.map((v) => (v === null ? "-" : `${v}`)).join(", ") })}>
      <T variant="small" forceLatin style={{ width: 48 }}>{r.site}</T>
      <T variant="small" forceLatin style={{ flex: 1 }}>{r.values.map((v) => (v === null ? "–" : `${v}`)).join(" → ")} mm</T>
      {r.worse ? <Badge tone="danger" label={t("wcStaff.perio.worse2")} /> : null}
    </Row>)}
    <T variant="caption" muted>{t("dental.w.gums.noStaging")}</T>
  </Card>;
}
