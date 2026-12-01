import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Button, Card, Row, Screen, T } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { useAct } from "@/modules/radiology/useAct";
import type { CriticalRow } from "@/modules/radiology/logic";

/** Critical results: open ones first. A result stays here until the responsible clinician acknowledges it; past the last escalation step a person must phone. */
export default function RadiologyCritical() {
  const { t } = useTranslation();
  const q = useRead<CriticalRow[]>("radiology", "/critical", { refetchInterval: 30_000 });
  const refresh = usePullRefresh(q);
  const act = useAct(async () => { await q.refetch(); });
  return (
    <Screen refresh={refresh} testID="radiology-critical">
      <Stack.Screen options={{ title: t("tiles.radiology.critical.title") }} />
      <T variant="caption" muted>{t("radiology.critical.note")}</T>
      {act.error ? <Banner tone="danger" body={act.error} testID="act-error" /> : null}
      <QueryView q={q} cached={q.fromCache} isEmpty={(d) => !d.length} empty={{ icon: "shield", title: t("radiology.critical.empty") }}>
        {(d) => <View style={{ gap: 8 }}>{d.map((c) => (
          <Card key={c.id} style={{ gap: 6 }} testID={`critical-${c.id}`}>
            <Row style={{ justifyContent: "space-between" }}><T weight="semibold" forceLatin>{c.accession}</T><Badge tone={c.acknowledged ? "success" : "danger"} label={c.acknowledged ? t("radiology.critical.acknowledged") : t("radiology.critical.waiting")} /></Row>
            <T>{c.description}</T>
            {c.level > 0 ? <T variant="small" muted>{`${t("radiology.critical.level")} ${c.level}`}</T> : null}
            {c.manual_fallback && !c.acknowledged ? <Banner tone="danger" body={t("radiology.critical.phone")} testID={`phone-${c.id}`} /> : null}
            {!c.acknowledged ? <Button small title={t("radiology.critical.acknowledge")} loading={act.busy === c.id} disabled={!!act.busy} onPress={() => void act.run(c.id, "post", `/critical/${encodeURIComponent(c.id)}/acknowledge`)} testID={`ack-${c.id}`} /> : null}
          </Card>))}</View>}
      </QueryView>
    </Screen>
  );
}
