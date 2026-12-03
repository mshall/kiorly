import { useState } from "react";
import { View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { Banner, Button, T } from "@/components/ui";
import { useOnline } from "@/offline/network";
import { classifyViewerError, safeViewerUrl, viewerPath, type ViewerFailure, type ViewerLaunch } from "./viewer";

/** Opens the organisation's image viewer for one examination with a short-lived token (audited on the server: VIEWER_LAUNCHED, then IMAGE_VIEWED). For review; the viewer is not for primary diagnosis on a phone. */
export default function ViewerButton({ examId, testID = "viewer-launch" }: { examId: string; testID?: string }) {
  const { t } = useTranslation(); const online = useOnline();
  const [busy, setBusy] = useState(false); const [fail, setFail] = useState<ViewerFailure | null>(null);
  const open = async () => {
    setFail(null);
    if (!online) { setFail("offline"); return; }
    setBusy(true);
    try {
      const r = await api.post<ViewerLaunch>("radiology", viewerPath(examId), {});
      const url = safeViewerUrl(r?.url);
      if (!url) { setFail("insecure"); return; }
      await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
    } catch (e) { setFail(classifyViewerError(e)); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 6 }}>
      <Button small variant="secondary" icon="image" title={t("radiology.viewer.open")} onPress={() => void open()} loading={busy} disabled={!online} testID={testID} accessibilityLabel={t("radiology.viewer.openA11y")} />
      <T variant="caption" muted>{t("radiology.viewer.note")}</T>
      {fail ? <Banner tone={fail === "featureOff" || fail === "notConfigured" ? "ink" : "warning"} body={t(`radiology.viewer.err.${fail}`)} testID={`${testID}-error`} /> : null}
    </View>
  );
}
