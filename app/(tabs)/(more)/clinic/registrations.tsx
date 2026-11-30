import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Banner, Button, Chip, Field, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { FadeIn, KV, ListRow, QueryView, SectionTitle } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { useOnline } from "@/offline/network";
import { api } from "@/api/client";
import { haptic } from "@/lib/haptics";
import { formatDay, formatTime } from "@/lib/format";
import { ClinicError, Title, useLang } from "@/modules/clinic/shared";
import { acceptCreateBody, acceptLinkBody, classifyRegError, createFormFrom, createFormValid, matchTone, type CreateForm, type MatchResult, type RegFailure, type Submission } from "@/modules/clinic/registrations";

function Failure({ f }: { f: RegFailure }) {
  const { t, i18n } = useTranslation();
  if (f.kind === "offline") return <Banner tone="danger" body={t("clinic.registrations.offline")} testID="reg-fail-offline" />;
  if (f.kind === "other") return <Banner tone="danger" body={t("clinic.registrations.err.other", { message: i18n.language.startsWith("ar") ? "" : f.message })} testID="reg-fail" />;
  return <Banner tone="warning" body={t(`clinic.registrations.err.${f.kind}`)} testID={`reg-fail-${f.kind}`} />;
}

/** Reception inbox for QR self-registration (patient identity engine). Match on request, link to one existing chart or create a new one, or reject. Never merges; offline never queues. */
export default function Registrations() {
  const { t, i18n } = useTranslation();
  const { lang, ar } = useLang();
  const toast = useToast(); const qc = useQueryClient(); const online = useOnline();
  const q = useRead<{ items: Submission[]; pendingCount: number }>("clinic", "/registration/submissions", {});
  const refresh = usePullRefresh(q);
  const [sel, setSel] = useState<Submission | null>(null);
  const [match, setMatch] = useState<MatchResult | null>(null);
  const [fail, setFail] = useState<RegFailure | null>(null); const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<CreateForm | null>(null); const [rejectOpen, setRejectOpen] = useState(false);

  const close = () => { setSel(null); setMatch(null); setFail(null); setForm(null); setRejectOpen(false); };
  const run = async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
    setFail(null);
    if (!online) { setFail({ kind: "offline" }); return undefined; }
    setBusy(true);
    try { return await fn(); } catch (e) { setFail(classifyRegError(e)); return undefined; } finally { setBusy(false); }
  };
  const check = async () => { if (!sel) return; const r = await run(() => api.post<MatchResult>("clinic", `/registration/submissions/${sel.id}/match`, {})); if (r) setMatch(r); };
  const done = async (msg: string) => { haptic.success(); toast.show(t(msg)); close(); await qc.invalidateQueries({ queryKey: ["clinic"] }); };
  const link = async (patientId: string) => { if (!sel) return; const r = await run(() => api.post("clinic", `/registration/submissions/${sel.id}/accept`, acceptLinkBody(patientId))); if (r !== undefined) await done("clinic.registrations.linked"); };
  const create = async () => { if (!sel || !form || !createFormValid(form)) return; const r = await run(() => api.post("clinic", `/registration/submissions/${sel.id}/accept`, acceptCreateBody(form, sel.fields))); if (r !== undefined) await done("clinic.registrations.created"); };
  const reject = async () => { if (!sel) return; const r = await run(() => api.post("clinic", `/registration/submissions/${sel.id}/reject`, {})); if (r !== undefined) await done("clinic.registrations.rejected"); };
  const f = sel?.fields ?? null;
  const when = (iso: string) => `${formatDay(iso, i18n.language)} ${formatTime(iso, i18n.language)}`;

  return (
    <Screen refresh={refresh} testID="clinic-registrations" title={t("clinic.registrations.title")}>
      <Title k="clinic.registrations.title" />
      <T variant="small" muted>{t("clinic.registrations.hint")}</T>
      {q.data ? <Badge tone={q.data.pendingCount ? "warning" : "muted"} label={t("clinic.registrations.pending", { count: q.data.pendingCount })} testID="reg-pending" /> : null}
      <View style={{ gap: 10, marginTop: 12 }}>
        {q.isError && !q.data ? <ClinicError error={q.error} onRetry={() => void q.refetch()} /> : (
          <QueryView q={q} cached={q.fromCache} isEmpty={(d) => d.items.length === 0} empty={{ icon: "users", title: t("clinic.registrations.empty") }}>
            {(d) => <>{d.items.map((s, i) => (
              <FadeIn key={s.id} delay={Math.min(i, 5) * 40}>
                <ListRow testID={`reg-${s.id}`} icon="user" iconTone="ocean" title={(ar ? s.fields?.nameAr || s.fields?.nameEn : s.fields?.nameEn || s.fields?.nameAr) || s.queueRef || "-"} subtitle={[s.fields?.phone, ar ? s.clinicNameAr || s.clinicNameEn : s.clinicNameEn].filter(Boolean).join(" · ")} meta={when(s.createdAt)} onPress={() => { haptic.tap(); setFail(null); setMatch(null); setSel(s); }} />
              </FadeIn>
            ))}</>}
          </QueryView>
        )}
      </View>

      <Sheet visible={!!sel && !form && !rejectOpen} onClose={close} title={t("clinic.registrations.title")} testID="reg-sheet"
        footer={sel ? (
          <View style={{ gap: 8 }}>
            <Button title={busy ? t("clinic.registrations.checking") : t("clinic.registrations.check")} icon="search" onPress={() => void check()} loading={busy} disabled={!online} testID="reg-check" />
            <Row gap={8}>
              <Button small variant="secondary" title={t("clinic.registrations.createNew")} onPress={() => { setFail(null); setForm(createFormFrom(sel.fields)); }} disabled={!online} style={{ flex: 1 }} testID="reg-create" />
              <Button small variant="secondary" title={t("clinic.registrations.reject")} onPress={() => { setFail(null); setRejectOpen(true); }} disabled={!online} style={{ flex: 1 }} testID="reg-reject" />
            </Row>
          </View>
        ) : undefined}>
        {sel ? (<>
          {fail ? <Failure f={fail} /> : null}
          {!online ? <Banner tone="warning" body={t("clinic.registrations.offline")} /> : null}
          <KV k={t("clinic.registrations.receivedAt", { d: "" }).trim()} v={when(sel.createdAt)} />
          {f?.nameAr ? <KV k="AR" v={f.nameAr} /> : null}{f?.nameEn ? <KV k="EN" v={f.nameEn} /> : null}
          {f?.phone ? <KV k={t("clinic.registrations.phone")} v={f.phone} /> : null}
          {f?.nationalId ? <KV k={t("clinic.registrations.nationalId")} v={f.nationalId} /> : null}
          {f?.dob ? <KV k={t("clinic.registrations.dob")} v={f.dob} /> : null}
          {f?.sex ? <KV k={t("clinic.registrations.sexLabel")} v={t(`clinic.registrations.sex.${f.sex}`)} /> : null}
          {f?.locality ? <KV k={t("clinic.registrations.locality")} v={f.locality} /> : null}
          {match ? (<>
            <SectionTitle title={t("clinic.registrations.candidates")} />
            {!match.sufficient ? <T variant="small" muted testID="reg-insufficient">{t("clinic.registrations.insufficient")}</T> : !match.candidates.length ? <T variant="small" muted testID="reg-nomatch">{t("clinic.registrations.noMatch")}</T> : match.candidates.map((c) => (
              <View key={c.patientId} style={{ gap: 6 }} testID={`reg-cand-${c.patientId}`}>
                <Row gap={8} style={{ justifyContent: "space-between" }}><T weight="semibold" style={{ flex: 1 }}>{(ar ? c.fullNameAr || c.fullNameEn : c.fullNameEn)}</T><Badge tone={matchTone(c.outcome)} label={t(`clinic.registrations.outcome.${c.outcome}`, { defaultValue: c.outcome })} /></Row>
                <T variant="small" muted>{[c.mrn, c.birthYear ? t("clinic.registrations.birthYear", { y: c.birthYear }) : null, c.phoneMasked, c.nationalIdMasked].filter(Boolean).join(" · ")}</T>
                <Chip testID={`reg-link-${c.patientId}`} icon="check" label={t("clinic.registrations.link")} onPress={() => void link(c.patientId)} />
              </View>
            ))}
          </>) : null}
        </>) : null}
      </Sheet>

      <Sheet visible={!!form} onClose={() => setForm(null)} title={t("clinic.registrations.createTitle")} testID="reg-create-sheet"
        footer={<Button title={t("clinic.registrations.createConfirm")} icon="check" onPress={() => void create()} loading={busy} disabled={!online || !form || !createFormValid(form)} testID="reg-create-confirm" />}>
        {fail ? <Failure f={fail} /> : null}
        {form ? (<>
          <Field label={t("clinic.registrations.firstEn")} value={form.firstNameEn} onChangeText={(v) => setForm({ ...form, firstNameEn: v })} maxLength={120} testID="reg-first-en" />
          <Field label={t("clinic.registrations.lastEn")} value={form.lastNameEn} onChangeText={(v) => setForm({ ...form, lastNameEn: v })} maxLength={120} testID="reg-last-en" />
          <Field label={t("clinic.registrations.firstAr")} value={form.firstNameAr} onChangeText={(v) => setForm({ ...form, firstNameAr: v })} maxLength={120} testID="reg-first-ar" />
          <Field label={t("clinic.registrations.lastAr")} value={form.lastNameAr} onChangeText={(v) => setForm({ ...form, lastNameAr: v })} maxLength={120} testID="reg-last-ar" />
          <Row style={{ flexWrap: "wrap" }}>{(["M", "F", "UNKNOWN"] as const).map((g) => <Chip key={g} testID={`reg-gender-${g}`} selected={form.gender === g} label={t(`clinic.registrations.gender.${g}`)} onPress={() => setForm({ ...form, gender: g })} />)}</Row>
        </>) : null}
      </Sheet>

      <Sheet visible={rejectOpen} onClose={() => setRejectOpen(false)} title={t("clinic.registrations.rejectTitle")} testID="reg-reject-sheet"
        footer={<Row gap={8}><Button variant="secondary" title={t("clinic.registrations.rejectKeep")} onPress={() => setRejectOpen(false)} style={{ flex: 1 }} /><Button variant="danger" title={t("clinic.registrations.rejectConfirm")} onPress={() => void reject()} loading={busy} disabled={!online} style={{ flex: 1 }} testID="reg-reject-confirm" /></Row>}>
        {fail ? <Failure f={fail} /> : null}
        <T>{t("clinic.registrations.rejectBody")}</T>
      </Sheet>
    </Screen>
  );
}
