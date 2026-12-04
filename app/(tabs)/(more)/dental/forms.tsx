import { useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Card, Field, Row, Screen, T } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { post } from "@/modules/dental/work";
import { Confirm, OfflineNote, useDental, useWrite } from "@/modules/dental/shared";
import { canApproveForms, legalRefOk, sortForms, type FormTemplate } from "@/modules/dental/frontdesk";

/** Consent forms (gap D07): a legal reviewer approves a draft with the reference of their review. An approved form is never edited; a new version replaces it. */
export default function DentalForms() {
  const { t, i18n } = useTranslation(); const ar = i18n.language.startsWith("ar"); const d = useDental(); const w = useWrite();
  const q = useRead<{ templates: FormTemplate[] }>("dental", "/consent-templates"); const refresh = usePullRefresh(q);
  const [sel, setSel] = useState<FormTemplate | null>(null); const [ref, setRef] = useState("");
  const may = canApproveForms(d.perms);
  return (
    <Screen refresh={refresh} testID="dental-forms">
      <Stack.Screen options={{ title: t("wcStaff.dental.forms") }} />
      <View style={{ gap: 10 }}>
        <OfflineNote online={w.online} />
        {!may ? <Banner tone="ink" body={t("wcStaff.dental.formsReadOnly")} testID="forms-readonly" /> : null}
        <QueryView q={q} cached={q.fromCache} isEmpty={(x) => !x.templates.length} empty={{ icon: "file", title: t("wcStaff.dental.formsEmpty") }}>
          {({ templates }) => <View style={{ gap: 10 }}>{sortForms(templates).map((f) => (
            <Card key={f.id} testID={`form-${f.id}`} style={{ gap: 6 }} onPress={may && f.template.status === "DRAFT" ? () => { setSel(f); setRef(""); } : undefined} accessibilityLabel={`${ar ? f.template.titleAr : f.template.titleEn}. ${t(`wcStaff.dental.formState.${f.template.status}`, { defaultValue: f.template.status })}`}>
              <Row style={{ justifyContent: "space-between" }}>
                <T weight="semibold" style={{ flex: 1 }}>{ar ? f.template.titleAr : f.template.titleEn}</T>
                <Badge tone={f.template.status === "APPROVED" ? "success" : f.template.status === "DRAFT" ? "warning" : "muted"} label={t(`wcStaff.dental.formState.${f.template.status}`, { defaultValue: f.template.status })} />
              </Row>
              <T variant="small" muted>{t(`wcStaff.dental.formKind.${f.template.kind}`, { defaultValue: f.template.kind })} · {t("dental.w.chart.version", { n: f.template.version })}</T>
              {may && f.template.status === "DRAFT" ? <T variant="small">{t("wcStaff.dental.tapToApprove")}</T> : null}
            </Card>
          ))}</View>}
        </QueryView>
      </View>
      <Confirm visible={!!sel} title={t("wcStaff.dental.approveTitle")} body={t("wcStaff.dental.approveBody")} confirm={t("wcStaff.dental.approve")} busy={w.busy} testID="approve-sheet" onClose={() => setSel(null)}
        onConfirm={async () => { if (!sel || !legalRefOk(ref)) return; if (await w.run(() => post(`/consent-templates/${sel.id}/approve`, { legalReviewRef: ref.trim(), expectedRev: sel.rev }), t("wcStaff.dental.approved"))) { setSel(null); void q.refetch(); } }}>
        <Field label={t("wcStaff.dental.legalRef")} value={ref} onChangeText={setRef} testID="legal-ref" autoCapitalize="characters" />
        {ref && !legalRefOk(ref) ? <T variant="small" muted>{t("wcStaff.dental.legalRefHint")}</T> : null}
      </Confirm>
    </Screen>
  );
}
