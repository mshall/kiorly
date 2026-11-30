import { useMemo, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Banner, Button, Chip, Field, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { FadeIn, KV, ListRow, QueryView, SectionTitle, Segmented } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { useOnline } from "@/offline/network";
import { api } from "@/api/client";
import { haptic } from "@/lib/haptics";
import { formatDay } from "@/lib/format";
import { ClinicError, Title, useClinicBoot, useLang } from "@/modules/clinic/shared";
import { canSignClinical, patientName } from "@/modules/clinic/helpers";
import {
  MODALITIES, RAD_CANCEL_REASONS, RAD_PRIORITIES, SUPERSEDE_REASONS, addExam, amendRadBody, cancelRadBody, cancelValid, canSendWrite, classifyRadError, createRadBody, emptyRadForm, issueRadBody, radActions, radFormFromRow, radFormValid, radStatusTone,
  radUiStatus, removeExam, updateRadBody, type RadCancelReason, type RadFailure, type RadForm, type RadReferralRow, type SupersedeReason,
} from "@/modules/clinic/radiologyReferrals";

interface PatientRec { id: string; mrn?: string; firstNameEn?: string; lastNameEn?: string; firstNameAr?: string; lastNameAr?: string; homeBranchId?: string | null }
type Mode = { kind: "create" } | { kind: "edit"; row: RadReferralRow } | { kind: "amend"; row: RadReferralRow };

function Failure({ f, onIssueAnyway }: { f: RadFailure; onIssueAnyway?: () => void }) {
  const { t, i18n } = useTranslation();
  switch (f.kind) {
    case "offline": return <Banner tone="danger" body={t("clinic.radiology.offline.blocked")} testID="rad-fail-offline" />;
    case "unknown": return <Banner tone="warning" body={t("clinic.radiology.err.unknown")} testID="rad-fail-unknown" />;
    case "notVerified": return <Banner tone="danger" title={t("clinic.radiology.err.notVerified")} body={f.reason} testID="rad-fail-verify" />;
    case "duplicate": return (
      <Banner tone="warning" body={t("clinic.radiology.err.duplicate")} testID="rad-fail-duplicate">
        {onIssueAnyway ? <Button small variant="secondary" title={t("clinic.radiology.err.duplicateIssue")} onPress={onIssueAnyway} testID="rad-issue-anyway" /> : null}
      </Banner>
    );
    case "noConsent": return <Banner tone="warning" body={t("clinic.radiology.err.noConsent")} testID="rad-fail-consent" />;
    case "featureOff": return <Banner tone="ink" body={t("clinic.radiology.err.featureOff")} testID="rad-fail-feature" />;
    case "notAllowed": return <Banner tone="warning" body={t("clinic.radiology.err.notAllowed")} />;
    case "cancelled": return <Banner tone="warning" body={t("clinic.radiology.err.cancelled")} />;
    case "notOwner": return <Banner tone="warning" body={t("clinic.radiology.err.notOwner")} />;
    case "notIssued": return <Banner tone="warning" body={t("clinic.radiology.err.notIssued")} />;
    case "sample": return <Banner tone="warning" body={t("clinic.radiology.err.sample")} />;
    default: return <Banner tone="danger" body={t("clinic.radiology.err.generic", { message: i18n.language.startsWith("ar") ? "" : f.message })} />;
  }
}

/** Electronic radiology referrals for one patient (Clinic API, contracts 1.19.0): draft, issue (verified prescriber, patient consent), amend (new version), cancel (closed reason). Offline never queues a write. */
export default function RadiologyReferrals() {
  const { patientId } = useLocalSearchParams<{ patientId?: string }>();
  const { t, i18n } = useTranslation();
  const { lang, ar } = useLang();
  const toast = useToast(); const qc = useQueryClient(); const online = useOnline();
  const { boot } = useClinicBoot();
  const mayWrite = canSignClinical(boot);
  const pid = patientId ?? "";

  const pat = useRead<PatientRec>("clinic", `/patients/${pid}`, { enabled: !!pid });
  const list = useRead<RadReferralRow[]>("clinic", "/clinical/radiology-referrals", { query: { patientId: pid }, enabled: !!pid });
  const clinics = useRead<{ id: string }[] | { items: { id: string }[] }>("clinic", "/clinics", { enabled: !!pid && mayWrite });
  const refresh = usePullRefresh({ refetch: () => Promise.all([list.refetch(), pat.refetch()]) });

  const [selId, setSelId] = useState<string | null>(null);
  const detail = useRead<RadReferralRow>("clinic", `/clinical/radiology-referrals/${selId ?? ""}`, { enabled: !!selId });
  const [mode, setMode] = useState<Mode | null>(null);
  const [form, setForm] = useState<RadForm>(emptyRadForm());
  const [draftId, setDraftId] = useState<string | null>(null);
  const [reason, setReason] = useState<SupersedeReason>("AMENDED");
  const [exam, setExam] = useState("");
  const [fail, setFail] = useState<RadFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelFor, setCancelFor] = useState<RadReferralRow | null>(null);
  const [cancelReason, setCancelReason] = useState<RadCancelReason>("CLINICAL_CHANGE"); const [cancelText, setCancelText] = useState("");

  const rows = useMemo(() => list.data ?? [], [list.data]);
  const patientLabel = pat.data ? patientName(pat.data, lang) : "";
  const clinicList = Array.isArray(clinics.data) ? clinics.data : clinics.data?.items;
  const clinicId = pat.data?.homeBranchId ?? boot?.user.branchId ?? clinicList?.[0]?.id;
  const reload = () => qc.invalidateQueries({ queryKey: ["clinic"] });
  const write = async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
    setFail(null);
    if (!canSendWrite(online)) { setFail({ kind: "offline" }); return undefined; }
    setBusy(true);
    try { return await fn(); } catch (e) { setFail(classifyRadError(e)); return undefined; } finally { setBusy(false); }
  };
  const closeForm = () => { setMode(null); setForm(emptyRadForm()); setDraftId(null); setExam(""); setFail(null); };
  const openCreate = () => { setForm(emptyRadForm()); setDraftId(null); setFail(null); setMode({ kind: "create" }); };
  const openEdit = (row: RadReferralRow, kind: "edit" | "amend") => { setForm(radFormFromRow(row)); setDraftId(row.id); setFail(null); setReason("AMENDED"); setMode({ kind, row }); };

  const submit = async (acknowledgeDuplicates = false) => {
    if (!mode || !radFormValid(form)) return;
    const r = await write(async () => {
      if (mode.kind === "amend") { await api.post("clinic", `/clinical/radiology-referrals/${mode.row.id}/amend`, amendRadBody(form, reason, acknowledgeDuplicates)); return "amended" as const; }
      let id = draftId;
      if (mode.kind === "edit") { await api.patch("clinic", `/clinical/radiology-referrals/${mode.row.id}`, updateRadBody(form)); id = mode.row.id; }
      else if (!id) {
        if (!clinicId) throw new Error("clinic");
        const d = await api.post<{ id: string }>("clinic", "/clinical/radiology-referrals", createRadBody(form, { clinicId, patientId: pid }));
        id = d.id; setDraftId(id);
      }
      await api.post("clinic", `/clinical/radiology-referrals/${id}/issue`, issueRadBody(acknowledgeDuplicates));
      return "issued" as const;
    });
    if (!r) { void reload(); return; }
    haptic.success(); toast.show(t(r === "amended" ? "clinic.radiology.amended" : "clinic.radiology.issued")); closeForm(); setSelId(null); await reload();
  };
  const issueDraft = async (row: RadReferralRow) => {
    const r = await write(() => api.post("clinic", `/clinical/radiology-referrals/${row.id}/issue`, issueRadBody()));
    if (r === undefined) { setSelId(row.id); return; }
    haptic.success(); toast.show(t("clinic.radiology.issued")); setSelId(null); await reload();
  };
  const doCancel = async () => {
    if (!cancelFor || !cancelValid(cancelText)) return;
    const r = await write(() => api.post("clinic", `/clinical/radiology-referrals/${cancelFor.id}/cancel`, cancelRadBody(cancelReason, cancelText)));
    if (r === undefined) return;
    haptic.success(); toast.show(t("clinic.radiology.cancelled")); setCancelFor(null); setCancelText(""); setSelId(null); await reload();
  };

  const d = detail.data; const sel = rows.find((o) => o.id === selId) ?? d ?? null;
  const acts = sel ? radActions(sel, mayWrite) : null;
  const writeOff = !online;
  const noClinic = mode?.kind === "create" && !clinicId;
  const examName = (e: { nameEn: string; nameAr?: string | null }) => (ar ? e.nameAr || e.nameEn : e.nameEn);
  const snaps = d?.snapshots ?? [];

  if (!pid) return <Screen testID="clinic-radiology" title={t("clinic.radiology.title")}><Title k="clinic.radiology.title" /><Banner tone="ink" body={t("clinic.radiology.needPatient")} /></Screen>;

  return (
    <Screen refresh={refresh} testID="clinic-radiology" title={t("clinic.radiology.title")}>
      <Title k="clinic.radiology.title" />
      {patientLabel ? <T variant="small" muted>{t("clinic.radiology.forPatient", { name: patientLabel })}</T> : null}
      {writeOff ? <Banner tone="warning" body={t("clinic.radiology.offline.banner")} testID="rad-offline" /> : null}
      {mayWrite ? <Button title={t("clinic.radiology.new")} icon="image" onPress={openCreate} disabled={writeOff} testID="rad-new" /> : null}
      <View style={{ gap: 10, marginTop: 12 }}>
        {list.isError && !list.data ? <ClinicError error={list.error} onRetry={() => void list.refetch()} /> : (
          <QueryView q={list} cached={list.fromCache} isEmpty={(x) => x.length === 0} empty={{ icon: "image", title: t("clinic.radiology.empty") }}>
            {() => <>{rows.map((o, i) => {
              const st = radUiStatus(o);
              return (
                <FadeIn key={o.id} delay={Math.min(i, 5) * 40}>
                  <ListRow testID={`radref-${o.id}`} icon="image" iconTone="ocean" title={`${t(`clinic.radiology.modality.${o.modality}`, { defaultValue: String(o.modality) })} · ${o.exams.map(examName).join("، ")}`}
                    subtitle={[t(`clinic.radiology.priority.${o.priority}`, { defaultValue: String(o.priority) }), o.version ? t("clinic.radiology.version", { n: o.version }) : null].filter(Boolean).join(" · ")} meta={o.snapshot?.validUntil ? t("clinic.radiology.validUntil", { d: formatDay(o.snapshot.validUntil, i18n.language) }) : undefined}
                    badge={t(`clinic.radiology.status.${st}`)} badgeTone={radStatusTone(st)} onPress={() => { haptic.tap(); setFail(null); setSelId(o.id); }} />
                </FadeIn>
              );
            })}</>}
          </QueryView>
        )}
      </View>

      <Sheet visible={!!selId && !mode && !cancelFor} onClose={() => { setSelId(null); setFail(null); }} title={t("clinic.radiology.title")} testID="radref-sheet"
        footer={sel && acts ? (
          <View style={{ gap: 8 }}>
            {acts.issue ? <Button title={t("clinic.radiology.issueDraft")} icon="check" onPress={() => void issueDraft(sel)} loading={busy} disabled={writeOff} testID="rad-issue" /> : null}
            <Row gap={8}>
              {acts.edit ? <Button small variant="secondary" title={t("clinic.radiology.edit")} onPress={() => openEdit(sel, "edit")} disabled={writeOff} style={{ flex: 1 }} testID="rad-edit" /> : null}
              {acts.amend ? <Button small variant="secondary" title={t("clinic.radiology.amend")} onPress={() => openEdit(sel, "amend")} disabled={writeOff} style={{ flex: 1 }} testID="rad-amend" /> : null}
            </Row>
            {acts.cancel ? <Button small variant="secondary" title={t("clinic.radiology.cancelReferral")} onPress={() => { setFail(null); setCancelFor(sel); }} disabled={writeOff} testID="rad-cancel" /> : null}
          </View>
        ) : undefined}>
        {sel ? (<>
          {fail ? <Failure f={fail} /> : null}
          <Badge tone={radStatusTone(radUiStatus(sel))} label={t(`clinic.radiology.status.${radUiStatus(sel)}`)} testID="radref-status" />
          <KV k={t("clinic.radiology.modality.label")} v={t(`clinic.radiology.modality.${sel.modality}`, { defaultValue: String(sel.modality) })} />
          <KV k={t("clinic.radiology.priority.label")} v={t(`clinic.radiology.priority.${sel.priority}`, { defaultValue: String(sel.priority) })} />
          {sel.version ? <KV k={t("clinic.radiology.version", { n: sel.version })} v={sel.snapshot ? (sel.snapshot.expired ? t("clinic.radiology.expired") : t("clinic.radiology.validUntil", { d: formatDay(sel.snapshot.validUntil, i18n.language) })) : ""} /> : null}
          {sel.preferredCentreName ? <KV k={t("clinic.radiology.centre")} v={sel.preferredCentreName} /> : null}
          <SectionTitle title={t("clinic.radiology.exams")} />
          {sel.exams.map((e, i) => <T key={i}>• {examName(e)}{e.laterality && e.laterality !== "NA" ? ` (${e.laterality})` : ""}</T>)}
          {sel.clinicalInfo ? <><SectionTitle title={t("clinic.radiology.clinicalInfo")} /><T variant="small">{sel.clinicalInfo}</T></> : null}
          {snaps.some((s) => s.integrityOk === false) ? <Banner tone="danger" body={t("clinic.radiology.integrityBad")} testID="rad-integrity" /> : null}
          {snaps.length ? <T variant="caption" muted>{t("clinic.radiology.trust")}</T> : null}
        </>) : null}
      </Sheet>

      <Sheet visible={!!mode} onClose={closeForm} title={t(mode?.kind === "amend" ? "clinic.radiology.amend" : mode?.kind === "edit" ? "clinic.radiology.edit" : "clinic.radiology.new")} testID="radref-form"
        footer={<Button title={t("clinic.radiology.saveDraft")} icon="check" onPress={() => void submit()} loading={busy} disabled={writeOff || !radFormValid(form) || noClinic} testID="rad-submit" />}>
        {writeOff ? <Banner tone="danger" body={t("clinic.radiology.offline.blocked")} /> : null}
        {noClinic ? <Banner tone="warning" body={t("clinic.radiology.err.clinic")} /> : null}
        {fail ? <Failure f={fail} onIssueAnyway={() => void submit(true)} /> : null}
        {draftId && mode?.kind === "create" && fail ? <T variant="caption" muted>{t("clinic.radiology.draftSaved")}</T> : null}
        {mode?.kind === "amend" ? <Segmented value={reason} onChange={setReason} options={SUPERSEDE_REASONS.map((r) => ({ value: r, label: t(`clinic.radiology.reason.${r}`) }))} /> : null}
        <SectionTitle title={t("clinic.radiology.modality.label")} />
        <Row style={{ flexWrap: "wrap" }}>{MODALITIES.map((m) => <Chip key={m} testID={`rad-mod-${m}`} selected={form.modality === m} label={t(`clinic.radiology.modality.${m}`)} onPress={() => setForm({ ...form, modality: m })} />)}</Row>
        <Segmented value={form.priority} onChange={(v) => setForm({ ...form, priority: v })} options={RAD_PRIORITIES.map((p) => ({ value: p, label: t(`clinic.radiology.priority.${p}`) }))} testID="rad-priority" />
        <SectionTitle title={t("clinic.radiology.exams")} />
        {form.exams.map((x, i) => (
          <Row key={`${x.nameEn}-${i}`} gap={8} style={{ justifyContent: "space-between" }}>
            <T style={{ flex: 1 }}>{examName(x)}</T>
            <Button small variant="secondary" title={t("clinic.radiology.remove")} onPress={() => setForm({ ...form, exams: removeExam(form.exams, i) })} testID={`rad-remove-${i}`} />
          </Row>
        ))}
        {!form.exams.length ? <T variant="small" muted>{t("clinic.radiology.minOne")}</T> : null}
        <Field label={t("clinic.radiology.examName")} value={exam} onChangeText={setExam} maxLength={200} testID="rad-exam" />
        <Button small variant="secondary" icon="plus" title={t("clinic.radiology.addExam")} disabled={exam.trim().length < 2} onPress={() => { setForm({ ...form, exams: addExam(form.exams, exam) }); setExam(""); }} testID="rad-add-exam" />
        <Field label={`${t("clinic.radiology.clinicalInfo")} (${t("clinic.radiology.clinicalInfoHint")})`} value={form.clinicalInfo} onChangeText={(v) => setForm({ ...form, clinicalInfo: v })} maxLength={500} multiline testID="rad-info" />
        <Field label={t("clinic.radiology.centre")} value={form.preferredCentreName} onChangeText={(v) => setForm({ ...form, preferredCentreName: v })} maxLength={200} testID="rad-centre" />
      </Sheet>

      <Sheet visible={!!cancelFor} onClose={() => setCancelFor(null)} title={t("clinic.radiology.cancelTitle")} testID="radref-cancel"
        footer={<Row gap={8}><Button variant="secondary" title={t("clinic.radiology.cancelKeep")} onPress={() => setCancelFor(null)} style={{ flex: 1 }} /><Button title={t("clinic.radiology.cancelConfirm")} onPress={() => void doCancel()} loading={busy} disabled={writeOff || !cancelValid(cancelText)} style={{ flex: 1 }} testID="rad-cancel-confirm" /></Row>}>
        {fail ? <Failure f={fail} /> : null}
        <T>{t("clinic.radiology.cancelBody")}</T>
        <Segmented value={cancelReason} onChange={setCancelReason} options={RAD_CANCEL_REASONS.map((r) => ({ value: r, label: t(`clinic.radiology.reason.${r}`) }))} />
        <Field label={t("clinic.radiology.cancelWhy")} value={cancelText} onChangeText={setCancelText} maxLength={500} multiline testID="rad-cancel-text" />
      </Sheet>
    </Screen>
  );
}
