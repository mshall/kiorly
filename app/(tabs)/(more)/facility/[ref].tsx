import { Stack as Nav, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { T } from "@/components/ui";
import { ListRow, SectionTitle } from "@/components/kit";
import { formatDay, pick } from "@/lib/format";
import { usePlatformRead } from "@/workspace/hooks";
import { PlatformScreen, useLabel } from "@/workspace/ui";
import { EntryRow, Section, Totals } from "@/modules/pro/parts";
import type { FacilityHome, Finance, HospitalCases } from "@/modules/pro/types";

/** Hospital / facility partner: read only. Each part is authorised on its own, so one refusal does not hide the rest. */
export default function Facility() {
  const { ref } = useLocalSearchParams<{ ref: string }>();
  const { t, i18n } = useTranslation();
  const label = useLabel();
  const lang = i18n.language;
  const id = encodeURIComponent(String(ref));
  const q = usePlatformRead<FacilityHome>(`/professional/organizations/${id}`, !!ref);
  const money = usePlatformRead<Finance>(`/professional/organizations/${id}/finance`, !!ref);
  const cases = usePlatformRead<HospitalCases>(`/surgical-care/partners/hospital/${id}/cases`, !!ref);
  return (
    <>
      <Nav.Screen options={{ title: q.data?.facility ? pick(q.data.facility, "name", lang) : "" }} />
      <PlatformScreen q={q} testID="facility">
        {(d) => (
          <>
            <Section title={t("pro.exceptions")} empty={t("pro.noExceptions")} count={d.exceptions.length}>{d.exceptions.map((x, i) => <ListRow key={i} icon="alert" iconTone="warning" title={label("exception", x.kind)} subtitle={x.at ? formatDay(x.at, lang) : ""} />)}</Section>
            {cases.data ? <Section title={t("pro.surgicalCases")} empty={t("pro.noCases")} count={cases.data.cases.length}>{cases.data.cases.map((c) => <ListRow key={c.id} icon="clipboard" title={c.id} subtitle={`${label("status", c.medicalReadiness)} · ${formatDay(c.updatedAt, lang)}`} badge={label("journey", c.journeyStatus)} />)}</Section> : null}
            <Section title={t("pro.upcoming")} empty={t("pro.noUpcoming")} count={d.upcoming.length}>{d.upcoming.slice(0, 30).map((x, i) => <EntryRow key={i} entry={x} />)}</Section>
            <Section title={t("pro.practitioners")} count={d.practitioners.length}>{d.practitioners.map((p) => <ListRow key={p.affiliationId} icon="stethoscope" title={pick(p, "name", lang)} subtitle={p.specialty ?? ""} badge={label("status", p.status)} />)}</Section>
            <Section title={t("pro.branches")} count={d.branches.length}>{d.branches.map((b) => <ListRow key={b.id} icon="home" title={pick(b, "name", lang)} badge={label("status", b.status)} />)}</Section>
            <SectionTitle title={t("pro.orgFinance")} />
            {money.data ? <Totals totals={money.data.totals} empty={t("pro.noMoney")} /> : money.error?.status === 403 ? <T muted testID="finance-no-grant">{t("pro.financeNoGrant")}</T> : null}
            <T variant="caption" muted>{t("pro.decideOnWeb")}</T>
          </>
        )}
      </PlatformScreen>
    </>
  );
}
