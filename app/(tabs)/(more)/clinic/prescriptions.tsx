import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Banner, Button, Field, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { FadeIn, KV, ListRow, QueryView, Segmented } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { api } from "@/api/client";
import { ApiError } from "@/api/errors";
import { haptic } from "@/lib/haptics";
import { formatDay } from "@/lib/format";
import { ClinicError, Title, useClinicBoot, useLang } from "@/modules/clinic/shared";
import { canSign, nameOf } from "@/modules/clinic/helpers";
import { useOnline } from "@/offline/network";
import { RX_CANCEL_CODES, canCancelRx, classifyRxCancelError, rxCancelBody, rxCancelValid, rxHeadline, type RxCancelCode, type RxState } from "@/modules/clinic/erx";

interface Rx { encounterId: string; status: string; visitType?: string; updatedAt: string; signedAt?: string | null; patient: { id: string; mrn: string; name: string; nameAr?: string }; clinician?: { displayName: string }; diagnoses: { labelEn?: string; labelAr?: string; icd10Code?: string }[]; medications: { id: string; drugName: string; dosage?: string; route?: string; safetyOverride?: boolean; unverified?: boolean }[] }

export default function Prescriptions() {
  const { t, i18n } = useTranslation();
  const { lang, ar } = useLang();
  const toast = useToast();
  const qc = useQueryClient();
  const { boot } = useClinicBoot();
  const [tab, setTab] = useState<"pending" | "signed">("pending");
  const q = useRead<{ items: Rx[] }>("clinic", "/mobile/prescriptions", { query: { status: tab } });
  const refresh = usePullRefresh(q);
  const [sel, setSel] = useState<Rx | null>(null); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const mayWrite = canSign(boot);
  const online = useOnline();
  const erx = useRead<RxState>("clinic", `/encounters/${sel?.encounterId ?? ""}/prescription/state`, { enabled: !!sel && tab === "signed" });
  const [cancelOpen, setCancelOpen] = useState(false); const [cReason, setCReason] = useState<RxCancelCode>("CLINICAL_CHANGE"); const [cText, setCText] = useState(""); const [cErr, setCErr] = useState<string | null>(null);
  const doCancelRx = async () => {
    if (!sel || !rxCancelValid(cText)) return;
    if (!online) { setCErr("offline"); return; }
    setBusy(true); setCErr(null);
    try { await api.post("clinic", `/encounters/${sel.encounterId}/prescription/cancel`, rxCancelBody(cReason, cText)); haptic.success(); toast.show(t("clinic.erx.cancelled")); setCancelOpen(false); setCText(""); await qc.invalidateQueries({ queryKey: ["clinic"] }); }
    catch (e) { setCErr(classifyRxCancelError(e)); } finally { setBusy(false); }
  };
  const sign = async () => {
    if (!sel) return; setBusy(true);
    try { await api.post("clinic", `/mobile/prescriptions/${sel.encounterId}/sign`, {}); haptic.success(); toast.show(t("clinic.rx.signed")); setConfirm(false); setSel(null); await qc.invalidateQueries({ queryKey: ["clinic"] }); }
    catch (e) { const er = e as ApiError; toast.show(er.code === "ALREADY_SIGNED" ? t("clinic.rx.already") : er.status === 403 ? t("common.notAllowed") : er.message, "error"); setConfirm(false); } finally { setBusy(false); }
  };
  return (
    <Screen refresh={refresh} testID="clinic-rx" title={t("tiles.clinic.prescriptions.title")}>
      <Title k="tiles.clinic.prescriptions.title" />
      <Segmented value={tab} onChange={setTab} options={[{ value: "pending", label: t("clinic.rx.pending") }, { value: "signed", label: t("clinic.rx.signedTab") }]} />
      <View style={{ gap: 10, marginTop: 12 }}>
        {q.isError && !q.data ? <ClinicError error={q.error} onRetry={() => void q.refetch()} /> : (
          <QueryView q={q} cached={q.fromCache} isEmpty={(d) => d.items.length === 0} empty={{ icon: "pill", title: t("clinic.rx.empty") }}>
            {(d) => <>{d.items.map((r, i) => (
              <FadeIn key={r.encounterId} delay={Math.min(i, 5) * 40}>
                <ListRow testID={`rx-${r.encounterId}`} icon="pill" iconTone={tab === "pending" ? "warning" : "success"} title={nameOf(r.patient, lang)}
                  subtitle={r.medications.map((m) => m.drugName).join("، ")} meta={formatDay(r.signedAt ?? r.updatedAt, i18n.language)}
                  badge={`${r.medications.length}`} badgeTone={r.medications.some((m) => m.safetyOverride || m.unverified) ? "warning" : "muted"} onPress={() => { haptic.tap(); setSel(r); }} />
              </FadeIn>
            ))}</>}
          </QueryView>
        )}
      </View>
      <Sheet visible={!!sel && !confirm && !cancelOpen} onClose={() => setSel(null)} title={sel ? nameOf(sel.patient, lang) : ""} testID="rx-sheet"
        footer={sel && tab === "pending" && mayWrite ? <Button title={t("clinic.rx.sign")} icon="check" onPress={() => setConfirm(true)} testID="rx-sign" /> : undefined}>
        {sel ? (<>
          <T variant="small" muted>{sel.patient.mrn} · {sel.visitType}</T>
          {sel.medications.map((m) => (
            <View key={m.id} style={{ gap: 4 }}><KV k={m.drugName} v={[m.dosage, m.route].filter(Boolean).join(" · ")} />{m.safetyOverride ? <Badge tone="warning" label={t("clinic.rx.override")} /> : null}{m.unverified ? <Badge tone="warning" label={t("clinic.rx.unverified")} /> : null}</View>
          ))}
          {sel.diagnoses.length ? <T variant="small">{sel.diagnoses.map((d) => (ar ? d.labelAr : d.labelEn) ?? d.labelEn).join("، ")}</T> : null}
          {tab === "signed" && erx.data ? (
            <View style={{ gap: 6 }} testID="erx-state">
              <Badge tone={rxHeadline(erx.data) === "cancelled" ? "danger" : rxHeadline(erx.data) === "awaitingResign" ? "warning" : "success"} label={t(`clinic.erx.headline.${rxHeadline(erx.data)}`)} testID="erx-headline" />
              <T variant="caption" muted>{erx.data.sentToPharmacy ? t("clinic.erx.sent") : t("clinic.erx.notSent")}</T>
              {erx.data.versions.map((v) => <Row key={v.version} style={{ justifyContent: "space-between" }}><T variant="small">{t("clinic.erx.version", { n: v.version })} · {t(`clinic.erx.status.${v.status}`, { defaultValue: v.status })}</T><T variant="caption" muted>{v.cancelledAt ? t("clinic.erx.cancelledOn", { d: formatDay(v.cancelledAt, i18n.language) }) : t("clinic.erx.issuedOn", { d: formatDay(v.issuedAt, i18n.language) })}</T></Row>)}
              {canCancelRx(erx.data, mayWrite) ? <Button small variant="secondary" title={t("clinic.erx.cancel")} onPress={() => { setCErr(null); setCancelOpen(true); }} testID="erx-cancel" /> : null}
            </View>
          ) : null}
          {tab === "pending" && !mayWrite ? <Banner tone="ink" body={t("clinic.rx.readOnly")} /> : null}
        </>) : null}
      </Sheet>
      <Sheet visible={confirm} onClose={() => setConfirm(false)} title={t("clinic.rx.confirmTitle")} testID="rx-confirm" footer={<Row gap={8}><Button variant="secondary" title={t("common.cancel")} onPress={() => setConfirm(false)} style={{ flex: 1 }} /><Button title={t("clinic.rx.sign")} onPress={() => void sign()} loading={busy} style={{ flex: 1 }} testID="rx-confirm-yes" /></Row>}>
        <T>{t("clinic.rx.confirmBody", { name: sel ? nameOf(sel.patient, lang) : "" })}</T>
      </Sheet>
      <Sheet visible={cancelOpen} onClose={() => setCancelOpen(false)} title={t("clinic.erx.cancelTitle")} testID="erx-cancel-sheet"
        footer={<Row gap={8}><Button variant="secondary" title={t("clinic.erx.cancelKeep")} onPress={() => setCancelOpen(false)} style={{ flex: 1 }} /><Button title={t("clinic.erx.cancelConfirm")} onPress={() => void doCancelRx()} loading={busy} disabled={!online || !rxCancelValid(cText)} style={{ flex: 1 }} testID="erx-cancel-confirm" /></Row>}>
        {!online ? <Banner tone="danger" body={t("clinic.erx.err.offline")} /> : null}
        {cErr ? <Banner tone="warning" body={t(`clinic.erx.err.${cErr}`)} testID="erx-cancel-error" /> : null}
        <T>{t("clinic.erx.cancelBody")}</T>
        <Segmented value={cReason} onChange={setCReason} options={RX_CANCEL_CODES.slice(0, 3).map((r) => ({ value: r, label: t(`clinic.erx.reason.${r}`) }))} />
        <Segmented value={cReason} onChange={setCReason} options={RX_CANCEL_CODES.slice(3).map((r) => ({ value: r, label: t(`clinic.erx.reason.${r}`) }))} />
        <Field label={t("clinic.erx.cancelWhy")} value={cText} onChangeText={setCText} maxLength={500} multiline testID="erx-cancel-text" />
      </Sheet>
    </Screen>
  );
}
