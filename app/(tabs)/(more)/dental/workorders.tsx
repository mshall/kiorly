import { useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, Field, Row, Screen, Sheet, T } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { sortWorkOrders, workOrderStateKnown, type WorkOrderRow } from "@/modules/dental/product";
import { post, woNext } from "@/modules/dental/work";
import { OfflineNote, useDental, useWrite } from "@/modules/dental/shared";
import { ApiError } from "@/api/errors";

/** Dental lab work orders: move an order along (send, received, try-in, complete, remake). No patient details are returned by the API or shown. Sending a physical impression needs its disinfection recorded first (a safety control, no override). */
export default function DentalWorkOrders() {
  const { t } = useTranslation(); const d = useDental(); const w = useWrite();
  const q = useRead<WorkOrderRow[]>("dental", "/mobile/work-orders"); const refresh = usePullRefresh(q);
  const [disinfect, setDisinfect] = useState<WorkOrderRow | null>(null); const [agent, setAgent] = useState(""); const [remake, setRemake] = useState<WorkOrderRow | null>(null); const [reason, setReason] = useState(""); const [blocked, setBlocked] = useState<string | null>(null);
  const move = async (o: WorkOrderRow, e: string, note?: string) => {
    const r = await w.run(async () => { try { return await post(`/work-orders/${o.id}/events/${e}`, note ? { note } : {}); } catch (x) { if (x instanceof ApiError && x.code === "DISINFECTION_REQUIRED") { setBlocked(o.id); setDisinfect(o); return null; } throw x; } }, t("dental.w.wo.moved"));
    if (r) void q.refetch();
  };
  return <Screen refresh={refresh} testID="dental-workorders"><Stack.Screen options={{ title: t("tiles.dental.workorders.title") }} /><OfflineNote online={w.online} />
    <T variant="caption" muted>{t("dental.w.wo.note")}</T>
    <QueryView q={q} cached={q.fromCache} isEmpty={(x) => !x.length} empty={{ icon: "clipboard", title: t("dental.workorders.empty") }}>
      {(rows) => <View style={{ gap: 8 }}>{sortWorkOrders(rows).map((o) => (
        <Card key={o.id} style={{ gap: 6 }} testID={`workorder-${o.id}`}>
          <Row style={{ justifyContent: "space-between" }}><T weight="semibold" forceLatin>{o.id}</T><Badge tone={o.overdue ? "danger" : "ocean"} label={o.overdue ? t("dental.workorders.overdue") : t(`dental.workorders.state.${workOrderStateKnown(o.state) ? o.state : "OTHER"}`)} /></Row>
          <T variant="small" muted>{`${t(`dental.workorders.vendor${o.vendorKind === "IN_HOUSE" ? "IN_HOUSE" : "EXTERNAL"}`)} · ${t("dental.workorders.due")} ${o.dueAt.slice(0, 10)} · ${t("dental.workorders.items")} ${o.items}${o.remakes ? ` · ${t("dental.workorders.remakes")} ${o.remakes}` : ""}`}</T>
          {d.can("dental.lab.manage") ? <Row style={{ flexWrap: "wrap" }}>{woNext(o.state).map((e) => <Button key={e} small variant={e === "request_remake" ? "secondary" : "primary"} title={t(`dental.w.wo.${e}`)} testID={`wo-${e}-${o.id}`} loading={w.busy} onPress={() => (e === "request_remake" ? setRemake(o) : void move(o, e))} />)}</Row> : null}
        </Card>))}</View>}
    </QueryView>
    <Sheet visible={!!disinfect} onClose={() => setDisinfect(null)} title={t("dental.w.wo.disinfect")} testID="disinfect-sheet" footer={<Button title={t("dental.w.save")} testID="disinfect-save" loading={w.busy} onPress={async () => { const o = disinfect; if (!o || !agent.trim()) return; if (await w.run(() => post(`/work-orders/${o.id}/disinfect`, { agent: agent.trim() }), t("dental.w.saved"))) { setDisinfect(null); setBlocked(null); setAgent(""); void move(o, "send"); } }} />}>
      <View style={{ gap: 8 }}>{blocked ? <T testID="disinfect-needed">{t("dental.w.wo.disinfectFirst")}</T> : null}<Field label={t("dental.w.wo.agent")} value={agent} onChangeText={setAgent} testID="disinfect-agent" /></View></Sheet>
    <Sheet visible={!!remake} onClose={() => setRemake(null)} title={t("dental.w.wo.request_remake")} testID="remake-sheet" footer={<Button title={t("dental.w.wo.request_remake")} testID="remake-save" loading={w.busy} onPress={async () => { const o = remake; if (!o || !reason.trim()) return; setRemake(null); const n = reason.trim(); setReason(""); await move(o, "request_remake", n); }} />}>
      <Field label={t("dental.w.wo.reason")} value={reason} onChangeText={setReason} multiline testID="remake-reason" /></Sheet>
  </Screen>;
}
