import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Banner, Button, Card, Field, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { QueryView, SectionTitle } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { useOnline } from "@/offline/network";
import { api } from "@/api/client";
import { haptic } from "@/lib/haptics";
import { formatDay, formatTime } from "@/lib/format";
import { Title } from "@/modules/clinic/shared";
import { administrationBody, canRecord, classifyMarError, orderActive, type Administration, type DoctorOrder, type MarFailure, type OrderLine } from "@/modules/clinic/mar";

/** Nurse medication administration for one home-visit patient: doctor's orders, recent doses, record a dose. Every safety check runs on the server; offline sends nothing. */
export default function Medications() {
  const { patientId, appointmentId } = useLocalSearchParams<{ patientId?: string; appointmentId?: string }>();
  const { t, i18n } = useTranslation(); const lang = i18n.language;
  const toast = useToast(); const qc = useQueryClient(); const online = useOnline();
  const pid = patientId ?? "";
  const orders = useRead<{ items: DoctorOrder[] }>("clinic", `/nurse/mar/patients/${encodeURIComponent(pid)}/orders`, { enabled: !!pid });
  const given = useRead<{ items: Administration[] }>("clinic", `/nurse/mar/patients/${encodeURIComponent(pid)}/administrations`, { enabled: !!pid });
  const refresh = usePullRefresh({ refetch: () => Promise.all([orders.refetch(), given.refetch()]) });
  const [sel, setSel] = useState<{ order: DoctorOrder; line: OrderLine } | null>(null);
  const [witness, setWitness] = useState(""); const [busy, setBusy] = useState(false); const [fail, setFail] = useState<MarFailure | null>(null);

  if (!pid) return <Screen testID="clinic-mar" title={t("clinic.mar.title")}><Title k="clinic.mar.title" /><Banner tone="ink" body={t("clinic.mar.needPatient")} /></Screen>;
  const record = async () => {
    if (!sel) return; setFail(null);
    if (!online) { setFail("offline"); return; }
    setBusy(true);
    try { await api.post("clinic", "/nurse/mar/administrations", administrationBody({ patientId: pid, order: sel.order, line: sel.line, appointmentId, witnessName: witness })); haptic.success(); toast.show(t("clinic.mar.recorded")); setSel(null); setWitness(""); await qc.invalidateQueries({ queryKey: ["clinic"] }); }
    catch (e) { setFail(classifyMarError(e)); } finally { setBusy(false); }
  };
  const errText = (f: MarFailure) => (f === "offline" ? t("clinic.mar.offline") : t(`clinic.mar.err.${f}`));
  const off = fail === "featureOff" || (orders.error as { code?: string; details?: { errorCode?: string } } | null)?.details?.errorCode === "FEATURE_DISABLED";
  return (
    <Screen refresh={refresh} testID="clinic-mar" title={t("clinic.mar.title")}>
      <Title k="clinic.mar.title" />
      {!online ? <Banner tone="warning" body={t("clinic.mar.offline")} testID="mar-offline" /> : null}
      {off ? <Banner tone="ink" body={t("clinic.mar.err.featureOff")} testID="mar-feature-off" /> : null}
      <SectionTitle title={t("clinic.mar.orders")} />
      <QueryView q={orders} cached={orders.fromCache} isEmpty={(d) => !d.items.length} empty={{ icon: "pill", title: t("clinic.mar.noOrders") }}>
        {(d) => <View style={{ gap: 8 }}>{d.items.map((o) => { const active = orderActive(o); return (
          <Card key={o.id} style={{ gap: 6, opacity: active ? 1 : 0.6 }} testID={`mar-order-${o.id}`}>
            <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}><T variant="small" muted>{t("clinic.mar.by", { name: o.prescriberName, date: formatDay(o.expiresOn, lang) })}</T>
              <Row gap={4}>{o.controlled ? <Badge tone="warning" label={t("clinic.mar.controlled")} /> : null}{!active ? <Badge tone="muted" label={o.status !== "ACTIVE" ? t("clinic.mar.revoked") : t("clinic.mar.expired")} /> : null}</Row></Row>
            {(o.lines ?? []).map((l, i) => (
              <View key={i} style={{ gap: 4 }}>
                <T weight="semibold">{l.medicineName}</T>
                <T variant="small" muted>{[l.dose, l.route, l.frequency].filter(Boolean).join(" · ")}</T>
                {active ? <Button small variant="secondary" icon="check" title={t("clinic.mar.record")} disabled={!online} onPress={() => { setFail(null); setSel({ order: o, line: l }); }} testID={`mar-record-${o.id}-${i}`} /> : null}
              </View>
            ))}
          </Card>); })}</View>}
      </QueryView>
      <SectionTitle title={t("clinic.mar.given")} />
      <QueryView q={given} cached={given.fromCache} isEmpty={(d) => !d.items.length} empty={{ icon: "clock", title: t("clinic.mar.noGiven") }}>
        {(d) => <View style={{ gap: 6 }}>{d.items.slice(0, 20).map((a) => <Row key={a.id} style={{ justifyContent: "space-between" }} testID={`mar-given-${a.id}`}><T style={{ flex: 1 }}>{a.medicineName} · {a.dose}</T><T variant="caption" muted>{formatDay(a.administeredAt, lang)} {formatTime(a.administeredAt, lang)}</T></Row>)}</View>}
      </QueryView>
      <Sheet visible={!!sel} onClose={() => setSel(null)} title={t("clinic.mar.recordTitle")} testID="mar-sheet"
        footer={<Button title={t("clinic.mar.confirm")} icon="check" onPress={() => void record()} loading={busy} disabled={!online || !sel || !canRecord(sel.order, sel.line, witness)} testID="mar-confirm" />}>
        {sel ? (<>
          {fail ? <Banner tone={fail === "ALLERGY_CONFLICT" ? "danger" : "warning"} body={errText(fail)} testID={`mar-fail-${fail}`} /> : null}
          {!sel.line.dose || !sel.line.route ? <Banner tone="ink" body={t("clinic.mar.missingDoseRoute")} /> : <T>{t("clinic.mar.recordBody", { name: sel.line.medicineName, dose: sel.line.dose, route: sel.line.route })}</T>}
          {sel.order.controlled ? <Field label={t("clinic.mar.witness")} value={witness} onChangeText={setWitness} maxLength={120} testID="mar-witness" /> : null}
        </>) : null}
      </Sheet>
    </Screen>
  );
}
