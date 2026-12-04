import { useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { Chip, Field, Row, Screen, T } from "@/components/ui";
import { ListRow, QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { usePh } from "@/modules/pharmacy/hooks";
import { drugName } from "@/modules/pharmacy/lib";
import { stockQuery, stockTone, type StockPage } from "@/modules/pharmacy/owner";
import { formatDay } from "@/lib/format";

/** Stock on hand for the signed-in branch (gap P09: the owner checks stock from the phone). Read only; numbers are the server's (sellable excludes expired and blocked lots). */
export default function StockLevels() {
  const { t, ar, lang } = usePh();
  const [q, setQ] = useState(""); const [low, setLow] = useState(false);
  const res = useRead<StockPage>("pharmacy", "/inventory/stock", { query: stockQuery(q, low) });
  const refresh = usePullRefresh(res);
  return (
    <Screen refresh={refresh} testID="stock">
      <Stack.Screen options={{ title: t("wcStaff.ph.stock") }} />
      <View style={{ gap: 10 }}>
        <Field label={t("wcStaff.ph.search")} value={q} onChangeText={setQ} autoCorrect={false} testID="stock-search" accessibilityLabel={t("wcStaff.ph.search")} />
        <Row><Chip label={t("wcStaff.ph.lowOnly")} selected={low} onPress={() => setLow((x) => !x)} testID="stock-low" /></Row>
        <QueryView q={res} cached={res.fromCache} isEmpty={(d) => !d.items.length} empty={{ icon: "box", title: t("wcStaff.ph.stockEmpty"), hint: t("wcStaff.ph.stockEmptyHint") }}>
          {(d) => (
            <View style={{ gap: 10 }}>
              <T variant="small" muted>{t("wcStaff.ph.stockCount", { count: d.total })}</T>
              {d.items.map((i) => {
                const tone = stockTone(i);
                return <ListRow key={i.drugId} testID={`stock-${i.drugId}`} icon="box" iconTone={tone === "success" ? "ink" : tone} title={drugName(i, ar)}
                  subtitle={`${t("wcStaff.ph.sellable")} ${i.sellable} · ${t("pharmacy.barcode.onHand")} ${i.onHand}${i.blocked ? ` · ${t("wcStaff.ph.blocked")} ${i.blocked}` : ""}`}
                  meta={i.nextExpiry ? `${t("pharmacy.barcode.nearest")} ${formatDay(i.nextExpiry, lang)}` : undefined}
                  badge={i.sellable <= 0 ? t("wcStaff.ph.out") : i.low ? t("wcStaff.ph.low") : i.minQty != null ? `min ${i.minQty}` : undefined} badgeTone={tone === "success" ? "muted" : tone} />;
              })}
            </View>
          )}
        </QueryView>
      </View>
    </Screen>
  );
}
