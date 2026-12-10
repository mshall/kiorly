import { useEffect, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Banner, Button, Chip, Field, Row, Screen, T, useToast } from "@/components/ui";
import { KV, SectionTitle } from "@/components/kit";
import { ScanField } from "@/components/scanner";
import { useOnline } from "@/offline/network";
import { api } from "@/api/client";
import { haptic } from "@/lib/haptics";
import { Title, useLang } from "@/modules/clinic/shared";
import { matchTone } from "@/modules/clinic/registrations";
import { PASSPORT_WORKFLOWS, confirmCreateBody, confirmLinkBody, passportErrorKey, passportForm, passportFormValid, type PassportForm, type PassportView, type PassportWorkflow } from "@/modules/clinic/passportScan";

/** Scan a patient's Health Passport QR, then link to one existing chart or create a new one. The server enforces who may do this. */
export default function PassportScan() {
  const { t } = useTranslation();
  const { ar } = useLang();
  const router = useRouter(); const toast = useToast(); const qc = useQueryClient(); const online = useOnline();
  const [workflow, setWorkflow] = useState<PassportWorkflow>("registration");
  const [view, setView] = useState<PassportView | null>(null);
  const [form, setForm] = useState<PassportForm | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  const reset = () => { setView(null); setForm(null); setFail(null); };
  const run = async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
    setFail(null);
    if (!online) { setFail("offline"); return undefined; }
    setBusy(true);
    try { return await fn(); } catch (e) { setFail(passportErrorKey(e)); return undefined; } finally { setBusy(false); }
  };
  const scan = async (token: string) => {
    reset();
    const r = await run(() => api.post<PassportView>("clinic", "/patients/passport/redeem", { token, workflow }));
    if (r) setView(r);
  };

  // while the patient decides on their phone, ask again at the pace the server asks for
  const pending = view?.status === "PENDING_PATIENT_APPROVAL" ? view : null;
  useEffect(() => {
    if (!pending || !online) return;
    let live = true;
    const id = setTimeout(() => {
      api.get<PassportView>("clinic", `/patients/passport/approvals/${pending.approvalRef}`)
        .then((r) => { if (!live) return; setFail(null); if (r.status === "PENDING_PATIENT_APPROVAL") setTick((n) => n + 1); setView(r); })
        .catch((e) => { if (!live) return; const k = passportErrorKey(e); setFail(k); if (k === "unknown" || k === "PARTNER_RATE_LIMITED") setTick((n) => n + 1); });
    }, Math.max(pending.pollAfterSeconds ?? 3, 2) * 1000);
    return () => { live = false; clearTimeout(id); };
  }, [pending, online, tick]);

  const confirm = async (body: ReturnType<typeof confirmLinkBody> | ReturnType<typeof confirmCreateBody>) => {
    const r = await run(() => api.post<{ patientId: string }>("clinic", "/patients/passport/confirm", body));
    if (!r) return;
    haptic.success();
    toast.show(t(body.action === "link" ? "clinic.passportScan.linked" : "clinic.passportScan.created"));
    reset();
    await qc.invalidateQueries({ queryKey: ["clinic"] });
    router.push(`/clinic/patient/${r.patientId}` as never);
  };

  const released = view?.status === "RELEASED" ? view : null;
  const d = released?.draft;

  return (
    <Screen testID="clinic-passport-scan" title={t("clinic.passportScan.title")}>
      <Title k="clinic.passportScan.title" />
      <T variant="small" muted>{t("clinic.passportScan.hint")}</T>
      <Row style={{ flexWrap: "wrap", marginVertical: 8 }}>
        {PASSPORT_WORKFLOWS.map((w) => <Chip key={w} testID={`passport-workflow-${w}`} selected={workflow === w} label={t(`clinic.passportScan.workflow.${w}`)} onPress={() => setWorkflow(w)} />)}
      </Row>
      {!online ? <Banner tone="warning" body={t("clinic.passportScan.err.offline")} testID="passport-offline" /> : null}
      <ScanField testID="passport-code" placeholder={t("clinic.passportScan.placeholder")} onCode={(c) => { void scan(c); return true; }} />
      {busy ? <T variant="small" muted>{t("clinic.passportScan.working")}</T> : null}
      {fail && fail !== "offline" ? <Banner tone="danger" body={t(`clinic.passportScan.err.${fail}`)} testID="passport-fail" /> : null}

      {pending ? (<View style={{ gap: 8, marginTop: 12 }}><Banner tone="ink" body={t("clinic.passportScan.waiting")} testID="passport-waiting" /><Button small variant="secondary" title={t("clinic.passportScan.cancel")} onPress={reset} testID="passport-cancel" /></View>) : null}
      {view && view.status !== "PENDING_PATIENT_APPROVAL" && view.status !== "RELEASED" ? <Banner tone="warning" body={t(`clinic.passportScan.ended.${view.status}`, { defaultValue: t("clinic.passportScan.ended.FAILED") })} testID="passport-ended" /> : null}

      {released && d ? (
        <View style={{ gap: 8, marginTop: 12 }} testID="passport-released">
          <SectionTitle title={t("clinic.passportScan.shared")} />
          {d.nameAr ? <KV k="AR" v={d.nameAr} /> : null}{d.nameEn ? <KV k="EN" v={d.nameEn} /> : null}
          {d.dob ? <KV k={t("clinic.registrations.dob")} v={d.dob} /> : null}
          {d.phone ? <KV k={t("clinic.registrations.phone")} v={d.phone} /> : null}
          {d.nationalIdLast4 ? <KV k={t("clinic.registrations.nationalId")} v={`•••• ${d.nationalIdLast4}`} /> : null}
          {released.match.refAlreadyLinked ? <Banner tone="warning" body={t("clinic.passportScan.alreadyLinked")} testID="passport-already-linked" /> : null}
          {released.match.refOutOfScope ? <Banner tone="warning" body={t("clinic.passportScan.outOfScope")} testID="passport-out-of-scope" /> : null}
          <SectionTitle title={t("clinic.registrations.candidates")} />
          {!released.match.candidates.length ? <T variant="small" muted testID="passport-nomatch">{t("clinic.registrations.noMatch")}</T> : released.match.candidates.map((c) => (
            <View key={c.patientId} style={{ gap: 6 }} testID={`passport-cand-${c.patientId}`}>
              <Row gap={8} style={{ justifyContent: "space-between" }}><T weight="semibold" style={{ flex: 1 }}>{ar ? c.fullNameAr || c.fullNameEn : c.fullNameEn}</T><Badge tone={matchTone(c.outcome)} label={t(`clinic.registrations.outcome.${c.outcome}`, { defaultValue: c.outcome })} /></Row>
              <T variant="small" muted>{[c.mrn, c.birthYear ? t("clinic.registrations.birthYear", { y: c.birthYear }) : null, c.phoneMasked, c.nationalIdMasked].filter(Boolean).join(" · ")}</T>
              <Chip testID={`passport-link-${c.patientId}`} icon="check" label={t("clinic.registrations.link")} onPress={() => { if (!busy) void confirm(confirmLinkBody(released.approvalRef, c.patientId)); }} />
            </View>
          ))}
          {released.match.refAlreadyLinked ? null : form === null ? (
            <Button variant="secondary" title={t("clinic.registrations.createNew")} onPress={() => setForm(passportForm(d))} testID="passport-create" />
          ) : (<>
            <Field label={t("clinic.registrations.firstEn")} value={form.firstNameEn} onChangeText={(v) => setForm({ ...form, firstNameEn: v })} maxLength={120} testID="passport-first-en" />
            <Field label={t("clinic.registrations.lastEn")} value={form.lastNameEn} onChangeText={(v) => setForm({ ...form, lastNameEn: v })} maxLength={120} testID="passport-last-en" />
            <Field label={t("clinic.registrations.firstAr")} value={form.firstNameAr} onChangeText={(v) => setForm({ ...form, firstNameAr: v })} maxLength={120} testID="passport-first-ar" />
            <Field label={t("clinic.registrations.lastAr")} value={form.lastNameAr} onChangeText={(v) => setForm({ ...form, lastNameAr: v })} maxLength={120} testID="passport-last-ar" />
            <Field label={t("clinic.registrations.phone")} value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} keyboardType="phone-pad" maxLength={40} testID="passport-phone" />
            <Row style={{ flexWrap: "wrap" }}>{(["M", "F"] as const).map((g) => <Chip key={g} testID={`passport-gender-${g}`} selected={form.gender === g} label={t(`clinic.registrations.gender.${g}`)} onPress={() => setForm({ ...form, gender: g })} />)}</Row>
            <Button title={t("clinic.registrations.createConfirm")} icon="check" loading={busy} disabled={!online || !passportFormValid(form)} onPress={() => void confirm(confirmCreateBody(released.approvalRef, form))} testID="passport-create-confirm" />
          </>)}
        </View>
      ) : null}
    </Screen>
  );
}
