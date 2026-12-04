import { useState } from "react";
import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Banner, Button, Checkbox, Chip, Field, Row, Screen, T } from "@/components/ui";
import { ApiError } from "@/api/errors";
import { post } from "@/modules/dental/work";
import { OfflineNote, useDental } from "@/modules/dental/shared";
import { canRegister, deskErrorKey, newPatientRef, registrationBody, validateRegistration, type RegistrationForm } from "@/modules/dental/frontdesk";
import { useOnline } from "@/offline/network";
import { haptic } from "@/lib/haptics";
import { useTheme } from "@/theme";

/** Register a new dental patient from the phone (gap D07). Medical alerts typed here show in red on the chart. Online only. */
export default function DentalRegister() {
  const { t, i18n } = useTranslation(); const router = useRouter(); const d = useDental(); const online = useOnline(); const { colors } = useTheme();
  const [f, setF] = useState<RegistrationForm>(() => ({ patientRef: newPatientRef(), fullName: "", dob: "", phone: "", locale: i18n.language.startsWith("ar") ? "ar" : "en", allergies: "", anticoagulant: false, messagingOptIn: true }));
  const [errs, setErrs] = useState<string[]>([]); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const set = <K extends keyof RegistrationForm>(k: K, v: RegistrationForm[K]) => setF((x) => ({ ...x, [k]: v }));
  if (!canRegister(d.perms)) return <Screen testID="dental-register"><Stack.Screen options={{ title: t("wcStaff.dental.register") }} /><Banner tone="warning" body={t("common.notAllowed")} /></Screen>;
  const submit = async () => {
    const v = validateRegistration(f); setErrs(v); setErr(null); if (v.length) return;
    setBusy(true);
    try { const r = await post<{ patientRef: string }>("/patients", registrationBody(f)); haptic.success(); router.replace({ pathname: "/dental/patient", params: { ref: r.patientRef } } as never); }
    catch (e) { haptic.error(); const k = deskErrorKey(e); setErr(k ? t(k) : (e as ApiError).message || t("common.failed")); }
    finally { setBusy(false); }
  };
  const fe = (k: string) => (errs.includes(k) ? t(`wcStaff.dental.reg.err.${k}`) : null);
  return (
    <Screen testID="dental-register" footer={<Button title={t("wcStaff.dental.reg.save")} onPress={submit} loading={busy} disabled={!online} testID="register-save" />}>
      <Stack.Screen options={{ title: t("wcStaff.dental.register") }} />
      <View style={{ gap: 10 }}>
        <OfflineNote online={online} />
        <Field label={t("wcStaff.dental.reg.name")} value={f.fullName} onChangeText={(v) => set("fullName", v)} testID="reg-name" />
        {fe("name") ? <T variant="small" color={colors.danger} testID="reg-err-name">{fe("name")}</T> : null}
        <Field label={t("wcStaff.dental.reg.dob")} value={f.dob} onChangeText={(v) => set("dob", v.replace(/[^0-9-]/g, ""))} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" testID="reg-dob" />
        {fe("dob") || fe("dobFuture") ? <T variant="small" color={colors.danger} testID="reg-err-dob">{fe("dob") ?? fe("dobFuture")}</T> : null}
        <Field label={t("wcStaff.dental.reg.phone")} value={f.phone} onChangeText={(v) => set("phone", v)} keyboardType="phone-pad" testID="reg-phone" />
        {fe("phone") ? <T variant="small" color={colors.danger} testID="reg-err-phone">{fe("phone")}</T> : null}
        <Field label={t("wcStaff.dental.reg.ref")} value={f.patientRef} onChangeText={(v) => set("patientRef", v)} autoCapitalize="none" testID="reg-ref" />
        {fe("ref") ? <T variant="small" color={colors.danger} testID="reg-err-ref">{fe("ref")}</T> : null}
        <T weight="semibold">{t("wcStaff.dental.reg.language")}</T>
        <Row><Chip label="العربية" selected={f.locale === "ar"} onPress={() => set("locale", "ar")} testID="reg-ar" /><Chip label="English" selected={f.locale === "en"} onPress={() => set("locale", "en")} testID="reg-en" /></Row>
        <T weight="semibold">{t("wcStaff.dental.reg.alerts")}</T>
        <Field label={t("wcStaff.dental.reg.allergies")} value={f.allergies} onChangeText={(v) => set("allergies", v)} testID="reg-allergies" />
        <Checkbox checked={f.anticoagulant} onChange={(v) => set("anticoagulant", v)} label={t("wcStaff.dental.reg.anticoagulant")} testID="reg-anticoag" />
        <Checkbox checked={f.messagingOptIn} onChange={(v) => set("messagingOptIn", v)} label={t("wcStaff.dental.reg.optIn")} testID="reg-optin" />
        {err ? <Banner tone="danger" body={err} testID="register-error" /> : null}
      </View>
    </Screen>
  );
}
