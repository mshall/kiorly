import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Card, Row, Screen, T } from "@/components/ui";
import { ListRow, QueryView } from "@/components/kit";
import { EmptyState } from "@/components/states";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { formatTime } from "@/lib/format";
import { statusLabel } from "@/lib/status";
import { useDentalGate } from "@/modules/dental/useGate";

export interface ChairBooking { appointmentId: string; patientId: string; patientNameEn?: string; patientNameAr?: string; startsAt: string; endsAt?: string; status?: string }
export interface Chair { id: string; name: string; nameAr?: string; bookings: ChairBooking[] }
const nameOf = (o: { patientNameEn?: string; patientNameAr?: string }, lang: string) => (lang.startsWith("ar") ? o.patientNameAr ?? o.patientNameEn : o.patientNameEn ?? o.patientNameAr) ?? "";

/** Today's chairs: each chair with its booked patients and times (Clinic is the system of record for appointments, ADR-005). Read only. */
export default function DentalChairs() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const gate = useDentalGate();
  const res = useRead<{ chairs: Chair[] }>("clinic", "/dental/chairs/today", { enabled: gate.charting });
  const refresh = usePullRefresh(res);
  if (!gate.charting) return <Screen testID="dental-chairs"><Stack.Screen options={{ title: t("tiles.dental.chairs.title") }} /><EmptyState icon="lock" title={t("dental.unavailable")} /></Screen>;
  return (
    <Screen refresh={refresh} testID="dental-chairs">
      <Stack.Screen options={{ title: t("tiles.dental.chairs.title") }} />
      <QueryView q={res} cached={res.fromCache} isEmpty={(d) => !d.chairs?.length} empty={{ icon: "calendar", title: t("dental.chairs.empty") }}>
        {(d) => (
          <View style={{ gap: 12 }}>
            {d.chairs.map((c) => {
              const chair = (i18n.language.startsWith("ar") ? c.nameAr : undefined) ?? c.name;
              const rows = [...c.bookings].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
              return (
                <Card key={c.id} testID={`chair-${c.id}`} style={{ gap: 8 }} accessibilityLabel={t("dental.chairs.a11y", { chair, count: rows.length })}>
                  <Row style={{ justifyContent: "space-between" }}><T variant="h2" accessibilityRole="header">{chair}</T></Row>
                  {rows.length === 0 ? <T muted>{t("dental.chairs.free")}</T> : rows.map((b) => (
                    <ListRow key={b.appointmentId} testID={`booking-${b.appointmentId}`} icon="user" title={nameOf(b, i18n.language)}
                      meta={`${formatTime(b.startsAt, i18n.language)}${b.endsAt ? ` - ${formatTime(b.endsAt, i18n.language)}` : ""}`}
                      badge={b.status ? statusLabel(t, b.status) : undefined} badgeTone="muted"
                      onPress={() => router.push({ pathname: "/dental/odontogram", params: { patientId: b.patientId } } as never)} />
                  ))}
                </Card>
              );
            })}
          </View>
        )}
      </QueryView>
    </Screen>
  );
}
