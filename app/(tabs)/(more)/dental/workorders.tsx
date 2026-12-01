import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Card, Row, Screen, T } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { sortWorkOrders, workOrderStateKnown, type WorkOrderRow } from "@/modules/dental/product";

/** Dental lab work orders: state, due date, overdue and remake counts. No patient details are returned by the API or shown. */
export default function DentalWorkOrders() {
  const { t } = useTranslation();
  const q = useRead<WorkOrderRow[]>("dental", "/mobile/work-orders");
  const refresh = usePullRefresh(q);
  return (
    <Screen refresh={refresh} testID="dental-workorders">
      <Stack.Screen options={{ title: t("tiles.dental.workorders.title") }} />
      <T variant="caption" muted>{t("dental.workorders.note")}</T>
      <QueryView q={q} cached={q.fromCache} isEmpty={(d) => !d.length} empty={{ icon: "clipboard", title: t("dental.workorders.empty") }}>
        {(d) => <View style={{ gap: 8 }}>{sortWorkOrders(d).map((w) => (
          <Card key={w.id} style={{ gap: 6 }} testID={`workorder-${w.id}`}>
            <Row style={{ justifyContent: "space-between" }}>
              <T weight="semibold" forceLatin>{w.id}</T>
              <Badge tone={w.overdue ? "danger" : "ocean"} label={w.overdue ? t("dental.workorders.overdue") : t(`dental.workorders.state.${workOrderStateKnown(w.state) ? w.state : "OTHER"}`)} />
            </Row>
            <T variant="small" muted>{`${t(`dental.workorders.vendor${w.vendorKind === "IN_HOUSE" ? "IN_HOUSE" : "EXTERNAL"}`)} · ${t("dental.workorders.due")} ${w.dueAt.slice(0, 10)} · ${t("dental.workorders.items")} ${w.items}${w.remakes ? ` · ${t("dental.workorders.remakes")} ${w.remakes}` : ""}`}</T>
            {w.overdue ? <T variant="small" muted>{t(`dental.workorders.state.${workOrderStateKnown(w.state) ? w.state : "OTHER"}`)}</T> : null}
          </Card>))}</View>}
      </QueryView>
    </Screen>
  );
}
