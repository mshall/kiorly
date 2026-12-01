import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Button, Card, Chip, Field, Row, Sheet, T } from "@/components/ui";
import { KV, QueryView, Segmented } from "@/components/kit";
import { useRead } from "@/hooks/useRead";
import { radius, useTheme } from "@/theme";
import { conditionKnown, conditionTone, formatTooth, NUMBERINGS, rowsFor, type Dentition, type Numbering } from "@/modules/dental/logic";
import { MATERIAL_CONDITIONS, SURFACE_CONDITIONS, WHOLE_CONDITIONS, buildFinding, canCompleteSession, isSurfaceCondition, itemProgress, noteBody, noteReady, planPhases, post, put, surfacesOf, toothFindings, type Exam, type Finding, type NoteRow, type PlanView, type Summary } from "@/modules/dental/work";
import { Confirm, OfflineNote, toothName, useDental, useWrite } from "@/modules/dental/shared";

export interface PanelCtx { ref: string; summary: Summary; reload: () => void; minor: boolean }
const MATERIALS = ["AMALGAM", "COMPOSITE", "GIC", "CERAMIC", "ZIRCONIA", "PFM", "GOLD", "TEMPORARY", "OTHER"];

// ------------------------------------------------------------------------------------------------ chart
/** The odontogram: tap a tooth, then add or remove findings. Findings, surfaces and signing follow the server's rules; a signed chart is read only. */
export function ChartPanel({ ref, reload }: PanelCtx) {
  const { t } = useTranslation(); const { colors } = useTheme(); const d = useDental(); const w = useWrite();
  const q = useRead<{ exams: Exam[] }>("dental", `/patients/${encodeURIComponent(ref)}/exams`);
  const [num, setNum] = useState<Numbering>("FDI"); const [sel, setSel] = useState<number | null>(null); const [cond, setCond] = useState("CARIES"); const [surf, setSurf] = useState<string[]>([]); const [mat, setMat] = useState("COMPOSITE"); const [err, setErr] = useState<string | null>(null);
  const [signing, setSigning] = useState(false); const [dent, setDent] = useState<Dentition>("PERMANENT"); const canChart = d.can("dental.chart");
  return <QueryView q={q} cached={q.fromCache}>{({ exams }) => {
    const exam = exams.at(-1);
    if (!exam) return <View style={{ gap: 12 }}><OfflineNote online={w.online} /><T weight="semibold">{t("dental.w.chart.none")}</T><T muted>{t("dental.w.chart.noneHint")}</T>
      {canChart ? <><Segmented<Dentition> accessibilityLabel={t("dental.w.chart.dentition")} value={dent} onChange={setDent} options={(["PERMANENT", "MIXED", "PRIMARY"] as const).map((x) => ({ value: x, label: t(`dental.w.chart.${x}`) }))} />
        <Button title={t("dental.w.chart.start")} testID="chart-start" loading={w.busy} onPress={async () => { if (await w.run(() => post("/exams", { examId: `exam-${Date.now().toString(36)}`, patientRef: ref, dentition: dent }))) { reload(); void q.refetch(); } }} /></> : null}</View>;
    const editable = exam.status === "DRAFT" && canChart; const info = sel ? toothFindings(exam, sel) : [];
    const save = async (list: Finding[]) => { const r = await w.run(() => put<Exam>(`/exams/${exam.id}/teeth/${sel}`, { findings: list, expectedRev: exam.rev }), t("dental.w.saved")); if (r) { setSurf([]); setErr(null); await q.refetch(); } };
    const add = () => { if (!sel) return; const b = buildFinding(cond, surf, MATERIAL_CONDITIONS.includes(cond) ? mat : null, sel); if (!b.ok) { setErr(t(`dental.w.chart.${b.reason}`)); return; } void save([...info, b.finding]); };
    return <View style={{ gap: 12 }}>
      <OfflineNote online={w.online} />
      <Row style={{ flexWrap: "wrap" }}><Badge tone={exam.status === "SIGNED" ? "success" : "warning"} label={exam.status === "SIGNED" ? t("dental.w.chart.signed") : t("dental.w.chart.draft")} /><Badge tone="muted" label={t("dental.w.chart.version", { n: exam.version })} /></Row>
      <Segmented<Numbering> testID="numbering" accessibilityLabel={t("dental.w.chart.numbering")} value={num} onChange={setNum} options={NUMBERINGS.map((n) => ({ value: n, label: t(`dental.odontogram.${n}`) }))} />
      {rowsFor(exam.dentition).map((r) => (["upper", "lower"] as const).map((arch) => (
        <ScrollView key={`${r.id}-${arch}`} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }} testID={`row-${r.id}-${arch}`}>
          {r[arch].map((fdi) => { const fs = toothFindings(exam, fdi); const on = sel === fdi; const missing = fs.some((f) => f.condition === "MISSING");
            return <Pressable key={fdi} testID={`tooth-${fdi}`} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${t("dental.odontogram.tooth", { code: formatTooth(fdi, num), name: toothName(t, fdi) })}${fs.length ? `: ${fs.map((f) => (conditionKnown(f.condition) ? t(`dental.condition.${f.condition}`) : t("dental.odontogram.otherFinding"))).join(", ")}` : ""}`}
              onPress={() => { setSel(fdi); setSurf([]); setErr(null); }} style={{ width: 46, minHeight: 56, borderRadius: radius, borderWidth: on ? 2 : 1, borderColor: on ? colors.ink : colors.border, alignItems: "center", justifyContent: "center", opacity: missing ? 0.45 : 1, backgroundColor: colors.raised }}>
              <T variant="small" weight="semibold" forceLatin>{formatTooth(fdi, num)}</T>
              <T variant="caption" muted forceLatin>{missing ? "✕" : fs.length ? fs.map((f) => f.condition.slice(0, 2)).join("·") : "·"}</T>
            </Pressable>; })}
        </ScrollView>)))}
      {exam.status === "SIGNED" ? <Banner tone="warning" body={t("dental.w.chart.readOnly")} /> : null}
      {editable ? <Button title={t("dental.w.chart.sign")} variant="secondary" testID="chart-sign" onPress={() => setSigning(true)} /> : null}
      <Confirm visible={signing} title={t("dental.w.chart.signTitle")} body={t("dental.w.chart.signBody")} confirm={t("dental.w.chart.sign")} busy={w.busy} testID="sign-sheet" onClose={() => setSigning(false)} onConfirm={async () => { if (await w.run(() => post(`/exams/${exam.id}/sign`, { expectedRev: exam.rev }), t("dental.w.chart.signed"))) { setSigning(false); reload(); void q.refetch(); } }} />
      <Sheet visible={sel !== null} onClose={() => setSel(null)} title={sel ? `${formatTooth(sel, num)} · ${toothName(t, sel)}` : ""} testID="tooth-sheet">
        <View style={{ gap: 12 }}>
          {info.length ? info.map((f, i) => <Row key={i} style={{ justifyContent: "space-between" }}><Badge tone={conditionTone(f.condition)} label={`${conditionKnown(f.condition) ? t(`dental.condition.${f.condition}`) : t("dental.odontogram.otherFinding")}${f.surfaces?.length ? ` (${f.surfaces.join("")})` : ""}`} />
            {editable ? <Button small variant="secondary" title={t("dental.w.chart.remove")} testID={`remove-${i}`} onPress={() => void save(info.filter((_, j) => j !== i))} /> : null}</Row>) : <T muted>{t("dental.w.chart.noFindings")}</T>}
          {editable && sel ? <View style={{ gap: 10 }}>
            <T weight="semibold">{t("dental.w.chart.add")}</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{[...SURFACE_CONDITIONS, ...WHOLE_CONDITIONS].map((c) => <Chip key={c} testID={`cond-${c}`} label={t(`dental.condition.${c}`)} selected={cond === c} onPress={() => { setCond(c); setErr(null); }} />)}</ScrollView>
            {isSurfaceCondition(cond) ? <Row style={{ flexWrap: "wrap" }}>{surfacesOf(sel).map((s) => <Chip key={s} testID={`surf-${s}`} label={`${s} · ${t(`dental.surface.${s}`)}`} selected={surf.includes(s)} onPress={() => setSurf((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))} />)}</Row> : null}
            {MATERIAL_CONDITIONS.includes(cond) ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{MATERIALS.map((m) => <Chip key={m} label={t(`dental.w.chart.mat.${m}`)} selected={mat === m} onPress={() => setMat(m)} />)}</ScrollView> : null}
            {err ? <Banner tone="danger" body={err} testID="chart-error" /> : null}
            <Button title={t("dental.w.chart.add")} testID="add-finding" loading={w.busy} onPress={add} />
            {info.length ? <Button title={t("dental.w.chart.clear")} variant="secondary" onPress={() => void save([])} /> : null}
          </View> : null}
        </View>
      </Sheet>
    </View>;
  }}</QueryView>;
}

// ------------------------------------------------------------------------------------------------ gums
export function GumsPanel({ ref, summary, reload }: PanelCtx) {
  const { t } = useTranslation(); const d = useDental(); const w = useWrite(); const id = summary.latestPerio?.id;
  const q = useRead<{ sitesMeasured: number; bopPercent: number; meanPdMm: number; sitesAtOrAboveDeep: number }>("dental", `/perio/${id}/summary`, { enabled: !!id });
  const [open, setOpen] = useState(false); const [tooth, setTooth] = useState(""); const [pd, setPd] = useState<Record<string, string>>({});
  if (!id) return <View style={{ gap: 12 }}><T weight="semibold">{t("dental.w.gums.none")}</T><T muted>{t("dental.w.gums.noneHint")}</T>{d.can("dental.chart") ? <Button title={t("dental.w.chart.start")} testID="perio-start" loading={w.busy} onPress={async () => { if (await w.run(() => post("/perio", { perioId: `perio-${Date.now().toString(36)}`, patientRef: ref }))) reload(); }} /> : null}</View>;
  const draft = summary.latestPerio?.status === "DRAFT" && d.can("dental.chart");
  return <View style={{ gap: 12 }}><QueryView q={q}>{(s) => <Card style={{ gap: 6 }}><KV k={t("dental.w.gums.sites")} v={s.sitesMeasured} /><KV k={t("dental.w.gums.bop")} v={`${s.bopPercent}%`} /><KV k={t("dental.w.gums.meanPd")} v={`${s.meanPdMm} mm`} /><KV k={t("dental.w.gums.deep")} v={s.sitesAtOrAboveDeep} /><T variant="caption" muted>{t("dental.w.gums.noStaging")}</T></Card>}</QueryView>
    {draft ? <Button title={t("dental.w.gums.enter")} variant="secondary" testID="perio-enter" onPress={() => setOpen(true)} /> : null}
    <Sheet visible={open} onClose={() => setOpen(false)} title={t("dental.w.gums.enter")} testID="perio-sheet" footer={<Button title={t("dental.w.save")} testID="perio-save" loading={w.busy} onPress={async () => {
      const sites: Record<string, unknown> = {}; for (const s of ["DB", "B", "MB", "DL", "L", "ML"]) if (pd[s] !== undefined && pd[s] !== "") sites[s] = { pdMm: Number(pd[s]), recessionMm: 0, bop: false };
      if (!tooth || !Object.keys(sites).length) return; if (await w.run(() => put(`/perio/${id}/teeth/${tooth}`, { measures: { sites } }), t("dental.w.saved"))) { setPd({}); void q.refetch(); } }} />}>
      <View style={{ gap: 8 }}><Field label={t("dental.w.gums.tooth")} value={tooth} onChangeText={setTooth} keyboardType="number-pad" testID="perio-tooth" />
        <Row style={{ flexWrap: "wrap" }}>{["DB", "B", "MB", "DL", "L", "ML"].map((s) => <View key={s} style={{ width: 96 }}><Field label={`${s} mm`} value={pd[s] ?? ""} onChangeText={(v) => setPd((x) => ({ ...x, [s]: v.replace(/[^0-9]/g, "") }))} keyboardType="number-pad" testID={`pd-${s}`} /></View>)}</Row></View>
    </Sheet></View>;
}

// ------------------------------------------------------------------------------------------------ consent and plans
interface Tpl { id: string; template: { kind: string; titleEn: string; titleAr: string; bodyEn: string; bodyAr: string; status: string; version: number } }
function ConsentSheet({ visible, onClose, patientRef, planId, itemId, minor, onSigned }: { visible: boolean; onClose: () => void; patientRef: string; planId: string; itemId?: string; minor: boolean; onSigned: (consentId: string) => void }) {
  const { t, i18n } = useTranslation(); const w = useWrite(); const ar = i18n.language.startsWith("ar");
  const q = useRead<{ templates: Tpl[] }>("dental", "/consent-templates", { enabled: visible }); const [name, setName] = useState(""); const [byG, setByG] = useState(minor); const [gref, setGref] = useState("");
  const ok = (q.data?.templates ?? []).filter((x) => x.template.status === "APPROVED"); const tpl = ok.find((x) => x.template.kind === (itemId ? "PROCEDURE" : "TREATMENT_PLAN")) ?? ok.find((x) => x.template.kind === "GENERAL_TREATMENT") ?? ok[0];
  return <Sheet visible={visible} onClose={onClose} title={t("dental.w.plans.consentTitle")} testID="consent-sheet" footer={tpl ? <Button title={t("dental.w.plans.signNow")} testID="consent-sign" loading={w.busy} onPress={async () => {
    if (!name.trim() || (byG && !gref.trim())) return; const id = `cons-${Date.now().toString(36)}`;
    const r = await w.run(() => post("/consents", { consentId: id, patientRef, templateId: tpl.id, by: byG ? "GUARDIAN" : "PATIENT", signerName: name.trim(), ...(byG ? { guardianRef: gref.trim() } : {}), method: "TYPED", signature: name.trim(), locale: ar ? "ar" : "en", planId, ...(itemId ? { itemId } : {}) })); if (r) onSigned(id); }} /> : undefined}>
    {!tpl ? <Banner tone="warning" body={t("dental.w.plans.noApproved")} testID="consent-none" /> : <View style={{ gap: 10 }}><T weight="semibold">{ar ? tpl.template.titleAr : tpl.template.titleEn}</T><T>{ar ? tpl.template.bodyAr : tpl.template.bodyEn}</T>
      <Field label={t("dental.w.plans.signer")} value={name} onChangeText={setName} testID="consent-name" />
      <Row style={{ justifyContent: "space-between" }}><T>{t("dental.w.plans.guardian")}</T><Chip label={byG ? "✓" : "—"} selected={byG} onPress={() => !minor && setByG((x) => !x)} testID="consent-guardian" /></Row>
      {byG ? <Field label={t("dental.w.plans.guardianRef")} value={gref} onChangeText={setGref} testID="consent-gref" /> : null}</View>}
  </Sheet>;
}
export function PlansPanel({ ref, minor, reload }: PanelCtx) {
  const { t } = useTranslation(); const d = useDental(); const w = useWrite();
  const q = useRead<{ plans: PlanView[] }>("dental", `/patients/${encodeURIComponent(ref)}/plans`); const [consentFor, setConsentFor] = useState<{ plan: PlanView; itemId?: string } | null>(null); const [completing, setCompleting] = useState<{ plan: PlanView; itemId: string } | null>(null);
  const act = async (fn: () => Promise<unknown>, msg?: string) => { if (await w.run(fn, msg)) { void q.refetch(); reload(); } };
  const reasonText = (m: string) => m.split(",").map((r) => (t(`dental.w.plans.reasons.${r}`, { defaultValue: r }) as string)).join(", ");
  return <QueryView q={q} cached={q.fromCache} isEmpty={(x) => !x.plans.length} empty={{ icon: "clipboard", title: t("dental.w.plans.none"), hint: t("dental.w.plans.noneHint") }}>{({ plans }) => <View style={{ gap: 12 }}>
    <OfflineNote online={w.online} />
    {plans.filter((p) => !["SUPERSEDED", "CANCELLED"].includes(p.plan.clinical.state)).map((pv) => { const p = pv.plan; const pr = itemProgress(p.items);
      return <Card key={pv.id} style={{ gap: 8 }} testID={`plan-${pv.id}`}>
        <Row style={{ justifyContent: "space-between" }}><Badge tone={p.clinical.state === "COMPLETED" ? "success" : "ocean"} label={t(`dental.w.state.${p.clinical.state}`)} /><T variant="small" muted>{t("dental.w.plans.progress", { done: pr.done, total: pr.total })}</T></Row>
        {planPhases(p.items).map((ph) => <View key={ph.phase} style={{ gap: 6 }}><T weight="semibold">{t("dental.w.plans.phase", { n: ph.phase })}</T>
          {ph.items.map((i) => <Card key={i.id} style={{ gap: 4 }} testID={`item-${i.id}`}><T weight="medium">{i.procedureCode}{i.tooth ? ` · ${i.tooth}` : ""}{i.surfaces?.length ? ` (${i.surfaces.join("")})` : ""}</T>
            <T variant="small" muted>{t("dental.w.plans.sessions", { done: i.sessionsDone, total: i.sessionsPlanned })} · {t(`dental.w.state.${i.status}`, { defaultValue: i.status })}</T>
            <Row style={{ flexWrap: "wrap" }}>
              {canCompleteSession(p.clinical.state, i) && d.can("dental.treat") ? <Button small title={t("dental.w.plans.complete")} testID={`complete-${i.id}`} onPress={() => setCompleting({ plan: pv, itemId: i.id })} /> : null}
              {["ACCEPTED", "IN_PROGRESS"].includes(p.clinical.state) && !i.consentRef && d.can("dental.treat") && i.status === "PLANNED" ? <Button small variant="secondary" title={t("dental.w.plans.signConsent")} testID={`consent-${i.id}`} onPress={() => setConsentFor({ plan: pv, itemId: i.id })} /> : null}
            </Row></Card>)}</View>)}
        <Row style={{ flexWrap: "wrap" }}>
          {p.clinical.state === "DRAFT" && d.can("dental.plan") ? <Button small title={t("dental.w.plans.present")} testID={`present-${pv.id}`} onPress={() => void act(() => post(`/plans/${p.id}/present`, { expectedRev: pv.rev }))} /> : null}
          {p.clinical.state === "PRESENTED" && d.can("dental.plan") ? <Button small title={t("dental.w.plans.accept")} testID={`accept-${pv.id}`} onPress={() => setConsentFor({ plan: pv })} /> : null}</Row>
      </Card>; })}
    {consentFor ? <ConsentSheet visible patientRef={ref} planId={consentFor.plan.plan.id} itemId={consentFor.itemId} minor={minor} onClose={() => setConsentFor(null)} onSigned={async (cid) => { const c = consentFor; setConsentFor(null);
      await act(() => (c.itemId ? post(`/plans/${c.plan.plan.id}/items/${c.itemId}/consent`, { consentRef: cid, expectedRev: c.plan.rev }) : post(`/plans/${c.plan.plan.id}/accept`, { by: minor ? "GUARDIAN" : "PATIENT", consentRef: cid, ...(minor ? { guardianRef: "guardian" } : {}), expectedRev: c.plan.rev })), t("dental.w.plans.accepted")); }} /> : null}
    <Confirm visible={!!completing} title={t("dental.w.plans.completeTitle")} body={t("dental.w.plans.completeBody")} confirm={t("dental.w.plans.complete")} busy={w.busy} testID="complete-sheet" onClose={() => setCompleting(null)} onConfirm={async () => { const c = completing; if (!c) return; const r = await w.run(() => post(`/plans/${c.plan.plan.id}/items/${c.itemId}/session`, { expectedRev: c.plan.rev }), t("dental.w.saved")); setCompleting(null); if (r) { void q.refetch(); reload(); } }} />
  </View>}</QueryView>;
  void reasonText;
}

// ------------------------------------------------------------------------------------------------ notes
export function NotesPanel({ ref, reload }: PanelCtx) {
  const { t } = useTranslation(); const d = useDental(); const w = useWrite(); const q = useRead<{ notes: NoteRow[] }>("dental", `/patients/${encodeURIComponent(ref)}/notes`);
  const [open, setOpen] = useState(false); const [kind, setKind] = useState("SOAP"); const [f, setF] = useState({ subjective: "", objective: "", assessment: "", plan: "", text: "" }); const [err, setErr] = useState(false); const [signFor, setSignFor] = useState<NoteRow | null>(null);
  return <View style={{ gap: 12 }}><OfflineNote online={w.online} />{d.can("dental.chart") ? <Button title={t("dental.w.notes.new")} testID="note-new" onPress={() => setOpen(true)} /> : null}
    <QueryView q={q} cached={q.fromCache} isEmpty={(x) => !x.notes.length} empty={{ icon: "file", title: t("dental.w.notes.none"), hint: t("dental.w.notes.noneHint") }}>{({ notes }) => <View style={{ gap: 8 }}>{notes.map((n) => <Card key={n.id} style={{ gap: 4 }} testID={`note-${n.id}`}>
      <Row style={{ justifyContent: "space-between" }}><Badge tone={n.note.status === "SIGNED" ? "success" : "warning"} label={t(`dental.w.notes.${n.note.status === "SIGNED" ? "signed" : "draft"}`)} /><T variant="caption" muted>{t(`dental.w.notes.${n.note.kind}`, { defaultValue: n.note.kind })} · {n.note.createdAt.slice(0, 10)}</T></Row>
      {(["subjective", "objective", "assessment", "plan", "text"] as const).filter((k) => n.note.body[k]).map((k) => <T key={k} variant="small"><T variant="small" weight="semibold">{t(`dental.w.notes.${k}`)}: </T>{n.note.body[k]}</T>)}
      {n.note.status === "DRAFT" && d.can("dental.sign") ? <Button small title={t("dental.w.notes.sign")} testID={`note-sign-${n.id}`} onPress={() => setSignFor(n)} /> : null}
      {n.note.status === "SIGNED" && n.sealValid ? <T variant="caption" muted>{t("dental.w.notes.seal")}</T> : null}</Card>)}</View>}</QueryView>
    <Sheet visible={open} onClose={() => setOpen(false)} title={t("dental.w.notes.new")} testID="note-sheet" footer={<Button title={t("dental.w.save")} testID="note-save" loading={w.busy} onPress={async () => { const body = noteBody(f); if (!noteReady(kind, body)) { setErr(true); return; } setErr(false); if (await w.run(() => post("/notes", { noteId: `note-${Date.now().toString(36)}`, patientRef: ref, kind, body }), t("dental.w.saved"))) { setOpen(false); setF({ subjective: "", objective: "", assessment: "", plan: "", text: "" }); void q.refetch(); reload(); } }} />}>
      <View style={{ gap: 8 }}><Row style={{ flexWrap: "wrap" }}>{["SOAP", "PROGRESS", "POST_OP"].map((k) => <Chip key={k} label={t(`dental.w.notes.${k}`)} selected={kind === k} onPress={() => setKind(k)} testID={`kind-${k}`} />)}</Row>
        {(["subjective", "objective", "assessment", "plan", "text"] as const).map((k) => <Field key={k} label={t(`dental.w.notes.${k}`)} value={f[k]} onChangeText={(v) => setF((x) => ({ ...x, [k]: v }))} multiline testID={`note-${k}`} />)}
        {err ? <Banner tone="danger" body={t("dental.w.notes.need")} testID="note-error" /> : null}</View></Sheet>
    <Confirm visible={!!signFor} title={t("dental.w.notes.signTitle")} body={t("dental.w.notes.signBody")} confirm={t("dental.w.notes.sign")} busy={w.busy} testID="note-sign-sheet" onClose={() => setSignFor(null)} onConfirm={async () => { const n = signFor; if (!n) return; const r = await w.run(() => post(`/notes/${n.id}/sign`, { expectedRev: n.rev }), t("dental.w.saved")); setSignFor(null); if (r) { void q.refetch(); reload(); } }} />
  </View>;
}
void useMemo;
