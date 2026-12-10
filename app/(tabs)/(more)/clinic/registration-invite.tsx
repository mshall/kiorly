import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Banner, Button, Chip, Field, Row, Screen, T } from "@/components/ui";
import { SectionTitle } from "@/components/kit";
import { useRead } from "@/hooks/useRead";
import { useOnline } from "@/offline/network";
import { api } from "@/api/client";
import { haptic } from "@/lib/haptics";
import { Title, useLang } from "@/modules/clinic/shared";
import { INVITE_CHANNELS, inviteBody, inviteErrorKey, inviteValid, type InviteForm } from "@/modules/clinic/invites";

interface Branch { id: string; nameEn?: string; nameAr?: string; name?: string }

export default function RegistrationInvite() {
  const { t } = useTranslation();
  const { lang, ar } = useLang();
  const online = useOnline();
  const q = useRead<Branch[] | { items: Branch[] }>("clinic", "/clinics", {});
  const branches = Array.isArray(q.data) ? q.data : (q.data?.items ?? []);
  const [f, setF] = useState<InviteForm>({ clinicId: "", channel: "WHATSAPP", phone: "", email: "", locale: lang === "en" ? "en" : "ar" });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"sent" | "offline" | "unknown" | "featureOff" | "notAllowed" | "other" | null>(null);
  const form = { ...f, clinicId: f.clinicId || (branches.length === 1 ? branches[0].id : "") };
  const set = (p: Partial<InviteForm>) => { setResult(null); setF({ ...f, ...p }); };

  const send = async () => {
    if (!online) { setResult("offline"); return; }
    setBusy(true);
    try {
      await api.post("clinic", "/patients/registration/invites", inviteBody(form));
      haptic.success(); setResult("sent"); setF({ ...f, phone: "", email: "" });
    } catch (e) { setResult(inviteErrorKey(e)); } finally { setBusy(false); }
  };

  return (
    <Screen testID="clinic-registration-invite" title={t("clinic.invite.title")}>
      <Title k="clinic.invite.title" />
      <T variant="small" muted>{t("clinic.invite.hint")}</T>
      {branches.length > 1 ? (<>
        <SectionTitle title={t("clinic.registrations.branch")} />
        <Row style={{ flexWrap: "wrap" }}>{branches.map((b) => <Chip key={b.id} testID={`invite-branch-${b.id}`} selected={form.clinicId === b.id} label={(ar ? b.nameAr || b.nameEn : b.nameEn || b.nameAr) || b.name || b.id} onPress={() => set({ clinicId: b.id })} />)}</Row>
      </>) : null}
      <SectionTitle title={t("clinic.invite.channel")} />
      <Row style={{ flexWrap: "wrap" }}>{INVITE_CHANNELS.map((c) => <Chip key={c} testID={`invite-channel-${c}`} selected={form.channel === c} label={t(`clinic.invite.channels.${c}`)} onPress={() => set({ channel: c })} />)}</Row>
      <Field label={t("clinic.registrations.phone")} value={f.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" maxLength={40} testID="invite-phone" />
      <Field label={t("clinic.registrations.email")} value={f.email} onChangeText={(v) => set({ email: v })} keyboardType="email-address" autoCapitalize="none" maxLength={254} testID="invite-email" />
      <SectionTitle title={t("clinic.invite.language")} />
      <Row>{(["ar", "en"] as const).map((l) => <Chip key={l} testID={`invite-lang-${l}`} selected={form.locale === l} label={t(`clinic.invite.lang.${l}`)} onPress={() => set({ locale: l })} />)}</Row>
      {result ? <Banner tone={result === "sent" ? "success" : "danger"} body={t(`clinic.invite.result.${result}`)} testID={`invite-${result}`} /> : null}
      <Button title={t("clinic.invite.send")} loading={busy} disabled={!online || !inviteValid(form)} onPress={() => void send()} testID="invite-send" />
    </Screen>
  );
}
