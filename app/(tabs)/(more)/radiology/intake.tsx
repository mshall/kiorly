import { useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Button, Card, Field, Row, Screen, T, useToast } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { useAct } from "@/modules/radiology/useAct";
import { acceptBody, canAccept, intakeTone, withdrawn, type IntakeRow } from "@/modules/radiology/logic";

type Form = { patientKey: string; consentToken: string; procedureCode: string; bodyRegion: string };
const EMPTY: Form = { patientKey: "", consentToken: "", procedureCode: "", bodyRegion: "" };

/**
 * Referral inbox (reception). Referrals another Kiorly product issued and Kiorex announced: ids, modality and priority only (the clinical reason stays with the
 * issuer). Accepting needs the consent token the patient was given; the centre records it as manually confirmed, never as its own attested referral.
 * A cancelled, replaced or consent-revoked referral shows why work that has not started is stopped. The server decides everything.
 */
export default function RadiologyIntake() {
  const { t } = useTranslation();
  const toast = useToast();
  const q = useRead<IntakeRow[]>("radiology", "/referral-intake");
  const refresh = usePullRefresh(q);
  const act = useAct(async () => { await q.refetch(); });
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState<Form>(EMPTY);
  const key = (r: IntakeRow) => `${r.source}:${r.referral_id}`;
  return (
    <Screen refresh={refresh} testID="radiology-intake">
      <Stack.Screen options={{ title: t("tiles.radiology.intake.title") }} />
      <T variant="caption" muted>{t("radiology.intake.note")}</T>
      {act.error ? <Banner tone="danger" body={act.error} testID="act-error" /> : null}
      <QueryView q={q} cached={q.fromCache} isEmpty={(d) => !d.length} empty={{ icon: "clipboard", title: t("radiology.intake.empty") }}>
        {(d) => <View style={{ gap: 8 }}>{d.map((r) => {
          const id = key(r); const body = open === id ? acceptBody(r, f) : null;
          return (
            <Card key={id} style={{ gap: 6 }} testID={`intake-${r.referral_id}`}>
              <Row style={{ justifyContent: "space-between" }}>
                <T weight="semibold" forceLatin>{`${r.modality ?? "?"} · v${r.version}`}</T>
                <Badge tone={intakeTone(r.status)} label={t(`radiology.intake.status.${r.status}`, { defaultValue: r.status })} />
              </Row>
              {r.priority ? <T variant="small" muted>{`${t("radiology.intake.priority")}: ${t(`radiology.intake.prio.${r.priority}`, { defaultValue: r.priority })}`}</T> : null}
              {r.local_referral_id ? <T variant="small" testID={`accepted-${r.referral_id}`}>{t("radiology.intake.accepted")}</T> : null}
              {withdrawn(r) ? <Banner tone="warning" body={t(`radiology.intake.why.${r.status}`)} testID={`why-${r.referral_id}`} /> : null}
              {canAccept(r) && open !== id ? <Button small title={t("radiology.intake.accept")} onPress={() => { setOpen(id); setF(EMPTY); }} testID={`open-${r.referral_id}`} /> : null}
              {canAccept(r) && open === id ? (
                <View style={{ gap: 6 }}>
                  <Field label={t("radiology.intake.patientKey")} value={f.patientKey} onChangeText={(x) => setF({ ...f, patientKey: x })} autoCapitalize="none" testID="f-patient" />
                  <Field label={t("radiology.intake.consentToken")} value={f.consentToken} onChangeText={(x) => setF({ ...f, consentToken: x })} autoCapitalize="none" secureTextEntry testID="f-token" />
                  <Field label={t("radiology.intake.procedureCode")} value={f.procedureCode} onChangeText={(x) => setF({ ...f, procedureCode: x })} autoCapitalize="characters" testID="f-proc" />
                  <Field label={t("radiology.intake.bodyRegion")} value={f.bodyRegion} onChangeText={(x) => setF({ ...f, bodyRegion: x })} autoCapitalize="characters" testID="f-region" />
                  <Row gap={8}>
                    <Button small title={t("radiology.intake.confirm")} disabled={!body || !!act.busy} loading={act.busy === id}
                      onPress={() => void act.run(id, "post", "/referral-intake/accept", body).then((ok) => { if (ok) { setOpen(null); setF(EMPTY); toast.show(t("radiology.intake.done")); } })} testID={`accept-${r.referral_id}`} />
                    <Button small variant="secondary" title={t("radiology.intake.cancel")} onPress={() => setOpen(null)} testID="f-cancel" />
                  </Row>
                </View>
              ) : null}
            </Card>
          );
        })}</View>}
      </QueryView>
    </Screen>
  );
}
