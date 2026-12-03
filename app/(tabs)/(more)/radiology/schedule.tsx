import { useState } from "react";
import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Button, Card, Row, Screen, T } from "@/components/ui";
import { QueryView, SectionTitle } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { useSessions } from "@/auth/SessionProvider";
import ActionRow from "@/modules/radiology/ActionRow";
import { useAct } from "@/modules/radiology/useAct";
import { bookingActions, bookingPath, groupByEquipment, localTime, shiftDay, stateKnown, todayIso, type ScheduleRow } from "@/modules/radiology/logic";

interface BookingRow { id: string; state: string; modality: string; starts_at: string; ends_at: string; starts_local?: string; ends_local?: string; patient_name?: string; procedure?: string; equipment_id: string | null; equipment_name: string | null }

/** Day schedule per machine. Reception sees names and can confirm, check in, mark no-show or cancel; other roles see the anonymous schedule. The API decides who may do what. */
export default function RadiologySchedule() {
  const { t } = useTranslation();
  const router = useRouter();
  const { sessions } = useSessions();
  const canRegister = !!sessions.radiology?.bootstrap?.permissions?.includes("radiology.register");
  const [date, setDate] = useState(todayIso());
  const q = useRead<ScheduleRow[]>("radiology", canRegister ? "/bookings" : "/schedule", { query: { date } });
  const refresh = usePullRefresh(q);
  const act = useAct(async () => { await q.refetch(); });
  const rows: ScheduleRow[] = canRegister
    ? ((q.data ?? []) as unknown as BookingRow[]).filter((b) => b.equipment_id).map((b) => ({ booking_id: b.id, modality: b.modality, state: b.state, starts_at: b.starts_at, ends_at: b.ends_at, starts_local: b.starts_local, ends_local: b.ends_local, equipment_id: b.equipment_id!, equipment_name: b.equipment_name ?? "", patient_name: b.patient_name }))
    : (q.data ?? []);
  return (
    <Screen refresh={refresh} testID="radiology-schedule">
      <Stack.Screen options={{ title: t("tiles.radiology.schedule.title") }} />
      <Row gap={8} style={{ justifyContent: "space-between" }}>
        <Button small variant="secondary" title={t("radiology.prevDay")} onPress={() => setDate(shiftDay(date, -1))} testID="day-prev" />
        <T weight="semibold" forceLatin testID="day-label">{date}</T>
        <Button small variant="secondary" title={t("radiology.nextDay")} onPress={() => setDate(shiftDay(date, 1))} testID="day-next" />
      </Row>
      {act.error ? <Banner tone="danger" body={act.error} testID="act-error" /> : null}
      <QueryView q={q} cached={q.fromCache} isEmpty={() => !rows.length} empty={{ icon: "calendar", title: t("radiology.scheduleEmpty") }}>
        {() => <View style={{ gap: 10 }}>{groupByEquipment(rows).map((g) => (
          <View key={g.id} style={{ gap: 6 }} testID={`equipment-${g.id}`}>
            <SectionTitle title={g.name} />
            {g.items.map((r) => (
              <Card key={r.booking_id} style={{ gap: 6 }} testID={`slot-${r.booking_id}`}>
                <Row style={{ justifyContent: "space-between" }}>
                  <T weight="semibold" forceLatin>{`${localTime(r)} - ${localTime(r, true, r)}`}</T>
                  <Badge tone="ocean" label={r.modality} />
                </Row>
                {r.patient_name ? <T>{r.patient_name}</T> : null}
                <T variant="small" muted>{stateKnown(r.state) ? t(`radiology.state.${r.state}`) : t("radiology.state.OTHER")}</T>
                {canRegister ? <Button small variant="secondary" icon="card" title={t("deskPay.open")} onPress={() => router.push({ pathname: "/pay/collect", params: { product: "radiology", id: r.booking_id, title: r.patient_name ?? r.modality } } as never)} testID={`pay-open-${r.booking_id}`} /> : null}
                <ActionRow acts={bookingActions(r.state, canRegister).map((a) => ({ ...a, path: bookingPath(a, r.booking_id) }))} busy={act.busy} onRun={(a) => void act.run(a.key, "post", a.path)} testID={`acts-${r.booking_id}`} />
              </Card>
            ))}
          </View>))}</View>}
      </QueryView>
    </Screen>
  );
}
