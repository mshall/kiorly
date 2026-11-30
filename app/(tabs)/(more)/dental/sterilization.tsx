import { useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Banner, Button, Card, Row, Screen, T } from "@/components/ui";
import { SkeletonList } from "@/components/kit";
import { ScanField } from "@/components/scanner";
import { api } from "@/api/client";
import { ApiError } from "@/api/errors";
import { formatDay } from "@/lib/format";
import { useTheme } from "@/theme";
import { packPath, packStatusOf, packUsable, type PackCheck } from "@/modules/dental/logic";
import { useDentalGate } from "@/modules/dental/useGate";
import { EmptyState } from "@/components/states";

/**
 * Sterilization pack check. A safety control (ADR-025): shown whenever the Dental module is visible, whatever other dental flags say.
 * It only reads the sterilization record. There is no override, no "use anyway" and no way to change a status here; anything that is not RELEASED reads as do-not-use.
 * Never cached: an old answer must not clear a pack, so offline fails closed.
 */
export default function Sterilization() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const gate = useDentalGate();
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<PackCheck | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const title = t("tiles.dental.sterilization.title");
  const check = async (raw: string) => {
    const id = raw.trim(); if (!id) return false;
    setBusy(true); setErr(null); setRes(null);
    try { const r = await api.get<PackCheck>("clinic", packPath(id)); setRes({ ...r, packId: r.packId ?? id }); }
    catch (e) {
      setErr(e instanceof ApiError && e.isNetwork ? t("dental.pack.offline") : e instanceof ApiError && e.status === 404 ? t("dental.pack.notFound") : t("dental.pack.error", { message: e instanceof ApiError ? e.message : "" }));
    } finally { setBusy(false); }
    return true;
  };
  if (!gate.module) return <Screen testID="dental-sterilization"><Stack.Screen options={{ title }} /><EmptyState icon="lock" title={t("dental.unavailable")} /></Screen>;
  const status = res ? packStatusOf(res.status) : null;
  const ok = packUsable(res);
  return (
    <Screen testID="dental-sterilization">
      <Stack.Screen options={{ title }} />
      <T variant="small" muted>{t("dental.pack.hint")}</T>
      <ScanField onCode={check} placeholder={t("dental.pack.placeholder")} testID="pack-input" autoFocus />
      {busy ? <View accessibilityLabel={t("dental.pack.checking")}><SkeletonList rows={2} /></View> : null}
      {err ? <Banner tone="danger" body={err} testID="pack-error" /> : null}
      {res && status ? (
        <Card testID="pack-result" style={{ gap: 10, borderColor: ok ? colors.success : colors.danger, borderWidth: 2 }} accessibilityLabel={`${t("dental.pack.result", { id: res.packId })}. ${t(`dental.pack.verdict.${status}`)}`}>
          <T variant="caption" muted forceLatin>{t("dental.pack.result", { id: res.packId })}{res.label ? ` · ${res.label}` : ""}</T>
          <T variant="h2" testID={`pack-status-${status}`} color={ok ? colors.success : colors.danger} accessibilityRole="header">{t(`dental.pack.status.${status}`)}</T>
          <T weight="semibold">{t(`dental.pack.verdict.${status}`)}</T>
          {res.reasons?.length ? <T variant="small" muted>{`${t("dental.pack.reasons")}: ${res.reasons.join(", ")}`}</T> : null}
          {res.expiresAt ? <T variant="small" muted>{t("dental.pack.expires", { d: formatDay(res.expiresAt, i18n.language) })}</T> : null}
          {res.usedAt ? <T variant="small" muted>{t("dental.pack.usedAt", { d: formatDay(res.usedAt, i18n.language) })}</T> : null}
          {!ok ? <Banner tone="danger" body={t("dental.pack.noOverride")} testID="pack-no-override" /> : null}
          <Row><Button title={t("dental.pack.again")} variant="secondary" onPress={() => { setRes(null); setErr(null); }} testID="pack-again" /></Row>
        </Card>
      ) : null}
    </Screen>
  );
}
