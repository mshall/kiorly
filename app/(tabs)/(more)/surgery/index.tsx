import { Stack as Nav } from "expo-router";
import { useTranslation } from "react-i18next";
import { Card, T } from "@/components/ui";
import { ListRow } from "@/components/kit";
import { formatDay, pick } from "@/lib/format";
import { usePlatformRead } from "@/workspace/hooks";
import { PlatformScreen, useLabel } from "@/workspace/ui";
import { EntryRow, Section, Totals } from "@/modules/pro/parts";
import type { Surgeon } from "@/modules/pro/types";

export default function SurgeonWorkspace() {
  const { t, i18n } = useTranslation();
  const label = useLabel();
  const lang = i18n.language;
  const q = usePlatformRead<Surgeon>("/professional/me/surgeon");
  return (
    <>
      <Nav.Screen options={{ title: t("pro.surgeon") }} />
      <PlatformScreen q={q} testID="surgery">
        {(d) => (
          <>
            <Card style={{ gap: 4 }}>
              <T variant="h2">{pick(d.profile, "name", lang)}</T>
              <T muted>{d.profile.specialty} · {label("status", d.profile.status)}</T>
              {d.profile.licenceValidTo ? <T variant="caption" muted>{t("pro.licence")} · {t("pro.validTo", { date: formatDay(d.profile.licenceValidTo, lang) })}</T> : null}
            </Card>
            <Section title={t("pro.expiring")} count={d.expiring.length}>{d.expiring.map((x) => <ListRow key={x.id} icon="alert" iconTone="warning" title={label("task", x.kind)} subtitle={[pick(x, "orgName", lang), formatDay(x.dueAt, lang)].filter(Boolean).join(" · ")} />)}</Section>
            <Section title={t("pro.cases")} empty={t("pro.noCases")} count={d.cases.length}>
              {d.cases.map((c) => <ListRow key={c.id} testID={`case-${c.id}`} icon="clipboard" title={[c.patientDisplayRef, pick(c, "procedureName", lang)].filter(Boolean).join(" · ") || c.id} subtitle={[pick(c, "facilityName", lang), c.next ? t("pro.next", { step: label("next_step", c.next) }) : ""].filter(Boolean).join(" · ")} badge={label("journey", c.journeyStatus)} />)}
            </Section>
            <Section title={t("pro.surgeries")} empty={t("pro.noSurgeries")} count={d.surgeries.length}>{d.surgeries.map((x) => <EntryRow key={x.id} entry={x} />)}</Section>
            <Section title={t("pro.quotations")} count={d.quotations.length}>{d.quotations.map((x) => <ListRow key={x.quotationId} icon="file" title={x.quotationId} subtitle={x.approvedByMe ? t("pro.approvedByMe") : x.validUntil ? t("pro.validTo", { date: formatDay(x.validUntil, lang) }) : ""} badge={label("status", x.status)} />)}</Section>
            <Section title={t("pro.disputes")} count={d.disputes.length}>{d.disputes.map((x) => <ListRow key={x.id} icon="alert" title={label("dispute", x.kind)} subtitle={formatDay(x.reviewDueAt, lang)} badge={label("status", x.state)} />)}</Section>
            <Section title={t("pro.sites")} empty={t("pro.noSites")} count={d.sites.length}>
              {d.sites.map((a) => (
                <Card key={a.id} style={{ gap: 6 }}>
                  <T weight="semibold">{pick(a, "facilityName", lang)}</T>
                  <T variant="caption" muted>{label("status", a.status)}</T>
                  {a.privileges.map((v) => <T key={v.id} variant="small">{pick(v, "name", lang) || v.procedureId} · {t(v.usable ? "pro.usable" : "pro.notUsable")}</T>)}
                </Card>
              ))}
            </Section>
            <Section title={t("pro.totals")} count={1}><Totals totals={d.earnings} empty={t("pro.noMoney")} /></Section>
          </>
        )}
      </PlatformScreen>
    </>
  );
}
