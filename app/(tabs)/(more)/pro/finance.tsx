import { Stack as Nav } from "expo-router";
import { useTranslation } from "react-i18next";
import { T } from "@/components/ui";
import { ListRow } from "@/components/kit";
import { formatDay } from "@/lib/format";
import { usePlatformRead } from "@/workspace/hooks";
import { money } from "@/workspace/format";
import { PlatformScreen, useLabel } from "@/workspace/ui";
import { Section, Totals } from "@/modules/pro/parts";
import type { Finance } from "@/modules/pro/types";

export default function ProfessionalFinance() {
  const { t, i18n } = useTranslation();
  const label = useLabel();
  const q = usePlatformRead<Finance>("/professional/me/finance");
  return (
    <>
      <Nav.Screen options={{ title: t("pro.finance") }} />
      <PlatformScreen q={q} testID="pro-finance">
        {(d) => (
          <>
            <T variant="small" muted>{t("pro.ownMoney")}</T>
            <Totals totals={d.totals} empty={t("pro.noMoney")} />
            <Section title={t("pro.entries")} count={d.entries.length}>
              {d.entries.map((e) => <ListRow key={e.id} icon="receipt" title={money(e.amountMinor, e.currency, i18n.language)} subtitle={`${label("earning", e.kind)} · ${formatDay(e.occurredAt, i18n.language)}`} badge={label("status", e.status)} />)}
            </Section>
          </>
        )}
      </PlatformScreen>
    </>
  );
}
