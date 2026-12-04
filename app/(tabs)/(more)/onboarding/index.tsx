import { useState } from "react";
import { View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Button, Card, Row, Screen, T, useToast } from "@/components/ui";
import { ListRow, Progress, SectionTitle, SkeletonList } from "@/components/kit";
import { ApiError } from "@/api/errors";
import { haptic } from "@/lib/haptics";
import { formatDay } from "@/lib/format";
import { useApplications, useGates, useInvitations, useOnboardingApi } from "@/modules/onboarding/api";
import { acceptBody, credentialState, onboardingErrorKey, progress, sortTasks, taskAction, taskTone, type Invitation, type ProviderApplication } from "@/modules/onboarding/logic";

/** Onboarding for the signed-in professional (OB-31): application tasks, credential status, activation gates and invitations. Every status comes from the server. */
export default function Onboarding() {
  const { t } = useTranslation(); const { token } = useOnboardingApi();
  const apps = useApplications(); const inv = useInvitations();
  return (
    <Screen testID="onboarding">
      <Stack.Screen options={{ title: t("onboarding.title") }} />
      <View style={{ gap: 12 }}>
        {!token ? <Banner tone="warning" body={t("onboarding.needPassport")} testID="onboarding-no-passport" /> : null}
        <Invitations q={inv} app={apps.data?.[0]} />
        <SectionTitle title={t("onboarding.application")} />
        {apps.isLoading ? <SkeletonList rows={3} /> : apps.error ? <Banner tone={apps.error.status === 404 ? "ink" : "danger"} body={apps.error.status === 404 ? t("onboarding.notYet") : t(onboardingErrorKey(apps.error))} testID="onboarding-apps-error" />
          : !apps.data?.length ? <T muted testID="onboarding-none">{t("onboarding.none")}</T> : apps.data.map((a) => <ApplicationCard key={a.applicationId} a={a} />)}
      </View>
    </Screen>
  );
}

function ApplicationCard({ a }: { a: ProviderApplication }) {
  const { t, i18n } = useTranslation(); const router = useRouter(); const gates = useGates(a.applicationId);
  const p = progress(a.tasks); const cred = credentialState(a.tasks);
  return <View style={{ gap: 10 }} testID={`application-${a.applicationId}`}>
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{a.verticals.map((v) => t(`onboarding.vertical.${v}`, { defaultValue: v })).join(" · ")}</T><Badge tone="ocean" label={t(`onboarding.status.${a.status}`, { defaultValue: a.status })} testID="application-status" /></Row>
      <T variant="small" muted>{t("onboarding.progress", { done: p.done, total: p.total })}</T>
      <Progress value={p.total ? p.done / p.total : 0} tone="success" />
      {p.todo ? <T variant="small" testID="onboarding-todo">{t("onboarding.todo", { count: p.todo })}</T> : null}
      {a.verificationMode !== "PRODUCTION" ? <T variant="caption" muted>{t("onboarding.testMode")}</T> : null}
    </Card>
    <Banner tone={cred.state === "verified" ? "success" : cred.state === "problem" ? "danger" : cred.state === "none" ? "ink" : "warning"} title={t("onboarding.credential")} body={t(`onboarding.cred.${cred.state}`)} testID={`credential-${cred.state}`} />
    {sortTasks(a.tasks).map((k) => { const act = taskAction(k);
      return <ListRow key={k.taskKey} testID={`task-${k.taskKey}`} icon={k.kind === "CREDENTIAL" ? "award" : k.kind === "AGREEMENT" ? "file" : "upload"} iconTone={taskTone(k.status) === "success" ? "success" : "ink"}
        title={t(`onboarding.task.${k.taskKey}`, { defaultValue: t(`onboarding.kind.${k.kind}`) })}
        subtitle={[t(`onboarding.taskStatus.${k.status}`), k.dueAt ? t("onboarding.due", { date: formatDay(k.dueAt, i18n.language) }) : null].filter(Boolean).join(" · ")}
        badge={act === "upload" ? t("onboarding.capture") : act === "redo" ? t("onboarding.recapture") : undefined} badgeTone={act === "redo" ? "danger" : "warning"}
        onPress={act === "upload" || act === "redo" ? () => router.push({ pathname: "/onboarding/capture", params: { applicationId: a.applicationId, taskKey: k.taskKey } } as never) : undefined} />; })}
    {gates.data?.length ? <Card style={{ gap: 6 }} testID="gates">
      <T weight="semibold">{t("onboarding.gates")}</T>
      {gates.data.map((g) => <Row key={`${g.gate}-${g.scope.ref}`} style={{ justifyContent: "space-between" }}><T variant="small" style={{ flex: 1 }}>{t(`onboarding.gate.${g.gate}`, { defaultValue: g.gate })}</T><Badge tone={g.open ? "success" : "muted"} label={g.open ? t("onboarding.open") : t("onboarding.closed")} /></Row>)}
      <T variant="caption" muted>{t("onboarding.gatesHint")}</T>
    </Card> : null}
  </View>;
}

function Invitations({ q, app }: { q: ReturnType<typeof useInvitations>; app?: ProviderApplication }) {
  const { t, i18n } = useTranslation(); const router = useRouter(); const toast = useToast(); const { pp, refresh } = useOnboardingApi(); const [busy, setBusy] = useState<string | null>(null);
  if (!q.data?.length) return null;
  const accept = async (inv: Invitation) => {
    const body = acceptBody(inv, null);
    if (!body) { // a credential is required first: capture it into the application's credential task, then accept from the capture screen
      if (!app) { toast.show(t("onboarding.inviteNeedsApplication"), "error"); return; }
      router.push({ pathname: "/onboarding/capture", params: { applicationId: app.applicationId, taskKey: inv.credential_required?.taskKey ?? "professional_licence", invitationId: inv.invitation_id } } as never); return;
    }
    setBusy(inv.invitation_id);
    try { await pp(`/api/invitations/${inv.invitation_id}/accept`, { json: body }); haptic.success(); toast.show(t("onboarding.accepted", { org: inv.legal_name }), "success"); void refresh(); }
    catch (e) { toast.show(t(onboardingErrorKey(e as ApiError)), "error"); } finally { setBusy(null); }
  };
  const decline = async (inv: Invitation) => { setBusy(inv.invitation_id); try { await pp(`/api/invitations/${inv.invitation_id}/decline`, { json: {} }); void refresh(); } catch (e) { toast.show(t(onboardingErrorKey(e as ApiError)), "error"); } finally { setBusy(null); } };
  return <View style={{ gap: 10 }}>
    <SectionTitle title={t("onboarding.invitations")} />
    {q.data.map((inv) => <Card key={inv.invitation_id} style={{ gap: 6 }} testID={`invite-${inv.invitation_id}`}>
      <T weight="semibold">{inv.legal_name}</T>
      <T variant="small" muted>{t("onboarding.inviteRole", { role: t(`onboarding.role.${inv.role_hint}`, { defaultValue: inv.role_hint }), date: formatDay(inv.expires_at, i18n.language) })}</T>
      {inv.credential_required ? <Banner tone="warning" body={t("onboarding.inviteNeedsCredential", { kind: t(`onboarding.credKind.${inv.credential_required.kind}`, { defaultValue: inv.credential_required.kind }) })} testID={`invite-cred-${inv.invitation_id}`} /> : null}
      <Row><Button small title={inv.credential_required ? t("onboarding.captureAndAccept") : t("onboarding.accept")} onPress={() => void accept(inv)} loading={busy === inv.invitation_id} testID={`accept-${inv.invitation_id}`} /><Button small variant="secondary" title={t("onboarding.decline")} onPress={() => void decline(inv)} testID={`decline-${inv.invitation_id}`} /></Row>
    </Card>)}
  </View>;
}
