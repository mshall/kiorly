import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Banner, Row, Screen } from "@/components/ui";
import { ListRow, Progress, QueryView, StatTile } from "@/components/kit";
import { useQueue, useRead, usePullRefresh } from "@/hooks/useRead";
import { useOnline } from "@/offline/network";
import { formatTime } from "@/lib/format";
import { roundTone } from "@/modules/clinic/helpers";
import { useClinicBoot } from "@/modules/clinic/shared";
import { fieldKind, fieldOfflineOn, routeStats, sortRoute, type FieldVisit } from "@/modules/field/logic";

/** Field mode, today's route (gap S13): every home visit of the day for the signed-in nurse or physiotherapist, in order, with what is waiting to sync. */
export default function FieldToday() {
  const { t, i18n } = useTranslation(); const router = useRouter(); const { boot } = useClinicBoot(); const online = useOnline(); const queue = useQueue();
  const q = useRead<{ date: string; items: FieldVisit[] }>("clinic", "/home-visits/route", { refetchInterval: 60_000 });
  const refresh = usePullRefresh(q);
  const kind = fieldKind(boot as never); const offlineOn = fieldOfflineOn(boot as never);
  const waiting = queue.filter((o) => o.product === "clinic" && o.status === "pending").length;
  return (
    <Screen refresh={refresh} testID="field-today">
      <Stack.Screen options={{ title: t(`wcStaff.field.title.${kind}`) }} />
      <View style={{ gap: 12 }}>
        {!online ? <Banner tone="warning" body={offlineOn ? t("wcStaff.field.offlineQueued") : t("wcStaff.field.offlineBlocked")} testID="field-offline" /> : null}
        {waiting ? <ListRow testID="field-waiting" icon="sync" iconTone="warning" title={t("wcStaff.field.waiting", { count: waiting })} onPress={() => router.push("/sync" as never)} /> : null}
        <QueryView q={q} cached={q.fromCache} isEmpty={(d) => !d.items.length} empty={{ icon: "navigation", title: t("wcStaff.field.noVisits"), hint: t("wcStaff.field.noVisitsHint") }}>
          {(d) => { const st = routeStats(d.items); return <View style={{ gap: 10 }}>
            <Row gap={10}><StatTile label={t("wcStaff.field.open")} value={st.open} tone="ocean" icon="navigation" testID="field-open" /><StatTile label={t("wcStaff.field.done")} value={`${st.done}/${st.total}`} tone="success" icon="check" /></Row>
            <Progress value={st.total ? st.done / st.total : 0} tone="success" />
            {sortRoute(d.items).map((v, i) => <ListRow key={v.id} testID={`field-visit-${v.id}`} icon="pin" title={`${i + 1}. ${v.patient.name}`}
              subtitle={`${v.plannedStartsAt ? formatTime(v.plannedStartsAt, i18n.language) : ""}${v.district ? ` · ${v.district.replace(/-/g, " ")}` : ""}`}
              meta={v.address?.masked ? t("clinic.rounds.masked") : v.address?.line1} badge={t(`clinic.rounds.state.${v.state}`, { defaultValue: v.state })} badgeTone={roundTone(v.state)}
              onPress={() => router.push(`/clinic/field/${v.id}` as never)} />)}
          </View>; }}
        </QueryView>
      </View>
    </Screen>
  );
}
