import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Card, Row, Screen, T } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { stateKnown, type ExamRow, type WorklistKind } from "@/modules/radiology/logic";

/** Technician (exams waiting for acquisition) or radiologist (reports to write or review) worklist. Reporting, signing and release stay on the web workspace. */
export default function WorklistView({ kind }: { kind: WorklistKind }) {
  const { t } = useTranslation();
  const q = useRead<ExamRow[]>("radiology", `/worklists/${kind}`);
  const refresh = usePullRefresh(q);
  const title = t(kind === "radiologist" ? "tiles.radiology.reporting.title" : "tiles.radiology.technician.title");
  return (
    <Screen refresh={refresh} testID={`radiology-worklist-${kind}`}>
      <Stack.Screen options={{ title }} />
      <T variant="caption" muted>{t(kind === "radiologist" ? "radiology.reportingNote" : "radiology.technicianNote")}</T>
      <QueryView q={q} cached={q.fromCache} isEmpty={(d) => !d.length} empty={{ icon: "list", title: t("radiology.worklistEmpty") }}>
        {(d) => <View style={{ gap: 8 }}>{d.map((r) => (
          <Card key={r.report_id ?? r.id ?? r.accession} style={{ gap: 6 }} testID={`exam-${r.accession}`}>
            <Row style={{ justifyContent: "space-between" }}><T weight="semibold" forceLatin>{r.accession}</T><Badge tone="ocean" label={r.modality} /></Row>
            <T variant="small" muted>{stateKnown(r.state) ? t(`radiology.state.${r.state}`) : t("radiology.state.OTHER")}</T>
          </Card>))}</View>}
      </QueryView>
    </Screen>
  );
}
