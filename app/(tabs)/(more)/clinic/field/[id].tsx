import { useState } from "react";
import { Linking, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Banner, Button, Card, Row, Screen, T, useToast } from "@/components/ui";
import { ListRow, SkeletonList } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { ApiError } from "@/api/errors";
import { mutate } from "@/offline/mutate";
import { useOnline } from "@/offline/network";
import { haptic } from "@/lib/haptics";
import { useTheme } from "@/theme";
import { getPosition } from "@/modules/clinic/location";
import { roundTone } from "@/modules/clinic/helpers";
import { ClinicError, useClinicBoot } from "@/modules/clinic/shared";
import { FIELD_STEPS, canQueue, featureShown, fieldErrorKey, fieldKind, fieldOfflineOn, isNurseOrg, isPhysioOrg, nextStep, type FieldVisit, type VisitProgress } from "@/modules/field/logic";
import { FamilyCard, HepCard, PhysioNoteCard, PhotoCard, RecordCard, SosButton, VisitFacts, VitalsCard, type CardCtx } from "@/modules/field/cards";

/** One home visit in field mode (gaps S13, S14): travel, arrive, vitals, note and sign-off, photos, family update, exercise programme, depart. */
export default function FieldVisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { t, i18n } = useTranslation(); const { colors } = useTheme(); const toast = useToast(); const qc = useQueryClient(); const router = useRouter();
  const { boot, email } = useClinicBoot(); const online = useOnline(); const b = boot as never;
  const q = useRead<FieldVisit>("clinic", `/home-visits/${id}`, { refetchInterval: 30_000 }); const refresh = usePullRefresh(q); const v = q.data;
  const [prog, setProg] = useState<VisitProgress>({ vitals: false, recorded: false, signed: false }); const [busy, setBusy] = useState<string | null>(null);
  const offlineOn = fieldOfflineOn(b);
  if (q.isError && !v) return <Screen><ClinicError error={q.error} onRetry={() => void q.refetch()} /></Screen>;
  if (!v) return <Screen testID="field-visit"><SkeletonList rows={4} /></Screen>;
  const step = nextStep(v.state, prog); const stepIdx = step === "done" ? FIELD_STEPS.length : FIELD_STEPS.indexOf(step);
  const ctx: CardCtx = { v, email, offlineOn, onProgress: (p) => setProg((o) => ({ ...o, ...p })) };
  const kind = fieldKind(b); const inside = v.state === "ARRIVED" || v.state === "IN_PROGRESS";
  const move = async (k: "depart" | "arrive" | "finish") => {
    setBusy(k);
    try {
      const pos = await getPosition(k === "arrive" ? 8000 : 3000);
      if (k === "arrive" && !pos) { toast.show(t("clinic.round.needLocation"), "error"); return; }
      const r = await mutate("clinic", "POST", `/home-visits/${v.id}/${k}`, pos ? { lat: pos.lat, lng: pos.lng, at: new Date().toISOString() } : { at: new Date().toISOString() }, { label: `${t(`clinic.round.${k}`)} · ${v.patient.name}`, owner: email, queueable: canQueue(k === "arrive" ? "arrive" : k === "depart" ? "depart" : "finish", offlineOn) });
      haptic.success(); toast.show(r.queued ? t("wcStaff.field.queued") : t(`clinic.round.done.${k}`), r.queued ? "info" : "success"); if (!r.queued) await qc.invalidateQueries({ queryKey: ["clinic"] });
    } catch (e) { haptic.error(); const a = e as ApiError; const key = fieldErrorKey(a); toast.show(key === "common.failed" ? a.message : t(key), "error"); } finally { setBusy(null); }
  };
  return (
    <Screen refresh={refresh} testID="field-visit">
      <Stack.Screen options={{ title: v.patient.name }} />
      <View style={{ gap: 12 }}>
        {!online ? <Banner tone="warning" body={offlineOn ? t("wcStaff.field.offlineQueued") : t("wcStaff.field.offlineBlocked")} testID="field-offline" /> : null}
        <Card style={{ gap: 8 }}>
          <Row style={{ justifyContent: "space-between" }}><T variant="h2" style={{ flex: 1 }}>{v.patient.name}</T><Badge tone={roundTone(v.state)} label={t(`clinic.rounds.state.${v.state}`, { defaultValue: v.state })} testID="field-state" /></Row>
          <VisitFacts v={v} lang={i18n.language} />
          {v.navigationUrl && !v.address?.masked ? <Button small variant="secondary" icon="navigation" title={t("clinic.round.navigate")} onPress={() => void Linking.openURL(v.navigationUrl!)} /> : null}
          <Row gap={4} accessibilityLabel={t("wcStaff.field.stepNow", { step: step === "done" ? t("wcStaff.field.step.done") : t(`wcStaff.field.step.${step}`) })}>
            {FIELD_STEPS.map((s, i) => <View key={s} style={{ flex: 1, gap: 4 }}><View style={{ height: 6, borderRadius: 3, backgroundColor: i < stepIdx ? colors.success : i === stepIdx ? colors.ink2 : colors.subtle }} /><T variant="caption" muted numberOfLines={1}>{t(`wcStaff.field.step.${s}`)}</T></View>)}
          </Row>
          {v.state === "CONFIRMED" ? <Button title={t("clinic.round.depart")} icon="navigation" onPress={() => void move("depart")} loading={busy === "depart"} testID="field-depart" /> : null}
          {v.state === "ON_MY_WAY" || v.state === "EN_ROUTE" ? <Button title={t("clinic.round.arrive")} icon="pin" onPress={() => void move("arrive")} loading={busy === "arrive"} disabled={!online} testID="field-arrive" /> : null}
          {inside ? <Button title={t("clinic.round.finish")} icon="check" variant={prog.signed ? "primary" : "secondary"} onPress={() => void move("finish")} loading={busy === "finish"} testID="field-finish" /> : null}
          {inside && !prog.signed ? <T variant="caption" muted>{t("wcStaff.field.finishNeedsSign")}</T> : null}
        </Card>
        {inside ? <>
          <VitalsCard {...ctx} />
          {isNurseOrg(b) || kind !== "physio" ? <RecordCard {...ctx} /> : null}
          {isPhysioOrg(b) ? <PhysioNoteCard {...ctx} /> : null}
          {featureShown(b, "nurse.wound_care") ? <PhotoCard {...ctx} /> : null}
          {isNurseOrg(b) && featureShown(b, "nurse.family_updates") ? <FamilyCard {...ctx} /> : null}
          {isPhysioOrg(b) && featureShown(b, "clinic.physio_hep_app") ? <HepCard {...ctx} /> : null}
        </> : null}
        {inside || v.state === "ON_MY_WAY" || v.state === "EN_ROUTE" ? <SosButton v={v} marketCode={(boot?.org as { marketCode?: string | null } | undefined)?.marketCode} /> : null}
        <ListRow testID="field-more" icon="clipboard" title={t("wcStaff.field.more")} subtitle={t("wcStaff.field.moreHint")} onPress={() => router.push(`/clinic/round/${v.id}` as never)} />
      </View>
    </Screen>
  );
}
