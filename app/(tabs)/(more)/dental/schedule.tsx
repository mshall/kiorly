import { useMemo, useState } from "react";
import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, Row, Screen, T } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { formatDayLong, formatTime } from "@/lib/format";
import { apptActions, apptTone, byChair, dayRange, post, type Appt, type Chair } from "@/modules/dental/work";
import { OfflineNote, useDental, useWrite } from "@/modules/dental/shared";

/** Today's visits by chair, with the next step on each (confirm, check in, seat, complete). The server enforces the order and who may complete a visit. */
export default function DentalSchedule() {
  const { t, i18n } = useTranslation(); const router = useRouter(); const d = useDental(); const w = useWrite();
  const [offset, setOffset] = useState(0); const day = useMemo(() => dayRange(new Date(Date.now() + offset * 86_400_000)), [offset]);
  const chairs = useRead<{ chairs: Chair[] }>("dental", "/chairs"); const appts = useRead<{ appointments: Appt[] }>("dental", "/appointments", { query: day });
  const refresh = usePullRefresh(appts, async () => { await chairs.refetch(); });
  const go = async (a: Appt, event: string) => { if (await w.run(() => post(`/appointments/${a.id}/events/${event}`, { expectedRev: a.rev }), t("dental.w.saved"))) void appts.refetch(); };
  return <Screen refresh={refresh} testID="dental-schedule"><Stack.Screen options={{ title: t("tiles.dental.schedule.title") }} />
    <OfflineNote online={w.online} />
    <Row style={{ justifyContent: "space-between" }}><Button small variant="secondary" title={i18n.dir() === "rtl" ? "\u200E›" : "\u200E‹"} accessibilityLabel={t("dental.w.schedule.prevDay")} onPress={() => setOffset((x) => x - 1)} testID="prev-day" /><T weight="semibold" testID="day-label">{formatDayLong(day.from, i18n.language)}</T><Button small variant="secondary" title={i18n.dir() === "rtl" ? "\u200E‹" : "\u200E›"} accessibilityLabel={t("dental.w.schedule.nextDay")} onPress={() => setOffset((x) => x + 1)} testID="next-day" /></Row>
    <QueryView q={chairs} cached={chairs.fromCache} isEmpty={(c) => !c.chairs.length} empty={{ icon: "calendar", title: t("dental.w.schedule.noChairs") }}>{({ chairs: cs }) =>
      <QueryView q={appts} cached={appts.fromCache}>{({ appointments }) => appointments.length === 0 && cs.length > 0 && false ? null : <View style={{ gap: 12 }}>
        {byChair(appointments, cs.filter((c) => c.status === "ACTIVE")).map(({ chair, appts: list }) => <View key={chair.id} style={{ gap: 8 }} testID={`chair-${chair.id}`}><T weight="semibold">{chair.label}</T>
          {list.length === 0 ? <T variant="small" muted>{t("dental.w.schedule.free")}</T> : list.map((a) => <Card key={a.id} style={{ gap: 6 }} testID={`appt-${a.id}`}>
            <Row style={{ justifyContent: "space-between" }}><T weight="semibold" forceLatin>{formatTime(a.appointment.start, i18n.language)} – {formatTime(a.appointment.end, i18n.language)}</T><Badge tone={apptTone(a.appointment.state.state)} label={t(`dental.w.state.${a.appointment.state.state}`)} /></Row>
            <T>{a.patientName}</T><T variant="small" muted>{a.appointment.reason}</T>
            <Row style={{ flexWrap: "wrap" }}>{apptActions(a.appointment.state.state, d.perms).map((x) => <Button key={x.event} small title={t(`dental.w.schedule.${x.key}`)} testID={`${x.event}-${a.id}`} loading={w.busy} onPress={() => void go(a, x.event)} />)}
              <Button small variant="secondary" title={t("dental.w.schedule.open")} testID={`open-${a.id}`} onPress={() => router.push({ pathname: "/dental/patient", params: { ref: a.appointment.patientRef } })} /></Row></Card>)}</View>)}
        {appointments.length === 0 ? <T muted testID="no-visits">{t("dental.w.schedule.empty")}</T> : null}</View>}</QueryView>}</QueryView>
  </Screen>;
}
