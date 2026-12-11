import { useState } from "react";
import { Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Banner, Button, Card, Field, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { KV, QueryView, SectionTitle } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { api } from "@/api/client";
import { ApiError } from "@/api/errors";
import { usePh } from "@/modules/pharmacy/hooks";
import { anyQuantityUnconfirmed, canOverride, drugName, errText, remainingQty, hasScreen, needsQuantityConfirm, parseConfirmQuantity, reviewIndicator, rxActions, summarizeChecks, validReason, type SafetyCheck } from "@/modules/pharmacy/lib";
import { useTheme } from "@/theme";
import { haptic } from "@/lib/haptics";
import { uid } from "@/offline/queue";
import { statusLabel } from "@/lib/status";

interface Line { id: string; drugId?: string | null; drug?: { id: string; brandName: string; brandNameAr?: string } | null; drugName?: string; strength?: string; quantity?: number; qtyDispensed?: number; quantitySource?: string | null; quantityConfirmedAt?: string | null; directions?: string; controlled?: boolean }
interface Rx { erxState?: string | null; erxReasonCode?: string | null; needsReview?: boolean; reviewReason?: string | null; reviewResolvedAt?: string | null; id: string; status: string; priority?: string; prescriberName?: string; verificationNotes?: string | null; lines: Line[]; patient?: { id: string; displayName: string; allergies?: string[]; chronicConditions?: string[] } | null }
interface Dispensing { id: string; status: string; safetyChecks: SafetyCheck[] }

export default function RxDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, ar, boot } = usePh();
  const { colors } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const rx = useRead<Rx>("pharmacy", `/prescriptions/${id}`);
  const refresh = usePullRefresh(rx);
  const [disp, setDisp] = useState<Dispensing | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ov, setOv] = useState<SafetyCheck | null>(null);
  const [reason, setReason] = useState("");
  const [rej, setRej] = useState(false);
  const [rejReason, setRejReason] = useState("");
  const [qtyDraft, setQtyDraft] = useState<Record<string, string>>({});
  const mayOverride = hasScreen(boot, "pharmacy.rx", "rx.override");
  // the licensed signer (rx.override screen) always validates; other roles need the rx.validate screen (managers)
  const act = rxActions(rx.data?.status, { canValidate: mayOverride || hasScreen(boot, "pharmacy.rx", "rx.validate"), canSign: mayOverride }, rx.data?.erxState);
  const sum = disp ? summarizeChecks(disp.safetyChecks) : null;

  // OFFLINE: every call here is online-only (validate, dispense, override, sign-off are clinical sign-off paths and are never queued).
  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try { await fn(); if (ok) toast.show(ok); void qc.invalidateQueries({ queryKey: ["pharmacy"] }); }
    catch (e) { toast.show(errText(e, t), "error"); } finally { setBusy(null); }
  };
  const createDraft = () => run("draft", async () => {
    // a prescription still awaiting verification is validated first (same call as "Mark as validated"); safety checks need a validated Rx
    if (act.needsValidation) {
      const v = await api.post<{ validated?: boolean; issues?: { message?: string; code?: string }[] }>("pharmacy", `/prescriptions/${id}/validate`, {});
      if (v?.validated === false) throw new Error(v.issues?.map((i) => i.message ?? i.code).join(", ") || "Prescription failed validation");
      await rx.refetch();
    }
    const items = (rx.data?.lines ?? []).filter((l) => (l.drugId ?? l.drug?.id) && remainingQty(l) > 0).map((l) => ({ prescriptionLineId: l.id, drugId: (l.drugId ?? l.drug?.id) as string, quantity: remainingQty(l) }));
    const d = await api.post<Dispensing>("pharmacy", "/dispensings", { prescriptionId: id, items });
    setDisp(d);
  });
  // P1: confirm a quantity the prescriber did not state (PUT /prescriptions/:id/lines/:lineId/quantity, audited by the API). Online only, like every Rx decision.
  const confirmQty = (l: Line) => {
    const n = parseConfirmQuantity(qtyDraft[l.id] ?? "", l.qtyDispensed ?? 0);
    if (n === null) { toast.show(t("pharmacy.rx.qtyInvalid"), "error"); return; }
    void run(`qty-${l.id}`, async () => { await api.put("pharmacy", `/prescriptions/${id}/lines/${l.id}/quantity`, { quantity: n }); await rx.refetch(); }, t("pharmacy.rx.qtyConfirmedToast"));
  };
  const reload = async () => { if (disp) setDisp(await api.get<Dispensing>("pharmacy", `/dispensings/${disp.id}`)); };
  const doOverride = () => ov && disp && run("ov", async () => { await api.post("pharmacy", `/dispensings/${disp.id}/override/${ov.id}`, { reason: reason.trim() }); setOv(null); setReason(""); await reload(); }, t("pharmacy.rx.overridden"));
  // Sign-off is the pharmacist's act. A counter sale is then completed with its payment at the till; the app can only complete what is already paid (e.g. prepaid Kiorly orders),
  // so PAYMENT_REQUIRED is not a failure: the dispensing stays SIGNED_OFF for the till.
  const signOff = () => disp && run("sign", async () => {
    await api.post("pharmacy", `/dispensings/${disp.id}/signoff`, {});
    let paid = true;
    try { await api.post("pharmacy", `/dispensings/${disp.id}/complete`, { idempotencyKey: uid() + uid() }); }
    catch (e) { if (e instanceof ApiError && e.code === "PAYMENT_REQUIRED") paid = false; else throw e; }
    haptic.success(); await reload();
    toast.show(t(paid ? "pharmacy.rx.completed" : "pharmacy.rx.signedPendingPayment"));
  });

  const tone = (o: string) => (o === "BLOCK" ? "danger" : o === "WARN" ? "warning" : o === "PASS" ? "success" : "ocean") as "danger" | "warning" | "success" | "ocean";
  return (
    <Screen refresh={refresh} testID="rx-detail" footer={rx.data && act.footer ? (
      <Row gap={8}>
        {!act.dispense ? null : !disp ? <Button title={t("pharmacy.rx.runChecks")} icon="shield" onPress={() => void createDraft()} loading={busy === "draft"} disabled={anyQuantityUnconfirmed(rx.data?.lines)} style={{ flex: 1 }} testID="rx-run-checks" /> :
          <Button title={t("pharmacy.rx.signOff")} icon="check" disabled={!sum?.canSignOff || ["DISPENSED", "SIGNED_OFF", "COMPLETED"].includes(disp.status)} onPress={() => void signOff()} loading={busy === "sign"} style={{ flex: 1 }} testID="rx-signoff" />}
        {act.reject ? <Button variant="secondary" title={t("pharmacy.rx.reject")} onPress={() => setRej(true)} testID="rx-reject" /> : null}
      </Row>) : undefined}>
      <Stack.Screen options={{ title: t("pharmacy.rx.detail") }} />
      <QueryView q={rx}>
        {(r) => (
          <View style={{ gap: 12 }}>
            <Card style={{ gap: 8 }}>
              <Row style={{ justifyContent: "space-between" }}><T variant="h2">{r.patient?.displayName}</T><Badge tone={r.priority === "URGENT" ? "danger" : "ink"} label={statusLabel(t, r.status, { scope: "pharmacy.rx" })} /></Row>
              <T variant="small" muted>{r.prescriberName}</T>
              {r.patient?.allergies?.length ? <Banner tone="danger" title={t("pharmacy.rx.allergies")} body={r.patient.allergies.join(", ")} testID="rx-allergies" /> : <Row gap={6}><Icon name="check" size={14} color={colors.success} /><T variant="caption" muted>{t("pharmacy.rx.noAllergies")}</T></Row>}
              {r.verificationNotes ? <T variant="small">{r.verificationNotes}</T> : null}
            </Card>
            {(() => {
              const ind = reviewIndicator(r);
              if (!ind.show) return null;
              return (
                <Banner tone={ind.open ? "warning" : "danger"} testID="rx-needs-review"
                  title={ind.withdrawn === "SUPERSEDED" ? t("pharmacy.rx.review.superseded") : t("pharmacy.rx.review.cancelled")}
                  body={[ind.issuerKey ? t("pharmacy.rx.review.issuerReason", { reason: t(ind.issuerKey) }) : null, ind.open && ind.reasonKey ? t(ind.reasonKey) : ind.resolved ? t("pharmacy.rx.review.resolved") : null, t("pharmacy.rx.review.noDispense")].filter(Boolean).join("\n")} />
              );
            })()}
            <SectionTitle title={t("pharmacy.rx.lineItems")} />
            {r.lines.map((l) => (
              <Card key={l.id} style={{ gap: 4, padding: 12 }}>
                <T weight="semibold">{l.drug ? drugName(l.drug, ar) : l.drugName ?? "-"}</T>
                <T variant="small" muted>{[l.strength, l.directions].filter(Boolean).join(" · ")}</T>
                {l.quantity && !needsQuantityConfirm(l) ? <KV k={t("pharmacy.qty")} v={l.quantity} /> : null}
                {l.quantitySource === "UNSPECIFIED" && l.quantityConfirmedAt ? <Badge tone="success" label={t("pharmacy.rx.qtyConfirmed")} testID={`qty-confirmed-${l.id}`} /> : null}
                {needsQuantityConfirm(l) ? (
                  <View style={{ gap: 6 }} testID={`qty-unstated-${l.id}`}>
                    <Banner tone="warning" title={t("pharmacy.rx.qtyNotStated")} body={t("pharmacy.rx.qtyNotStatedBody")} />
                    {mayOverride || hasScreen(boot, "pharmacy.rx", "rx.validate") ? (
                      <Row gap={8} style={{ alignItems: "flex-end" }}>
                        <View style={{ flex: 1 }}><Field label={t("pharmacy.rx.qtyConfirmLabel")} value={qtyDraft[l.id] ?? ""} onChangeText={(v) => setQtyDraft({ ...qtyDraft, [l.id]: v })} keyboardType="number-pad" testID={`qty-input-${l.id}`} /></View>
                        <Button small title={t("pharmacy.rx.qtyConfirm")} loading={busy === `qty-${l.id}`} onPress={() => confirmQty(l)} testID={`qty-confirm-${l.id}`} />
                      </Row>
                    ) : <T variant="caption" muted>{t("pharmacy.rx.qtyNeedsPharmacist")}</T>}
                  </View>
                ) : null}
                {!l.drug && !l.drugId ? <Badge tone="warning" label={t("pharmacy.rx.unmapped")} /> : null}
              </Card>
            ))}
            {disp && sum ? (
              <>
                <SectionTitle title={t("pharmacy.rx.safety")} />
                <Row gap={8}><Badge tone="success" label={`${t("pharmacy.rx.pass")} ${sum.pass}`} /><Badge tone="warning" label={`${t("pharmacy.rx.warn")} ${sum.warn}`} /><Badge tone="danger" label={`${t("pharmacy.rx.block")} ${sum.block}`} /></Row>
                {disp.safetyChecks.map((c) => (
                  <Card key={c.id} testID={`check-${c.kind}`} style={{ gap: 6, padding: 12, borderStartWidth: 4, borderStartColor: c.outcome === "PASS" ? colors.success : c.outcome === "BLOCK" ? colors.danger : c.outcome === "WARN" ? colors.warning : colors.ink2 }}>
                    <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{t(`pharmacy.rx.kind.${c.kind}`, { defaultValue: c.kind })}</T><Badge tone={tone(c.outcome)} label={t(`pharmacy.rx.outcome.${c.outcome}`)} /></Row>
                    {c.detail ? <T variant="small" muted>{c.detail}</T> : null}
                    {c.overridable === false && c.outcome !== "PASS" ? <Row gap={6}><Icon name="lock" size={14} color={colors.danger} /><T variant="caption" color={colors.danger}>{t("pharmacy.rx.locked")}</T></Row> : null}
                    {canOverride(c, mayOverride) ? <Button small variant="secondary" title={t("pharmacy.rx.override")} onPress={() => { setOv(c); setReason(""); }} testID={`override-${c.kind}`} /> : null}
                    {(c.outcome === "WARN" || c.outcome === "BLOCK") && c.overridable !== false && !mayOverride ? <T variant="caption" muted>{t("pharmacy.rx.needsPharmacist")}</T> : null}
                  </Card>
                ))}
              </>
            ) : null}
          </View>
        )}
      </QueryView>
      <Sheet visible={!!ov} onClose={() => setOv(null)} title={t("pharmacy.rx.overrideTitle")} footer={<Button title={t("pharmacy.rx.confirmOverride")} variant="danger" disabled={!validReason(reason)} loading={busy === "ov"} onPress={() => void doOverride()} testID="override-confirm" />}>
        <Banner tone="warning" body={ov?.detail ?? ""} />
        <Field label={t("pharmacy.rx.overrideReason")} value={reason} onChangeText={setReason} multiline testID="override-reason" />
        <T variant="caption" muted>{t("pharmacy.rx.overrideHint")}</T>
      </Sheet>
      <Sheet visible={rej} onClose={() => setRej(false)} title={t("pharmacy.rx.reject")} footer={<Button title={t("pharmacy.rx.reject")} variant="danger" disabled={!validReason(rejReason)} onPress={() => void run("rej", async () => { await api.post("pharmacy", `/prescriptions/${id}/reject`, { reason: rejReason.trim() }); setRej(false); }, t("pharmacy.rx.rejected"))} />}>
        <Field label={t("common.reason")} value={rejReason} onChangeText={setRejReason} multiline />
      </Sheet>
      {rx.data && act.validate && rx.data.status === "RECEIVED" && !disp ? <Button variant="ghost" title={t("pharmacy.rx.markValidated")} onPress={() => void run("val", () => api.post("pharmacy", `/prescriptions/${id}/validate`, {}), t("pharmacy.rx.validated"))} testID="rx-validate" /> : null}
    </Screen>
  );
}
