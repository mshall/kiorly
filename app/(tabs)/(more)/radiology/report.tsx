import { useEffect, useState } from "react";
import { View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Button, Field, Row, Screen, T, useToast } from "@/components/ui";
import { QueryView, Segmented } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { useAct } from "@/modules/radiology/useAct";
import ViewerButton from "@/modules/radiology/ViewerButton";
import { currentVersion, reportBody, reportButtons, stateKnown, type ReportLite } from "@/modules/radiology/logic";

/** Report editor for the assigned radiologist: save the draft, send for peer review, sign, release. Signed and released text is read only; later changes are addenda on the web. */
export default function RadiologyReport() {
  const { t } = useTranslation();
  const toast = useToast();
  const { id, examId } = useLocalSearchParams<{ id: string; examId?: string }>();
  const q = useRead<ReportLite>("radiology", `/reports/${encodeURIComponent(String(id ?? ""))}`, { enabled: !!id });
  const refresh = usePullRefresh(q);
  const act = useAct(async () => { await q.refetch(); });
  const [f, setF] = useState({ language: "en" as "en" | "ar", technique: "", findings: "", impression: "" });
  const v = q.data ? currentVersion(q.data) : null;
  useEffect(() => { if (v) setF({ language: v.content.language ?? "en", technique: v.content.technique ?? "", findings: v.content.findings ?? "", impression: v.content.impression ?? "" }); }, [v?.versionNo, v?.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const buttons = v ? reportButtons(v.state) : [];
  const editable = v?.state === "DRAFT";
  const path = (suffix: string) => `/reports/${encodeURIComponent(String(id))}${suffix}`;
  const save = async () => { const ok = await act.run("save", "put", path("/draft"), reportBody(f)); if (ok) toast.show(t("radiology.report.saved")); return ok; };
  const step = async (key: "review" | "sign" | "release") => {
    if (editable && !(await save())) return; // always send what is on screen before a state change
    const ok = await act.run(key, "post", path(key === "review" ? "/submit-review" : `/${key}`)); if (ok) toast.show(t("radiology.done"));
  };
  return (
    <Screen refresh={refresh} testID="radiology-report">
      <Stack.Screen options={{ title: t("radiology.report.title") }} />
      <QueryView q={q} cached={q.fromCache} isEmpty={() => false}>
        {() => v ? (
          <View style={{ gap: 12 }}>
            <Row style={{ justifyContent: "space-between" }}><T variant="small" muted>{`${t("radiology.report.version")} ${v.versionNo}`}</T><Badge tone={v.state === "RELEASED" ? "success" : "ocean"} label={stateKnown(v.state) ? t(`radiology.state.${v.state}`) : t("radiology.state.OTHER")} /></Row>
            {act.error ? <Banner tone="danger" body={act.error} testID="act-error" /> : null}
            {examId ? <ViewerButton examId={String(examId)} testID="report-viewer" /> : null}
            {!editable ? <Banner tone="ink" body={t("radiology.report.lockedNote")} testID="report-locked" /> : null}
            <Segmented value={f.language} onChange={(l) => editable && setF({ ...f, language: l })} accessibilityLabel={t("radiology.report.language")} options={[{ value: "en" as const, label: "English" }, { value: "ar" as const, label: "العربية" }]} testID="report-lang" />
            <Field label={t("radiology.report.technique")} value={f.technique} onChangeText={(x) => setF({ ...f, technique: x })} editable={editable} multiline testID="report-technique" />
            <Field label={t("radiology.report.findings")} value={f.findings} onChangeText={(x) => setF({ ...f, findings: x })} editable={editable} multiline testID="report-findings" />
            <Field label={t("radiology.report.impression")} value={f.impression} onChangeText={(x) => setF({ ...f, impression: x })} editable={editable} multiline testID="report-impression" />
            <Row gap={8} style={{ flexWrap: "wrap" }}>
              {buttons.includes("save") ? <Button variant="secondary" title={t("radiology.report.save")} loading={act.busy === "save"} disabled={!!act.busy} onPress={() => void save()} testID="report-save" /> : null}
              {buttons.includes("review") ? <Button variant="secondary" title={t("radiology.report.review")} loading={act.busy === "review"} disabled={!!act.busy} onPress={() => void step("review")} testID="report-review" /> : null}
              {buttons.includes("sign") ? <Button title={t("radiology.report.sign")} loading={act.busy === "sign"} disabled={!!act.busy} onPress={() => void step("sign")} testID="report-sign" /> : null}
              {buttons.includes("release") ? <Button title={t("radiology.report.release")} loading={act.busy === "release"} disabled={!!act.busy} onPress={() => void step("release")} testID="report-release" /> : null}
            </Row>
          </View>) : null}
      </QueryView>
    </Screen>
  );
}
