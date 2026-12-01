import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Screen } from "@/components/ui";
import { ListRow, QueryView } from "@/components/kit";
import { Button, Row } from "@/components/ui";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { post, type RecallRow } from "@/modules/dental/work";
import { OfflineNote, useWrite } from "@/modules/dental/shared";

/** Patients due back. A reminder is queued only for patients who agreed to messages; otherwise the screen says to call. */
export default function DentalRecalls() {
  const { t } = useTranslation(); const router = useRouter(); const w = useWrite();
  const res = useRead<{ recalls: RecallRow[] }>("dental", "/recalls", { query: { status: "open" } }); const refresh = usePullRefresh(res);
  const remind = async (r: RecallRow) => { const x = await w.run(() => post<{ queued: boolean }>(`/recalls/${r.id}/remind`, {})); if (x) { void res.refetch(); w.run(async () => null, x.queued ? t("dental.w.recalls.sent") : t("dental.w.recalls.noOptIn")); } };
  return <Screen refresh={refresh} testID="dental-recalls"><Stack.Screen options={{ title: t("tiles.dental.recalls.title") }} /><OfflineNote online={w.online} />
    <QueryView q={res} cached={res.fromCache} isEmpty={(d) => !d.recalls.length} empty={{ icon: "clock", title: t("dental.w.recalls.empty"), hint: t("dental.w.recalls.emptyHint") }}>{(d) => <>{d.recalls.map((r) => <ListRow key={r.id} testID={`recall-${r.id}`} title={r.patientName} subtitle={`${t(`dental.w.recalls.kind.${r.recall.kind}`)} · ${t("dental.w.recalls.due", { d: r.recall.dueOn })}`} badge={r.overdue ? t("dental.w.recalls.overdue") : undefined} badgeTone="danger" onPress={() => router.push({ pathname: "/dental/patient", params: { ref: r.patientRef } })}
      trailing={<Row><Button small variant="secondary" title={t("dental.w.recalls.remind")} testID={`remind-${r.id}`} loading={w.busy} onPress={() => void remind(r)} /></Row>} />)}</>}</QueryView>
  </Screen>;
}
