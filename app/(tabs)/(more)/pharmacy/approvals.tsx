import { useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Card, Row, Screen, T, useToast } from "@/components/ui";
import { KV, QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { api } from "@/api/client";
import { usePh } from "@/modules/pharmacy/hooks";
import { money, type Po } from "@/modules/pharmacy/lib";
import { approvalView, approveErrorKey, type PoApprovalStatus } from "@/modules/pharmacy/owner";
import { useOnline } from "@/offline/network";
import { haptic } from "@/lib/haptics";

type DraftPo = Po & { totalCost?: string; createdAt?: string };

/** Draft purchase orders waiting for approval (gap P09). Approving is one person's vote; the server enforces the tiers, "the requester cannot approve" and one vote per person. Never queued offline. */
export default function PoApprovals() {
  const { t } = usePh();
  const q = useRead<DraftPo[]>("pharmacy", "/purchase-orders", { query: { status: "DRAFT" } });
  const refresh = usePullRefresh(q);
  return (
    <Screen refresh={refresh} testID="po-approvals">
      <Stack.Screen options={{ title: t("wcStaff.ph.approvals") }} />
      <QueryView q={q} cached={q.fromCache} isEmpty={(d) => !d.some((p) => p.status === "DRAFT")} empty={{ icon: "check", title: t("wcStaff.ph.noDrafts"), hint: t("wcStaff.ph.noDraftsHint") }}>
        {(d) => <View style={{ gap: 10 }}>{d.filter((p) => p.status === "DRAFT").map((p) => <PoCard key={p.id} po={p} />)}</View>}
      </QueryView>
    </Screen>
  );
}

function PoCard({ po }: { po: DraftPo }) {
  const { t, lang } = usePh(); const toast = useToast(); const online = useOnline(); const qc = useQueryClient();
  const st = useRead<PoApprovalStatus>("pharmacy", `/purchasing/purchase-orders/${po.id}/approvals`);
  const [busy, setBusy] = useState(false);
  const v = approvalView(st.data);
  const approve = async () => {
    if (!online) { toast.show(t("pharmacy.offlineOnly"), "error"); return; }
    setBusy(true);
    try { await api.post("pharmacy", `/purchasing/purchase-orders/${po.id}/approve`, {}); haptic.success(); toast.show(t("wcStaff.ph.approved"), "success"); await st.refetch(); void qc.invalidateQueries({ queryKey: ["pharmacy", "/purchase-orders"] }); }
    catch (e) { haptic.error(); toast.show(t(approveErrorKey(e)), "error"); }
    finally { setBusy(false); }
  };
  return (
    <Card style={{ gap: 8 }} testID={`draft-${po.id}`}>
      <Row style={{ justifyContent: "space-between" }}>
        <T weight="semibold" forceLatin>{po.poNumber}</T>
        <Badge testID={`approval-${po.id}`} tone={v.key === "ready" ? "success" : v.key === "notRequired" ? "muted" : "warning"} label={t(`wcStaff.ph.approval.${v.key}`, { count: v.n })} />
      </Row>
      <KV k={t("wcStaff.ph.supplier")} v={po.supplier?.name ?? "-"} />
      <KV k={t("wcStaff.ph.total")} v={money(st.data?.total ?? po.totalCost, lang)} />
      <KV k={t("wcStaff.ph.lines")} v={po.lines.length} />
      {st.data?.policyEnabled ? <KV k={t("wcStaff.ph.votes")} v={`${st.data.approved}/${st.data.required}`} /> : null}
      {st.data?.policyEnabled && !st.data.satisfied ? <Button title={t("wcStaff.ph.approve")} onPress={approve} loading={busy} disabled={!online} testID={`approve-${po.id}`} accessibilityLabel={`${t("wcStaff.ph.approve")} ${po.poNumber}`} /> : null}
      {st.data && !st.data.policyEnabled ? <T variant="small" muted>{t("wcStaff.ph.noPolicy")}</T> : null}
    </Card>
  );
}
