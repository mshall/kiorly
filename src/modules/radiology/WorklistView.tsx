import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Card, Row, Screen, T } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import ActionRow from "@/modules/radiology/ActionRow";
import ViewerButton from "@/modules/radiology/ViewerButton";
import { useAct } from "@/modules/radiology/useAct";
import { stateKnown, techActions, type ExamRow, type WorklistKind } from "@/modules/radiology/logic";

/** Technician: start, finish and quality-check examinations. Radiologist: open a report to write, review, sign and release. Every rule is enforced by the API. */
export default function WorklistView({ kind }: { kind: WorklistKind }) {
  const { t } = useTranslation();
  const router = useRouter();
  const q = useRead<ExamRow[]>("radiology", `/worklists/${kind}`);
  const refresh = usePullRefresh(q);
  const act = useAct(async () => { await q.refetch(); });
  const title = t(kind === "radiologist" ? "tiles.radiology.reporting.title" : "tiles.radiology.technician.title");
  return (
    <Screen refresh={refresh} testID={`radiology-worklist-${kind}`}>
      <Stack.Screen options={{ title }} />
      <T variant="caption" muted>{t(kind === "radiologist" ? "radiology.reportingNote" : "radiology.technicianNote")}</T>
      {act.error ? <Banner tone="danger" body={act.error} testID="act-error" /> : null}
      <QueryView q={q} cached={q.fromCache} isEmpty={(d) => !d.length} empty={{ icon: "list", title: t("radiology.worklistEmpty") }}>
        {(d) => <View style={{ gap: 8 }}>{d.map((r) => (
          <Card key={r.report_id ?? r.id ?? r.accession} style={{ gap: 8 }} testID={`exam-${r.accession}`} onPress={kind === "radiologist" && r.report_id ? () => router.push({ pathname: "/radiology/report", params: { id: r.report_id, ...(r.id ? { examId: r.id } : {}) } } as never) : undefined}>
            <Row style={{ justifyContent: "space-between" }}><T weight="semibold" forceLatin>{r.accession}</T><Badge tone="ocean" label={r.modality} /></Row>
            <T variant="small" muted>{stateKnown(r.state) ? t(`radiology.state.${r.state}`) : t("radiology.state.OTHER")}</T>
            {r.id && (kind === "radiologist" || ["ACQUIRED", "IMAGES_RECEIVED", "QC_PASSED", "COMPLETED"].includes(String(r.state))) ? <ViewerButton examId={r.id} testID={`viewer-${r.accession}`} /> : null}
            {kind === "technician" && r.id ? <ActionRow acts={techActions(r)} busy={act.busy} onRun={(a) => void act.run(a.key, "post", a.path, a.body)} testID={`acts-${r.accession}`} /> : null}
          </Card>))}</View>}
      </QueryView>
    </Screen>
  );
}
