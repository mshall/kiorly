import { Stack as Nav, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { T } from "@/components/ui";
import { ListRow } from "@/components/kit";
import { formatDay, pick } from "@/lib/format";
import { usePlatformRead } from "@/workspace/hooks";
import { PlatformScreen, useLabel } from "@/workspace/ui";
import { Section, Totals } from "@/modules/pro/parts";
import type { LegalHome } from "@/modules/pro/types";

export default function Organization() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const label = useLabel();
  const lang = i18n.language;
  const q = usePlatformRead<LegalHome>(`/professional/organizations/legal/${encodeURIComponent(String(id))}`, !!id);
  const title = q.data ? (lang.startsWith("ar") ? q.data.organization.legalNameAr || q.data.organization.legalName : q.data.organization.legalName) : "";
  return (
    <>
      <Nav.Screen options={{ title }} />
      <PlatformScreen q={q} testID="organization">
        {(d) => (
          <>
            <T muted>{label("status", d.organization.status)}{d.products.length ? ` · ${d.products.map((p) => label("product", p)).join(lang.startsWith("ar") ? "، " : ", ")}` : ""}</T>
            <Section title={t("pro.exceptions")} empty={t("pro.noExceptions")} count={d.exceptions.length}>{d.exceptions.map((x) => <ListRow key={`${x.kind}-${x.ref}`} icon="alert" iconTone="warning" title={label("exception", x.kind)} subtitle={x.at ? formatDay(x.at, lang) : ""} badge={label("status", x.status)} />)}</Section>
            <Section title={t("pro.facilities")} count={d.facilities.length}>{d.facilities.map((f) => <ListRow key={f.id} testID={`facility-${f.id}`} icon="home" title={pick(f, "name", lang)} badge={label("status", f.status)} onPress={() => router.push(`/facility/${f.id}` as never)} />)}</Section>
            <Section title={t("pro.branches")} count={d.branches.length}>{d.branches.map((f) => <ListRow key={f.id} icon="home" title={pick(f, "name", lang)} badge={label("status", f.status)} />)}</Section>
            <Section title={t("pro.subscriptions")} count={d.subscriptions.length}>{d.subscriptions.map((s) => <ListRow key={s.product} icon="award" title={label("product", s.product)} subtitle={s.validTo ? t("pro.validTo", { date: formatDay(s.validTo, lang) }) : ""} badge={label("status", s.status)} />)}</Section>
            <Section title={t("pro.members")} count={d.members?.length ?? 0}>{(d.members ?? []).map((m) => <ListRow key={m.relationshipId} icon="users" title={pick(m, "name", lang) || label("member", m.role)} subtitle={label("member", m.role)} badge={label("status", m.status)} />)}</Section>
            <Section title={t("pro.contracts")} count={d.contracts?.length ?? 0}>{(d.contracts ?? []).map((c) => <ListRow key={c.reference} icon="file" title={c.reference} subtitle={label("contract", c.kind)} badge={label("status", c.status)} />)}</Section>
            <Section title={t("pro.credentials")} count={d.credentials.length}>{d.credentials.map((c) => <ListRow key={`${c.type}-${c.issuer}`} icon="shield" title={label("credential", c.type)} subtitle={[c.issuer, c.expiresAt ? formatDay(c.expiresAt, lang) : ""].filter(Boolean).join(" · ")} badge={label("status", c.status)} />)}</Section>
            <Section title={t("pro.integrations")} count={d.integrations.length}>{d.integrations.map((x) => <ListRow key={`${x.product}-${x.kind}`} icon="sync" title={label("integration", x.kind)} subtitle={label("product", x.product)} badge={label("status", x.status)} />)}</Section>
            {d.consolidated ? <Section title={t("pro.consolidated")} count={1}><Totals totals={d.consolidated} empty={t("pro.noMoney")} /></Section> : null}
            <T variant="caption" muted>{t("pro.decideOnWeb")}</T>
          </>
        )}
      </PlatformScreen>
    </>
  );
}
