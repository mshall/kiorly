import { useState } from "react";
import { Share, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { Badge, Banner, Button, Card, Field, Row, Screen, T, useToast } from "@/components/ui";
import { KV, QueryView, Segmented, SectionTitle } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { useOnline } from "@/offline/network";
import { useSessions } from "@/auth/SessionProvider";
import { formatNumber } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import PayQr from "@/modules/pay/PayQr";
import { cashRequest, classifyPayError, createBody, dentalPayOn, openLink, parseAmount, payKey, paymentsOf, paymentsPath, payTone, payUi, radiologyPayOn, type OnlinePayment, type PayFailure, type PayProduct } from "@/modules/pay/online";

const money = (minor: number, currency: string, lang: string) => `${formatNumber(minor / 100, lang, 2)} ${currency}`;

/**
 * Front-desk collection for one Radiology booking or Dental invoice: a pay link shown as a QR (through the gateway), cash recorded on the product's
 * own route, and the status of every online payment with its refunds. Only the gateway's signed callback marks a payment paid; offline sends nothing.
 */
export default function CollectPayment() {
  const p = useLocalSearchParams<{ product?: string; id?: string; title?: string; balanceMinor?: string; currency?: string; rev?: string }>();
  const product: PayProduct | null = p.product === "radiology" || p.product === "dental" ? p.product : null;
  const id = String(p.id ?? "");
  const { t, i18n } = useTranslation(); const lang = i18n.language; const toast = useToast(); const qc = useQueryClient(); const online = useOnline();
  const { sessions } = useSessions();
  const me = useRead<{ kiorlyPay?: boolean }>("radiology", "/me", { enabled: product === "radiology" });
  const on = product === "radiology" ? radiologyPayOn(me.data) : dentalPayOn(sessions.dental?.bootstrap?.flags);
  const q = useRead<unknown>(product ?? "radiology", paymentsPath(product ?? "radiology", id), { enabled: !!product && !!id, refetchInterval: 10_000 });
  const refresh = usePullRefresh(q);
  const [purpose, setPurpose] = useState<"FULL" | "DEPOSIT">("FULL"); const [amount, setAmount] = useState(""); const [cash, setCash] = useState("");
  const [busy, setBusy] = useState<string | null>(null); const [fail, setFail] = useState<PayFailure | null>(null);
  if (!product || !id) return <Screen testID="pay-collect"><Banner tone="warning" body={t("deskPay.noSubject")} /></Screen>;
  const payments = paymentsOf(q.data); const link = openLink(payments);
  const run = async (key: string, fn: () => Promise<unknown>, okMsg: string) => {
    setFail(null); if (!online) { setFail("offline"); return; }
    setBusy(key);
    try { await fn(); haptic.success(); toast.show(t(okMsg)); await qc.invalidateQueries({ queryKey: [product] }); await q.refetch(); } catch (e) { setFail(classifyPayError(e)); } finally { setBusy(null); }
  };
  const createLink = () => { const amt = product === "dental" && amount.trim() ? parseAmount(amount) : null; if (product === "dental" && amount.trim() && !amt) return; void run("link", () => api.post(product, paymentsPath(product, id), createBody(product, { purpose, amountMinor: amt }), { idempotencyKey: payKey(id) }), "deskPay.linkReady"); };
  const recordCash = () => { const amt = parseAmount(cash); if (product === "dental" && !amt) return; const r = cashRequest(product, id, { amountMinor: amt ?? undefined, expectedRev: p.rev ? Number(p.rev) : undefined }); void run("cash", () => api.post(product, r.path, r.body), "deskPay.cashRecorded"); };
  const errText = (f: PayFailure) => t(`deskPay.err.${f}`);
  return (
    <Screen refresh={refresh} testID="pay-collect">
      <Stack.Screen options={{ title: t("deskPay.title") }} />
      {p.title ? <T variant="h2" accessibilityRole="header">{p.title}</T> : null}
      {p.balanceMinor ? <KV k={t("deskPay.due")} v={money(Number(p.balanceMinor), p.currency ?? "EGP", lang)} /> : null}
      {!online ? <Banner tone="warning" body={t("deskPay.offline")} testID="pay-offline" /> : null}
      {fail ? <Banner tone={fail === "FEATURE_DISABLED" || fail === "ONLINE_PAY_NOT_CONFIGURED" || fail === "MARKETPLACE_PAYMENT_NOT_ENABLED" ? "ink" : "warning"} body={errText(fail)} testID={`pay-fail-${fail}`} /> : null}

      <SectionTitle title={t("deskPay.online")} />
      {!on ? <Banner tone="ink" body={t("deskPay.err.FEATURE_DISABLED")} testID="pay-off" /> : link ? (
        <Card style={{ gap: 10, alignItems: "center" }} testID="pay-link">
          <T style={{ textAlign: "center" }}>{t("deskPay.scan", { amount: money(link.amountMinor, link.currency, lang) })}</T>
          <PayQr value={link.payUrl!} label={t("deskPay.qrA11y")} />
          <Row gap={8}><Button small variant="secondary" icon="share" title={t("deskPay.shareLink")} onPress={() => void Share.share({ message: link.payUrl! }).catch(() => undefined)} testID="pay-share" /><Button small variant="secondary" title={t("deskPay.check")} onPress={() => void q.refetch()} testID="pay-check" /></Row>
          <T variant="caption" muted style={{ textAlign: "center" }}>{t("deskPay.signedNote")}</T>
        </Card>
      ) : (
        <Card style={{ gap: 10 }} testID="pay-create">
          {product === "radiology" ? <Segmented value={purpose} onChange={setPurpose} options={[{ value: "FULL" as const, label: t("deskPay.full") }, { value: "DEPOSIT" as const, label: t("deskPay.deposit") }]} testID="pay-purpose" /> : <Field label={t("deskPay.amountOptional")} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" testID="pay-amount" />}
          <Button icon="scan" title={t("deskPay.createLink")} onPress={createLink} loading={busy === "link"} disabled={!online || (product === "dental" && !!amount.trim() && !parseAmount(amount))} testID="pay-create-link" />
        </Card>)}

      <SectionTitle title={t("deskPay.cash")} />
      <Card style={{ gap: 8 }} testID="pay-cash">
        {product === "dental" ? <Field label={t("deskPay.cashAmount")} value={cash} onChangeText={setCash} keyboardType="decimal-pad" testID="pay-cash-amount" /> : <T variant="small" muted>{t("deskPay.cashRadiology")}</T>}
        <Button variant="secondary" icon="check" title={t("deskPay.recordCash")} onPress={recordCash} loading={busy === "cash"} disabled={!online || (product === "dental" && !parseAmount(cash))} testID="pay-record-cash" />
      </Card>

      <SectionTitle title={t("deskPay.history")} />
      <QueryView q={q} cached={q.fromCache} isEmpty={() => !payments.length} empty={{ icon: "card", title: t("deskPay.none") }}>
        {() => <View style={{ gap: 8 }}>{payments.map((x: OnlinePayment) => { const u = payUi(x.status); return (
          <Card key={x.intentId} style={{ gap: 4 }} testID={`pay-row-${x.intentId}`}>
            <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{money(x.amountMinor, x.currency, lang)}</T><Badge tone={payTone(u)} label={t(`deskPay.state.${u}`)} testID={`pay-state-${x.intentId}`} /></Row>
            <T variant="small" muted>{t(`deskPay.purpose.${x.purpose}`, { defaultValue: x.purpose })}{x.refundedMinor ? ` · ${t("deskPay.refunded", { amount: money(x.refundedMinor, x.currency, lang) })}` : ""}</T>
            {(x.refunds ?? []).map((r) => <T key={r.refundId} variant="caption" muted>{t("deskPay.refundLine", { amount: money(r.amountMinor, x.currency, lang), status: t(`deskPay.refundState.${r.status}`, { defaultValue: r.status }) })}</T>)}
          </Card>); })}</View>}
      </QueryView>
    </Screen>
  );
}
