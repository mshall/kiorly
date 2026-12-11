import { Stack as Nav, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Card, Row, T } from "@/components/ui";
import { KV, ListRow, StatTile } from "@/components/kit";
import { formatDay, formatTime } from "@/lib/format";
import { usePlatformRead } from "@/workspace/hooks";
import { money } from "@/workspace/format";
import { mayOpen, workspaceName, type AgencyRow } from "@/workspace/workspaces";
import { PlatformScreen, useLabel } from "@/workspace/ui";
import { Section } from "@/modules/pro/parts";
import type { CommandCenter, CoordinatorDay, Trip } from "@/modules/pro/types";

/** Travel company: owner and finance see money and the Action Center; coordinators see the day. The platform authorises every part. */
export default function Agency() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const label = useLabel();
  const lang = i18n.language;
  const ref = encodeURIComponent(String(id));
  const q = usePlatformRead<AgencyRow[]>("/medical-travel/agencies");
  const me = q.data?.find((a) => a.id === id);
  const owner = mayOpen("money", me?.myRole);
  const coordinate = mayOpen("coordinate", me?.myRole);
  const cc = usePlatformRead<CommandCenter>(`/revenue-assurance/agency/${ref}/command-center`, owner);
  const day = usePlatformRead<CoordinatorDay>(`/medical-travel/agencies/${ref}/workspace`, coordinate);
  const trips = usePlatformRead<Trip[]>(`/medical-travel/agencies/${ref}/trips`, !!me);
  const items = (rows: CoordinatorDay["today"]) => rows.map((x) => <ListRow key={x.id} icon="navigation" title={x.title || label("itinerary", x.kind)} subtitle={[formatDay(x.startsAt, lang), formatTime(x.startsAt, lang), x.location].filter(Boolean).join(" · ")} badge={label("status", x.status)} />);
  return (
    <>
      <Nav.Screen options={{ title: me ? workspaceName(me, lang) : "" }} />
      <PlatformScreen q={q} testID="agency">
        {() => !me ? <T muted>{t("states.forbiddenBody")}</T> : (
          <>
            <T muted>{t(`ws.role.${me.myRole.toLowerCase()}`, { defaultValue: me.myRole })} · {label("status", me.status)}</T>
            {owner ? <ListRow testID="agency-actions" icon="alert" title={t("pro.actions")} onPress={() => router.push(`/agency/actions/${ref}` as never)} /> : null}
            {owner ? <ListRow testID="agency-twin" icon="chart" title={t("pro.twin")} subtitle={t("pro.twinHint")} onPress={() => router.push(`/agency/twin/${ref}` as never)} /> : null}
            {owner && cc.data ? (
              <>
                <Row gap={8} style={{ flexWrap: "wrap" }}>
                  <StatTile label={t("pro.leads")} value={cc.data.leads} />
                  <StatTile label={t("pro.active")} value={cc.data.activeCases} />
                </Row>
                <Row gap={8}>
                  <StatTile label={t("pro.conversion")} value={cc.data.conversionBps === null ? "—" : `${Math.round(cc.data.conversionBps / 100)}%`} />
                  <StatTile label={t("pro.exceptionsCount")} value={cc.data.operationalExceptions} tone={cc.data.operationalExceptions ? "warning" : "ink"} />
                </Row>
                <Section title={t("pro.money")} empty={t("pro.noMoney")} count={cc.data.money.length}>
                  {cc.data.money.map((m) => (
                    <Card key={m.currency} style={{ gap: 4 }} testID={`money-${m.currency}`}>
                      <T weight="semibold">{m.currency}</T>
                      <KV k={t("pro.revenue")} v={money(m.agencyRevenueMinor, m.currency, lang)} />
                      <KV k={t("pro.collected")} v={money(m.feeCollectionsMinor, m.currency, lang)} />
                      <KV k={t("pro.receivable")} v={money(m.outstandingReceivablesMinor, m.currency, lang)} />
                      <KV k={t("pro.payable")} v={money(m.platformAndPartnerFeesPayableMinor, m.currency, lang)} />
                      <KV k={t("pro.margin")} v={money(m.contributionMarginMinor, m.currency, lang)} />
                      {m.casesWithIncompleteCosts ? <T variant="caption" muted>{t("pro.incomplete", { count: m.casesWithIncompleteCosts })}</T> : null}
                    </Card>
                  ))}
                </Section>
                <Section title={t("pro.packages")} count={cc.data.packages.length}>{cc.data.packages.map((p) => <ListRow key={`${p.templateId}-${p.currency}`} icon="box" title={p.templateId} subtitle={money(p.marginMinor, p.currency, lang)} />)}</Section>
              </>
            ) : null}
            {coordinate && day.data ? (
              <>
                <T variant="h2">{t("pro.day")}</T>
                <T muted>{t("pro.inquiries", { count: day.data.openInquiries })}</T>
                <Section title={t("pro.atRisk")} count={day.data.atRisk.length}>{items(day.data.atRisk)}</Section>
                <Section title={t("pro.today")} empty={t("pro.quiet")} count={day.data.today.length}>{items(day.data.today)}</Section>
                <Section title={t("pro.followUps")} count={day.data.followUps.length}>{day.data.followUps.map((f) => <ListRow key={f.id} icon="clock" title={f.note ?? t("pro.followUps")} subtitle={f.dueAt ? formatDay(f.dueAt, lang) : ""} />)}</Section>
              </>
            ) : null}
            {trips.data ? <Section title={t("pro.trips")} empty={t("pro.noTrips")} count={trips.data.length}>{trips.data.map((x) => <ListRow key={x.id} icon="navigation" title={x.reference} subtitle={x.travellerName ?? ""} badge={label("status", x.status)} />)}</Section> : null}
          </>
        )}
      </PlatformScreen>
    </>
  );
}
