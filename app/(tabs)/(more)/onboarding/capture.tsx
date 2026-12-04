import { useRef, useState } from "react";
import { Image, Platform, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Banner, Button, Row, Screen, T, useToast } from "@/components/ui";
import { ApiError } from "@/api/errors";
import { uid } from "@/offline/queue";
import { useOnline } from "@/offline/network";
import { haptic } from "@/lib/haptics";
import { useOnboardingApi } from "@/modules/onboarding/api";
import { blocking, onboardingErrorKey, qualityHints, type QualityHint } from "@/modules/onboarding/logic";

interface Shot { uri: string; width?: number; height?: number; bytes: number | null }

/** Document capture (OB-31): camera, quality hints, upload to the application through the platform (object store, scanned server side), then the task evidence. Online only; nothing is kept on the phone. */
export default function Capture() {
  const { t } = useTranslation(); const router = useRouter(); const toast = useToast(); const online = useOnline();
  const { applicationId, taskKey, invitationId } = useLocalSearchParams<{ applicationId: string; taskKey: string; invitationId?: string }>();
  const { kx, pp, refresh } = useOnboardingApi(); const [perm, ask] = useCameraPermissions();
  const cam = useRef<CameraView | null>(null); const [shot, setShot] = useState<Shot | null>(null); const [hints, setHints] = useState<QualityHint[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const take = async () => {
    if (!cam.current) return;
    const p = await cam.current.takePictureAsync({ quality: 0.8 });
    if (!p?.uri) return;
    let bytes: number | null = null;
    if (Platform.OS === "web") { try { bytes = (await (await fetch(p.uri)).blob()).size; } catch { bytes = null; } }
    const s = { uri: p.uri, width: p.width, height: p.height, bytes }; setShot(s); setHints(qualityHints(s)); setErr(null);
  };
  const send = async () => {
    if (!shot || blocking(hints)) return; setBusy(true); setErr(null);
    try {
      const form = new FormData();
      if (Platform.OS === "web") form.append("file", await (await fetch(shot.uri)).blob(), "document.jpg");
      else form.append("file", { uri: shot.uri, name: "document.jpg", type: "image/jpeg" } as unknown as Blob);
      form.append("taskKey", taskKey);
      const up = await kx<{ evidenceRef: string }>(`/me/provider-applications/${applicationId}/documents`, { form, idempotencyKey: `kw-doc-${uid()}` });
      await kx(`/me/provider-applications/${applicationId}/tasks/${taskKey}/evidence`, { json: { evidenceRef: up.evidenceRef }, idempotencyKey: `kw-ev-${uid()}` });
      if (invitationId) await pp(`/api/invitations/${invitationId}/accept`, { json: { credential_evidence_ref: up.evidenceRef } });
      haptic.success(); toast.show(invitationId ? t("onboarding.sentAndAccepted") : t("onboarding.sent"), "success"); void refresh(); router.back();
    } catch (e) { haptic.error(); setErr(t(onboardingErrorKey(e as ApiError))); } finally { setBusy(false); }
  };
  return (
    <Screen testID="onboarding-capture" footer={shot ? <Row><Button variant="secondary" title={t("onboarding.retake")} onPress={() => { setShot(null); setHints([]); }} testID="capture-retake" /><Button title={t("onboarding.upload")} onPress={send} loading={busy} disabled={!online || blocking(hints)} testID="capture-upload" /></Row> : undefined}>
      <Stack.Screen options={{ title: t(`onboarding.task.${taskKey}`, { defaultValue: t("onboarding.captureTitle") }) }} />
      <View style={{ gap: 10 }}>
        {!online ? <Banner tone="warning" body={t("onboarding.online")} /> : null}
        <T variant="small" muted>{t("onboarding.tips")}</T>
        {!perm?.granted ? <Button title={t("onboarding.allowCamera")} onPress={() => void ask()} testID="capture-allow" />
          : shot ? <Image source={{ uri: shot.uri }} style={{ width: "100%", aspectRatio: 0.75, borderRadius: 12 }} accessibilityLabel={t("onboarding.preview")} testID="capture-preview" />
          : <><View style={{ height: 380, borderRadius: 12, overflow: "hidden" }}><CameraView ref={cam} style={{ flex: 1 }} facing="back" /></View><Button title={t("onboarding.takePhoto")} icon="image" onPress={() => void take()} testID="capture-take" /></>}
        {shot ? hints.map((h) => <Banner key={h} tone={h === "ok" ? "success" : h === "tooLarge" ? "danger" : "warning"} body={t(`onboarding.hint.${h}`)} testID={`hint-${h}`} />) : null}
        {err ? <Banner tone="danger" body={err} testID="capture-error" /> : null}
      </View>
    </Screen>
  );
}
