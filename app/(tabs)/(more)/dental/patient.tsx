import { useState } from "react";
import { View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Screen, T } from "@/components/ui";
import { QueryView, Segmented } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import BillingPanel from "@/modules/dental/BillingPanel";
import type { Summary } from "@/modules/dental/work";
import { ChartPanel, NotesPanel, PlansPanel, type PanelCtx } from "@/modules/dental/panels";
import { PerioPanel } from "@/modules/dental/PerioPanel";

type Tab = "chart" | "gums" | "plans" | "billing" | "notes";
/** One patient: medical alerts first, then the chart, gum chart, treatment plans and notes. Every write goes to the dental API and is checked there. */
export default function DentalPatient() {
  const { t } = useTranslation(); const { ref } = useLocalSearchParams<{ ref?: string }>(); const [tab, setTab] = useState<Tab>("chart"); const r = String(ref ?? "");
  const res = useRead<Summary>("dental", `/patients/${encodeURIComponent(r)}/summary`, { enabled: !!r }); const refresh = usePullRefresh(res);
  return <Screen refresh={refresh} testID="dental-patient"><Stack.Screen options={{ title: t("tiles.dental.patients.title") }} />
    <QueryView q={res} cached={res.fromCache}>{(s) => { const ctx: PanelCtx = { ref: r, summary: s, reload: () => void res.refetch(), minor: s.patient.age < 21 }; return <View style={{ gap: 12 }}>
      <T variant="h2" weight="semibold">{s.patient.profile?.fullName ?? s.patient.patientRef}</T><T variant="small" muted forceLatin>{s.patient.patientRef}</T>
      {s.patient.alerts.length ? <Banner tone="danger" title={t("dental.w.patient.alerts")} testID="alerts" children={<View style={{ gap: 4, flexDirection: "row", flexWrap: "wrap" }}>{s.patient.alerts.map((a, i) => <Badge key={i} tone={a.kind === "ALLERGY" || a.kind === "ANTICOAGULANT" ? "danger" : "warning"} label={a.text} />)}</View>} /> : null}
      <Segmented<Tab> testID="patient-tabs" value={tab} onChange={setTab} options={(["chart", "gums", "plans", "billing", "notes"] as const).map((k) => ({ value: k, label: t(`dental.w.patient.${k}`) }))} />
      {tab === "chart" ? <ChartPanel {...ctx} /> : tab === "gums" ? <PerioPanel {...ctx} /> : tab === "plans" ? <PlansPanel {...ctx} /> : tab === "billing" ? <BillingPanel patientRef={r} /> : <NotesPanel {...ctx} />}</View>; }}</QueryView>
  </Screen>;
}
