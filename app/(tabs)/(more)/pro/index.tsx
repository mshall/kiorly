import { Stack as Nav, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Button, Card, T } from "@/components/ui";
import { ListRow } from "@/components/kit";
import { formatDay, pick } from "@/lib/format";
import { usePlatformRead, usePlatformWrite } from "@/workspace/hooks";
import { PlatformScreen, useLabel } from "@/workspace/ui";
import { EntryRow, Section, TaskRow, Totals } from "@/modules/pro/parts";
import type { ProHome } from "@/modules/pro/types";

export default function ProfessionalHome() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const label = useLabel();
  const q = usePlatformRead<ProHome>("/professional/me/home");
  const seen = usePlatformWrite<{ ids: string[] }>("POST", () => "/professional/me/notifications/read");
  return (
    <>
      <Nav.Screen options={{ title: t("pro.home") }} />
      <PlatformScreen q={q} testID="pro-home">
        {(d) => (
          <>
            <Card style={{ gap: 4 }}>
              <T variant="h2">{pick(d.profile, "name", i18n.language)}</T>
              <T muted>{d.profile.specialty} · {label("status", d.profile.status)}</T>
              {d.profile.licenceValidTo ? <T variant="caption" muted>{t("pro.licence")} {d.profile.licenceNumber} · {t("pro.validTo", { date: formatDay(d.profile.licenceValidTo, i18n.language) })}</T> : null}
            </Card>
            <ListRow testID="pro-open-surgery" icon="activity" title={t("pro.surgeon")} onPress={() => router.push("/surgery" as never)} />
            <ListRow testID="pro-open-calendar" icon="calendar" title={t("pro.myCalendar")} onPress={() => router.push("/(tabs)/calendar" as never)} />
            <ListRow testID="pro-open-finance" icon="chart" title={t("pro.finance")} onPress={() => router.push("/pro/finance" as never)} />
            <Section title={t("pro.tasks")} empty={t("pro.noTasks")} count={d.tasks.length}>
              {d.tasks.map((x) => <TaskRow key={x.id} task={x} />)}
              <Button small variant="secondary" title={t("pro.markRead")} loading={seen.isPending} onPress={() => seen.mutate({ ids: d.tasks.map((x) => x.id) })} testID="tasks-seen" />
            </Section>
            <Section title={t("pro.upcoming")} empty={t("pro.noUpcoming")} count={d.upcoming.length}>{d.upcoming.map((x) => <EntryRow key={x.id} entry={x} title={x.privateTitle ?? undefined} />)}</Section>
            <Section title={t("pro.sites")} empty={t("pro.noSites")} count={d.affiliations.length}>{d.affiliations.map((a) => <ListRow key={a.id} icon="home" title={pick(a, "facilityName", i18n.language)} badge={label("status", a.status)} />)}</Section>
            <Section title={t("pro.totals")} count={1}><Totals totals={d.finance.totals} empty={t("pro.noMoney")} /></Section>
          </>
        )}
      </PlatformScreen>
    </>
  );
}
