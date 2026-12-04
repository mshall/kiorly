import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { Badge, Card, Row, T } from "@/components/ui";
import { KV, QueryView } from "@/components/kit";
import { useRead } from "@/hooks/useRead";
import { useRouter } from "expo-router";
import { formatDay, formatNumber } from "@/lib/format";
import { billingTotals, invoiceTone, type InvoiceRow } from "@/modules/dental/billing";
import { IssueInvoiceButton, NewInvoiceButton } from "@/modules/dental/InvoiceDesk";

const money = (minor: number, currency: string, lang: string) => `${formatNumber(minor / 100, lang, 2)} ${currency}`;

/** Billing summary for one patient: invoiced, paid and balance due, then each invoice. Billing staff draft invoices from plan items and issue them here (D07); refunds stay on the web. */
export default function BillingPanel({ patientRef }: { patientRef: string }) {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const router = useRouter();
  const q = useRead<{ invoices: InvoiceRow[] }>("dental", "/invoices", { query: { patientRef } });
  return (
    <View style={{ gap: 10 }}>
    <NewInvoiceButton patientRef={patientRef} onDone={() => void q.refetch()} />
    <QueryView q={q} cached={q.fromCache} isEmpty={(x) => !x.invoices.length} empty={{ icon: "file", title: t("dental.billing.none") }}>
      {({ invoices }) => { const tot = billingTotals(invoices); const cur = invoices[0]?.invoice?.currency ?? "EGP";
        return (
          <View style={{ gap: 10 }} testID="dental-billing">
            <Card style={{ gap: 6 }} testID="dental-billing-totals">
              <KV k={t("dental.billing.invoiced")} v={money(tot.invoiced, cur, lang)} />
              <KV k={t("dental.billing.paid")} v={money(tot.paid, cur, lang)} />
              <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{t("dental.billing.balance")}</T><T weight="semibold" testID="dental-billing-balance">{money(tot.balance, cur, lang)}</T></Row>
              {tot.drafts ? <T variant="caption" muted>{t("dental.billing.drafts", { count: tot.drafts })}</T> : null}
            </Card>
            {invoices.map((r) => (
              <Card key={r.id} style={{ gap: 4 }} testID={`invoice-${r.id}`} accessibilityLabel={`${r.number ?? r.id}. ${t("deskPay.open")}`} onPress={r.state === "VOID" || r.state === "DRAFT" ? undefined : () => router.push({ pathname: "/pay/collect", params: { product: "dental", id: r.id, title: r.number ?? r.id, balanceMinor: String(r.balanceMinor), currency: r.invoice?.currency ?? cur, rev: String((r as { rev?: number }).rev ?? "") } } as never)}>
                <Row style={{ justifyContent: "space-between" }}><T weight="medium" forceLatin>{r.number ?? r.id}</T><Badge tone={invoiceTone(r.state)} label={t(`dental.billing.state.${r.state}`, { defaultValue: r.state })} /></Row>
                <T variant="small" muted>{[r.invoice?.issuedAt || r.invoice?.createdAt ? formatDay((r.invoice?.issuedAt ?? r.invoice?.createdAt)!, lang) : null, money(r.totalMinor, r.invoice?.currency ?? cur, lang)].filter(Boolean).join(" · ")}</T>
                {r.state === "DRAFT" ? <IssueInvoiceButton id={r.id} rev={(r as { rev?: number }).rev} number={r.number ?? r.id} onDone={() => void q.refetch()} /> : null}
                {r.balanceMinor > 0 && r.state !== "VOID" && r.state !== "DRAFT" ? <T variant="small">{t("dental.billing.due", { amount: money(r.balanceMinor, r.invoice?.currency ?? cur, lang) })}</T> : null}
              </Card>
            ))}
            <T variant="caption" muted>{t("dental.billing.webOnly")}</T>
          </View>
        ); }}
    </QueryView>
    </View>
  );
}
