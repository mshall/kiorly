import { useMemo, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Banner, Button, Field, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { FadeIn, KV, ListRow, QueryView, SectionTitle, Segmented } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { useOnline } from "@/offline/network";
import { api } from "@/api/client";
import { haptic } from "@/lib/haptics";
import { formatDay, formatTime } from "@/lib/format";
import { ClinicError, Title, useClinicBoot, useLang } from "@/modules/clinic/shared";
import { canSignClinical, patientName } from "@/modules/clinic/helpers";
import {
  AMEND_REASONS, CANCEL_REASONS, COLLECTIONS, PRIORITIES, ackBody, addTest, amendBody, cancelBody, cancelValid, canSendWrite, classifyLabError, createBody, emptyOrderForm, formFromOrder, formValid,
  labActions, labStatusTone, labUiStatus, openCriticalByOrder, pickFromCatalogue, refText, removeTest, updateBody, valueText,
  type AmendReason, type CancelReason, type CatalogueHit, type CriticalAlert, type LabOrderRow, type LabWriteFailure, type OrderForm, type ResultValue,
} from "@/modules/clinic/labOrders";

interface Detail extends LabOrderRow {
  labSnapshots?: { version: number; status: string; validUntil: string; expired: boolean }[];
  labResults?: { id: string; status: string; labName?: string | null; receivedAt: string; reportId: string; values: ResultValue[] }[];
  criticalAlerts?: CriticalAlert[];
}
interface PatientRec { id: string; mrn?: string; firstNameEn?: string; lastNameEn?: string; firstNameAr?: string; lastNameAr?: string; homeBranchId?: string | null }
type Mode = { kind: "create" } | { kind: "edit"; order: LabOrderRow } | { kind: "amend"; order: LabOrderRow };

/** Failure banner: restricted-test and prescriber-verification responses get their own explanation; nothing is ever retried or queued behind the user's back. */
function Failure({ f, onIssueAnyway }: { f: LabWriteFailure; onIssueAnyway?: () => void }) {
  const { t, i18n } = useTranslation();
  const ar = i18n.language.startsWith("ar");
  switch (f.kind) {
    case "offline": return <Banner tone="danger" body={t("clinic.labOrders.offline.blocked")} testID="lab-fail-offline" />;
    case "unknown": return <Banner tone="warning" body={t("clinic.labOrders.err.unknown")} testID="lab-fail-unknown" />;
    case "notVerified": return <Banner tone="danger" title={t("clinic.labOrders.err.notVerified")} body={f.reason} testID="lab-fail-verify" />;
    case "restricted": return (
      <Banner tone="danger" title={t("clinic.labOrders.err.restricted")} testID="lab-fail-restricted">
        {f.tests.map((x, i) => <T key={i} variant="small">• {x.nameEn} ({t(`clinic.labOrders.classification.${x.classification}`, { defaultValue: x.classification })}){x.reason ? `: ${x.reason}` : ""}</T>)}
        <T variant="small">{t("clinic.labOrders.err.restrictedHow")}</T>
      </Banner>
    );
    case "duplicate": return (
      <Banner tone="warning" body={t("clinic.labOrders.err.duplicate")} testID="lab-fail-duplicate">
        {onIssueAnyway ? <Button small variant="secondary" title={t("clinic.labOrders.err.duplicateIssue")} onPress={onIssueAnyway} testID="lab-issue-anyway" /> : null}
      </Banner>
    );
    case "noConsent": return <Banner tone="warning" body={t("clinic.labOrders.err.noConsent")} testID="lab-fail-consent" />;
    case "featureOff": return <Banner tone="ink" body={t("clinic.labOrders.err.featureOff")} testID="lab-fail-feature" />;
    case "notAllowed": return <Banner tone="warning" body={t("clinic.labOrders.err.notAllowed")} />;
    case "hasResults": return <Banner tone="warning" body={t("clinic.labOrders.err.hasResults")} />;
    case "cancelled": return <Banner tone="warning" body={t("clinic.labOrders.err.cancelled")} />;
    case "notOwner": return <Banner tone="warning" body={t("clinic.labOrders.err.notOwner")} />;
    default: return <Banner tone="danger" body={t("clinic.labOrders.err.generic", { message: ar ? "" : f.message })} />;
  }
}

export default function LabOrders() {
  const { patientId } = useLocalSearchParams<{ patientId?: string }>();
  const { t, i18n } = useTranslation();
  const { lang, ar } = useLang();
  const toast = useToast();
  const qc = useQueryClient();
  const online = useOnline();
  const { boot } = useClinicBoot();
  const mayWrite = canSignClinical(boot);
  const pid = patientId ?? "";

  const pat = useRead<PatientRec>("clinic", `/patients/${pid}`, { enabled: !!pid });
  const list = useRead<LabOrderRow[]>("clinic", "/clinical/lab-orders", { query: { patientId: pid }, enabled: !!pid });
  const crit = useRead<CriticalAlert[]>("clinic", "/clinical/lab-orders/critical", { query: { status: "OPEN" }, enabled: !!pid });
  const clinics = useRead<{ id: string }[] | { items: { id: string }[] }>("clinic", "/clinics", { enabled: !!pid && mayWrite });
  const refresh = usePullRefresh({ refetch: () => Promise.all([list.refetch(), crit.refetch(), pat.refetch()]) });
  const openCrit = useMemo(() => openCriticalByOrder(crit.data), [crit.data]);
  const orders = useMemo(() => [...(list.data ?? [])].sort((a, b) => Number(openCrit.has(b.id)) - Number(openCrit.has(a.id))), [list.data, openCrit]);

  const [selId, setSelId] = useState<string | null>(null);
  const detail = useRead<Detail>("clinic", `/clinical/lab-orders/${selId ?? ""}`, { enabled: !!selId });
  const [mode, setMode] = useState<Mode | null>(null);
  const [form, setForm] = useState<OrderForm>(emptyOrderForm());
  const [draftId, setDraftId] = useState<string | null>(null);
  const [reason, setReason] = useState<AmendReason>("AMENDED");
  const [q, setQ] = useState("");
  const [fail, setFail] = useState<LabWriteFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelFor, setCancelFor] = useState<LabOrderRow | null>(null);
  const [cancelReason, setCancelReason] = useState<CancelReason>("CLINICAL_CHANGE"); const [cancelText, setCancelText] = useState("");
  const [ackNote, setAckNote] = useState("");

  const cat = useRead<CatalogueHit[]>("clinic", "/clinical/lab-orders/catalogue", { query: { q: q.trim() }, enabled: !!mode && q.trim().length >= 2 });
  const patientLabel = pat.data ? patientName(pat.data, lang) : "";
  const clinicList = Array.isArray(clinics.data) ? clinics.data : clinics.data?.items;
  const clinicId = pat.data?.homeBranchId ?? boot?.user.branchId ?? clinicList?.[0]?.id;

  const reload = () => qc.invalidateQueries({ queryKey: ["clinic"] });
  /** One write path for every clinical order action: offline = refuse (nothing queued); any failure is classified and shown, never retried silently. */
  const write = async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
    setFail(null);
    if (!canSendWrite(online)) { setFail({ kind: "offline" }); return undefined; }
    setBusy(true);
    try { return await fn(); } catch (e) { setFail(classifyLabError(e)); return undefined; } finally { setBusy(false); }
  };
  const closeForm = () => { setMode(null); setForm(emptyOrderForm()); setDraftId(null); setQ(""); setFail(null); };

  const openCreate = () => { setForm(emptyOrderForm()); setDraftId(null); setFail(null); setMode({ kind: "create" }); };
  const openEdit = (o: LabOrderRow, kind: "edit" | "amend") => { setForm(formFromOrder(o)); setDraftId(o.id); setFail(null); setReason("AMENDED"); setMode({ kind, order: o }); };

  /** Create (or reuse the saved draft) then issue. If issuing fails the draft stays and is listed as a draft: nothing is lost and nothing was sent. */
  const submit = async (acknowledgeDuplicates = false) => {
    if (!mode || !formValid(form)) return;
    const r = await write(async () => {
      if (mode.kind === "amend") { await api.post("clinic", `/clinical/lab-orders/${mode.order.id}/amend`, amendBody(form, reason, acknowledgeDuplicates)); return "amended" as const; }
      let id = draftId;
      if (mode.kind === "edit") await api.patch("clinic", `/clinical/lab-orders/${mode.order.id}`, updateBody(form)), id = mode.order.id;
      else if (!id) {
        if (!clinicId) throw Object.assign(new Error("clinic"), { __noClinic: true });
        const d = await api.post<{ id: string }>("clinic", "/clinical/lab-orders", createBody(form, { clinicId, patientId: pid }));
        id = d.id; setDraftId(id);
      }
      await api.post("clinic", `/clinical/lab-orders/${id}/issue`, acknowledgeDuplicates ? { acknowledgeDuplicates: true } : {});
      return "issued" as const;
    });
    if (!r) { void reload(); return; }
    haptic.success(); toast.show(t(r === "amended" ? "clinic.labOrders.amended" : "clinic.labOrders.issued")); closeForm(); setSelId(null); await reload();
  };
  const issueDraft = async (o: LabOrderRow) => {
    const r = await write(() => api.post("clinic", `/clinical/lab-orders/${o.id}/issue`, {}));
    if (r === undefined) { setSelId(o.id); return; }
    haptic.success(); toast.show(t("clinic.labOrders.issued")); setSelId(null); await reload();
  };
  const doCancel = async () => {
    if (!cancelFor || !cancelValid(cancelText)) return;
    const r = await write(() => api.post("clinic", `/clinical/lab-orders/${cancelFor.id}/cancel`, cancelBody(cancelReason, cancelText)));
    if (r === undefined) return;
    haptic.success(); toast.show(t("clinic.labOrders.cancelled")); setCancelFor(null); setCancelText(""); setSelId(null); await reload();
  };
  const doRepeat = async (o: LabOrderRow) => {
    const r = await write(() => api.post<LabOrderRow>("clinic", `/clinical/lab-orders/${o.id}/repeat`, {}));
    if (!r) return;
    toast.show(t("clinic.labOrders.repeated")); setSelId(null); await reload(); openEdit({ ...o, ...r, items: r.items ?? o.items, id: r.id }, "edit");
  };
  const doAck = async (a: CriticalAlert) => {
    const r = await write(() => api.post<{ alreadyAcknowledged?: boolean }>("clinic", `/clinical/lab-orders/critical/${a.id}/acknowledge`, ackBody(ackNote)));
    if (!r) return;
    haptic.success(); toast.show(t(r.alreadyAcknowledged ? "clinic.labOrders.critical.already" : "clinic.labOrders.critical.acked")); setAckNote(""); await reload();
  };

  const d = detail.data; const sel = orders.find((o) => o.id === selId) ?? d ?? null;
  const acts = sel ? labActions(sel, mayWrite) : null;
  const fmt = (iso?: string | null) => (iso ? `${formatDay(iso, i18n.language)} ${formatTime(iso, i18n.language)}` : "");
  const itemName = (i: { nameEn: string; nameAr?: string | null }) => (ar ? i.nameAr || i.nameEn : i.nameEn);
  const writeOff = !online;
  const catHits = q.trim().length >= 2 ? cat.data ?? [] : [];
  const noClinic = mode?.kind === "create" && !clinicId;

  if (!pid) return <Screen testID="clinic-lab-orders" title={t("clinic.labOrders.title")}><Title k="clinic.labOrders.title" /><Banner tone="ink" body={t("clinic.labOrders.needPatient")} /></Screen>;

  return (
    <Screen refresh={refresh} testID="clinic-lab-orders" title={t("clinic.labOrders.title")}>
      <Title k="clinic.labOrders.title" />
      {patientLabel ? <T variant="small" muted>{t("clinic.labOrders.forPatient", { name: patientLabel })}</T> : null}
      {writeOff ? <Banner tone="warning" body={t("clinic.labOrders.offline.banner")} testID="lab-offline" /> : null}
      {mayWrite ? <Button title={t("clinic.labOrders.new")} icon="flask" onPress={openCreate} disabled={writeOff} testID="lab-new" /> : null}
      <View style={{ gap: 10, marginTop: 12 }}>
        {list.isError && !list.data ? <ClinicError error={list.error} onRetry={() => void list.refetch()} /> : (
          <QueryView q={list} cached={list.fromCache} isEmpty={(x) => x.length === 0} empty={{ icon: "flask", title: t("clinic.labOrders.empty") }}>
            {() => <>{orders.map((o, i) => {
              const st = labUiStatus(o, openCrit.has(o.id));
              return (
                <FadeIn key={o.id} delay={Math.min(i, 5) * 40}>
                  <ListRow testID={`laborder-${o.id}`} icon={st === "critical" ? "alert" : "flask"} iconTone={st === "critical" ? "danger" : "ocean"} title={o.items.map(itemName).join("، ")}
                    subtitle={[t(`clinic.labOrders.priority.${o.labPriority ?? "ROUTINE"}`), o.performingLabName ?? o.preferredLabName].filter(Boolean).join(" · ")} meta={fmt(o.orderedAt ?? o.createdAt)}
                    badge={t(`clinic.labOrders.status.${st}`)} badgeTone={labStatusTone(st)} onPress={() => { haptic.tap(); setFail(null); setSelId(o.id); }} />
                </FadeIn>
              );
            })}</>}
          </QueryView>
        )}
      </View>

      {/* detail */}
      <Sheet visible={!!selId && !mode && !cancelFor} onClose={() => { setSelId(null); setFail(null); }} title={t("clinic.labOrders.title")} testID="laborder-sheet"
        footer={sel && acts ? (
          <View style={{ gap: 8 }}>
            {acts.issue ? <Button title={t("clinic.labOrders.issueDraft")} icon="check" onPress={() => void issueDraft(sel)} loading={busy} disabled={writeOff} testID="lab-issue" /> : null}
            <Row gap={8}>
              {acts.edit ? <Button small variant="secondary" title={t("clinic.labOrders.edit")} onPress={() => openEdit(sel, "edit")} disabled={writeOff} style={{ flex: 1 }} testID="lab-edit" /> : null}
              {acts.amend ? <Button small variant="secondary" title={t("clinic.labOrders.amend")} onPress={() => openEdit(sel, "amend")} disabled={writeOff} style={{ flex: 1 }} testID="lab-amend" /> : null}
              {acts.repeat ? <Button small variant="secondary" title={t("clinic.labOrders.repeat")} onPress={() => void doRepeat(sel)} disabled={writeOff} loading={busy} style={{ flex: 1 }} testID="lab-repeat" /> : null}
            </Row>
            {acts.cancel ? <Button small variant="secondary" title={t("clinic.labOrders.cancelOrder")} onPress={() => { setFail(null); setCancelFor(sel); }} disabled={writeOff} testID="lab-cancel" /> : null}
          </View>
        ) : undefined}>
        {sel ? (<>
          {fail ? <Failure f={fail} /> : null}
          <Badge tone={labStatusTone(labUiStatus(sel, openCrit.has(sel.id)))} label={t(`clinic.labOrders.status.${labUiStatus(sel, openCrit.has(sel.id))}`)} testID="laborder-status" />
          <KV k={t("clinic.labOrders.priority.label")} v={t(`clinic.labOrders.priority.${sel.labPriority ?? "ROUTINE"}`)} />
          <KV k={t("clinic.labOrders.collection.label")} v={t(`clinic.labOrders.collection.${sel.collectionType ?? "EITHER"}`)} />
          {sel.labVersion ? <KV k={t("clinic.labOrders.version", { n: sel.labVersion })} v={sel.snapshot ? (sel.snapshot.expired ? t("clinic.labOrders.expired") : t("clinic.labOrders.validUntil", { d: formatDay(sel.snapshot.validUntil, i18n.language) })) : ""} /> : null}
          {sel.performingLabName || sel.preferredLabName ? <KV k={t("clinic.labOrders.lab")} v={(sel.performingLabName ?? sel.preferredLabName)!} /> : null}
          {sel.labOrderNumber ? <KV k={t("clinic.labOrders.orderNo")} v={sel.labOrderNumber} /> : null}
          <SectionTitle title={t("clinic.labOrders.tests")} />
          {sel.items.map((it, i) => <Row key={it.id ?? i} gap={6} style={{ justifyContent: "space-between" }}><T style={{ flex: 1 }}>{itemName(it)}</T>{it.unmapped ? <Badge tone="muted" label={t("clinic.labOrders.unmapped")} /> : null}</Row>)}
          {sel.clinicalInfo ? <><SectionTitle title={t("clinic.labOrders.clinicalInfo")} /><T variant="small">{sel.clinicalInfo}</T></> : null}

          {(d?.criticalAlerts ?? []).filter((a) => a.status === "OPEN").map((a) => (
            <Banner key={a.id} tone="danger" title={t("clinic.labOrders.critical.title")} body={t("clinic.labOrders.critical.body", { level: a.level })} testID={`lab-critical-${a.id}`}>
              {mayWrite ? (<>
                <Field label={t("clinic.labOrders.critical.note")} value={ackNote} onChangeText={setAckNote} maxLength={500} testID="lab-ack-note" />
                <Button title={t("clinic.labOrders.critical.ack")} icon="check" onPress={() => void doAck(a)} loading={busy} disabled={writeOff} testID="lab-ack" />
              </>) : null}
            </Banner>
          ))}
          {(d?.criticalAlerts ?? []).filter((a) => a.status === "ACKNOWLEDGED").map((a) => <T key={a.id} variant="caption" muted>{t("clinic.labOrders.critical.doneAt", { d: fmt(a.acknowledgedAt) })}</T>)}

          <SectionTitle title={t("clinic.labOrders.results")} />
          {detail.isLoading ? <T variant="small" muted>…</T> : null}
          {d && !(d.labResults ?? []).length ? <T variant="small" muted>{t("clinic.labOrders.noResults")}</T> : null}
          {(d?.labResults ?? []).map((r) => (
            <View key={r.id} style={{ gap: 4 }} testID={`lab-report-${r.id}`}>
              <T variant="caption" muted>{[r.labName ? t("clinic.labOrders.resultFrom", { lab: r.labName }) : null, fmt(r.receivedAt)].filter(Boolean).join(" · ")}</T>
              {r.status === "WITHDRAWN" ? <Badge tone="warning" label={t("clinic.labOrders.withdrawn")} /> : null}
              {r.values.map((v) => <Row key={v.id} style={{ justifyContent: "space-between", opacity: r.status === "WITHDRAWN" || v.withdrawn ? 0.5 : 1 }}><T style={{ flex: 1 }}>{v.analyteName}</T><T weight="semibold">{valueText(v)} {v.unit ?? ""}{v.flag && v.flag !== "N" ? ` ${v.flag}` : ""}</T>{refText(v) ? <T variant="caption" muted> ({refText(v)})</T> : null}</Row>)}
            </View>
          ))}
        </>) : null}
      </Sheet>

      {/* create / edit draft / amend */}
      <Sheet visible={!!mode} onClose={closeForm} title={t(mode?.kind === "amend" ? "clinic.labOrders.amend" : mode?.kind === "edit" ? "clinic.labOrders.edit" : "clinic.labOrders.new")} testID="laborder-form"
        footer={<Button title={t("clinic.labOrders.saveIssue")} icon="check" onPress={() => void submit()} loading={busy} disabled={writeOff || !formValid(form) || noClinic} testID="lab-submit" />}>
        {writeOff ? <Banner tone="danger" body={t("clinic.labOrders.offline.blocked")} /> : null}
        {noClinic ? <Banner tone="warning" body={t("clinic.labOrders.err.clinic")} /> : null}
        {fail ? <Failure f={fail} onIssueAnyway={() => void submit(true)} /> : null}
        {draftId && mode?.kind === "create" && fail ? <T variant="caption" muted>{t("clinic.labOrders.draftSaved")}</T> : null}
        {mode?.kind === "amend" ? <Segmented value={reason} onChange={setReason} options={AMEND_REASONS.map((r) => ({ value: r, label: t(`clinic.labOrders.reason.${r}`) }))} /> : null}
        <Segmented value={form.priority} onChange={(v) => setForm({ ...form, priority: v })} options={PRIORITIES.map((p) => ({ value: p, label: t(`clinic.labOrders.priority.${p}`) }))} testID="lab-priority" />
        <Segmented value={form.collectionType} onChange={(v) => setForm({ ...form, collectionType: v })} options={COLLECTIONS.map((c) => ({ value: c, label: t(`clinic.labOrders.collection.${c}`) }))} testID="lab-collection" />
        <SectionTitle title={t("clinic.labOrders.tests")} />
        {form.tests.map((x, i) => (
          <Row key={`${x.catalogItemId ?? x.nameEn}-${i}`} gap={8} style={{ justifyContent: "space-between" }}>
            <View style={{ flex: 1 }}><T>{ar ? x.nameAr || x.nameEn : x.nameEn}</T>{!x.catalogItemId && !x.loincNum ? <T variant="caption" muted>{t("clinic.labOrders.freeFlag")}</T> : null}</View>
            <Button small variant="secondary" title={t("clinic.labOrders.remove")} onPress={() => setForm({ ...form, tests: removeTest(form.tests, i) })} testID={`lab-remove-${i}`} />
          </Row>
        ))}
        {!form.tests.length ? <T variant="small" muted>{t("clinic.labOrders.minOne")}</T> : null}
        <Field label={t("clinic.labOrders.searchTests")} value={q} onChangeText={setQ} autoCorrect={false} testID="lab-search" />
        {catHits.map((h) => (
          <ListRow key={h.catalogItemId} testID={`lab-hit-${h.catalogItemId}`} icon="flask" title={ar ? h.nameAr || h.nameEn : h.nameEn} subtitle={[h.code, h.loincNum].filter(Boolean).join(" · ")} badge={h.loincNum || h.labTestCode ? undefined : t("clinic.labOrders.unmapped")} badgeTone="muted"
            onPress={() => { setForm({ ...form, tests: addTest(form.tests, pickFromCatalogue(h)) }); setQ(""); }} />
        ))}
        {q.trim().length >= 2 && cat.data && !catHits.length ? <T variant="small" muted>{t("clinic.labOrders.noHits")}</T> : null}
        {q.trim().length >= 2 ? <Button small variant="secondary" title={t("clinic.labOrders.addFree", { name: q.trim() })} onPress={() => { setForm({ ...form, tests: addTest(form.tests, { nameEn: q.trim() }) }); setQ(""); }} testID="lab-add-free" /> : null}
        <Field label={`${t("clinic.labOrders.clinicalInfo")} (${t("clinic.labOrders.clinicalInfoHint")})`} value={form.clinicalInfo} onChangeText={(v) => setForm({ ...form, clinicalInfo: v })} maxLength={500} multiline testID="lab-info" />
      </Sheet>

      {/* cancel */}
      <Sheet visible={!!cancelFor} onClose={() => setCancelFor(null)} title={t("clinic.labOrders.cancelTitle")} testID="laborder-cancel"
        footer={<Row gap={8}><Button variant="secondary" title={t("clinic.labOrders.cancelKeep")} onPress={() => setCancelFor(null)} style={{ flex: 1 }} /><Button title={t("clinic.labOrders.cancelConfirm")} onPress={() => void doCancel()} loading={busy} disabled={writeOff || !cancelValid(cancelText)} style={{ flex: 1 }} testID="lab-cancel-yes" /></Row>}>
        {fail ? <Failure f={fail} /> : null}
        <T>{t("clinic.labOrders.cancelBody")}</T>
        <Segmented value={cancelReason} onChange={setCancelReason} options={CANCEL_REASONS.map((r) => ({ value: r, label: t(`clinic.labOrders.reason.${r}`) }))} />
        <Field label={t("clinic.labOrders.cancelWhy")} value={cancelText} onChangeText={setCancelText} maxLength={500} multiline testID="lab-cancel-text" />
      </Sheet>
    </Screen>
  );
}
