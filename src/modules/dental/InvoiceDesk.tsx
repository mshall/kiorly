import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Checkbox, Sheet, T } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead } from "@/hooks/useRead";
import { post, type PlanView } from "@/modules/dental/work";
import { Confirm, useDental, useWrite } from "@/modules/dental/shared";
import { billableItems, canBill, draftInvoiceBody } from "@/modules/dental/frontdesk";

/** Billing actions on the phone (gap D07, permission dental.billing.manage): draft an invoice from unbilled plan items, then issue it. Prices come from the practice fee schedule on the server. */
export function NewInvoiceButton({ patientRef, onDone }: { patientRef: string; onDone: () => void }) {
  const { t } = useTranslation(); const d = useDental(); const w = useWrite(); const [open, setOpen] = useState(false); const [pick, setPick] = useState<{ planId: string; items: string[] } | null>(null);
  const plans = useRead<{ plans: PlanView[] }>("dental", `/patients/${encodeURIComponent(patientRef)}/plans`, { enabled: open });
  if (!canBill(d.perms)) return null;
  const toggle = (planId: string, id: string) => setPick((p) => (p?.planId === planId ? { planId, items: p.items.includes(id) ? p.items.filter((x) => x !== id) : [...p.items, id] } : { planId, items: [id] }));
  return <>
    <Button title={t("wcStaff.dental.newInvoice")} variant="secondary" icon="plus" onPress={() => { setPick(null); setOpen(true); }} testID="invoice-new" />
    <Sheet visible={open} onClose={() => setOpen(false)} title={t("wcStaff.dental.newInvoice")} testID="invoice-sheet"
      footer={<Button title={t("wcStaff.dental.draftInvoice", { count: pick?.items.length ?? 0 })} disabled={!pick?.items.length} loading={w.busy} testID="invoice-draft"
        onPress={async () => { if (!pick?.items.length) return; if (await w.run(() => post("/invoices", draftInvoiceBody(patientRef, pick.planId, pick.items)), t("wcStaff.dental.drafted"))) { setOpen(false); onDone(); } }} />}>
      <QueryView q={plans} isEmpty={(x) => !x.plans.some((p) => billableItems(p).length)} empty={{ icon: "file", title: t("wcStaff.dental.nothingToBill") }}>
        {({ plans: list }) => <View style={{ gap: 10 }}>{list.filter((p) => billableItems(p).length).map((p) => <View key={p.id} style={{ gap: 6 }}>
          <T weight="semibold" forceLatin>{p.plan.id}</T>
          {billableItems(p).map((i) => <Checkbox key={i.id} testID={`bill-${i.id}`} checked={pick?.planId === p.plan.id && pick.items.includes(i.id)} onChange={() => toggle(p.plan.id, i.id)} label={`${i.procedureCode}${i.tooth ? ` · ${i.tooth}` : ""}`} />)}
        </View>)}<T variant="caption" muted>{t("wcStaff.dental.pricesFromServer")}</T></View>}
      </QueryView>
    </Sheet>
  </>;
}

export function IssueInvoiceButton({ id, rev, number, onDone }: { id: string; rev: number | undefined; number: string; onDone: () => void }) {
  const { t } = useTranslation(); const d = useDental(); const w = useWrite(); const [open, setOpen] = useState(false);
  if (!canBill(d.perms)) return null;
  return <>
    <Button small title={t("wcStaff.dental.issue")} onPress={() => setOpen(true)} testID={`issue-${id}`} accessibilityLabel={`${t("wcStaff.dental.issue")} ${number}`} />
    <Confirm visible={open} title={t("wcStaff.dental.issueTitle", { number })} body={t("wcStaff.dental.issueBody")} confirm={t("wcStaff.dental.issue")} busy={w.busy} testID="issue-sheet" onClose={() => setOpen(false)}
      onConfirm={async () => { if (await w.run(() => post(`/invoices/${id}/issue`, { expectedRev: rev }), t("wcStaff.dental.issued"))) { setOpen(false); onDone(); } }} />
  </>;
}
