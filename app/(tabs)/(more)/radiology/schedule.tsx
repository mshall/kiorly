import { useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, Row, Screen, T } from "@/components/ui";
import { QueryView, SectionTitle } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { groupByEquipment, hhmm, shiftDay, stateKnown, todayIso, type ScheduleRow } from "@/modules/radiology/logic";

/** Read-only day schedule per equipment. No patient details are returned by the API or shown here. */
export default function RadiologySchedule() {
  const { t } = useTranslation();
  const [date, setDate] = useState(todayIso());
  const q = useRead<ScheduleRow[]>("radiology", "/schedule", { query: { date } });
  const refresh = usePullRefresh(q);
  return (
    <Screen refresh={refresh} testID="radiology-schedule">
      <Stack.Screen options={{ title: t("tiles.radiology.schedule.title") }} />
      <Row gap={8} style={{ justifyContent: "space-between" }}>
        <Button small variant="secondary" title={t("radiology.prevDay")} onPress={() => setDate(shiftDay(date, -1))} testID="day-prev" />
        <T weight="semibold" forceLatin testID="day-label">{date}</T>
        <Button small variant="secondary" title={t("radiology.nextDay")} onPress={() => setDate(shiftDay(date, 1))} testID="day-next" />
      </Row>
      <QueryView q={q} cached={q.fromCache} isEmpty={(d) => !d.length} empty={{ icon: "calendar", title: t("radiology.scheduleEmpty") }}>
        {(d) => <View style={{ gap: 10 }}>{groupByEquipment(d).map((g) => (
          <View key={g.id} style={{ gap: 6 }} testID={`equipment-${g.id}`}>
            <SectionTitle title={g.name} />
            {g.items.map((r) => (
              <Card key={r.booking_id} style={{ gap: 6 }} testID={`slot-${r.booking_id}`}>
                <Row style={{ justifyContent: "space-between" }}>
                  <T weight="semibold" forceLatin>{`${hhmm(r.starts_at)} - ${hhmm(r.ends_at)}`}</T>
                  <Badge tone="ocean" label={r.modality} />
                </Row>
                <T variant="small" muted>{stateKnown(r.state) ? t(`radiology.state.${r.state}`) : t("radiology.state.OTHER")}</T>
              </Card>
            ))}
          </View>))}</View>}
      </QueryView>
    </Screen>
  );
}
