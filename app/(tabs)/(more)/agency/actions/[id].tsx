import { useState } from "react";
import { View } from "react-native";
import { Stack as Nav, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, Field, Row, T, useToast } from "@/components/ui";
import { EmptyState } from "@/components/states";
import { usePlatformRead, usePlatformWrite } from "@/workspace/hooks";
import { PlatformScreen, useLabel } from "@/workspace/ui";
import { ACTION_NEXT } from "@/modules/pro/logic";
import type { Action } from "@/modules/pro/types";

export default function ActionCenter() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const label = useLabel();
  const toast = useToast();
  const base = `/revenue-assurance/agency/${encodeURIComponent(String(id))}/actions`;
  const q = usePlatformRead<Action[]>(base, !!id);
  const refresh = usePlatformWrite<Record<string, never>>("POST", () => `${base}/refresh`);
  const move = usePlatformWrite<{ action: string; to: string; measuredOutcome?: string }>("POST", (b) => `${base}/${encodeURIComponent(b.action)}/transition`, ({ action: _action, ...body }) => body);
  const [outcome, setOutcome] = useState("");
  // the platform refuses a second approval or verification by the same person; its message says why
  const run = (action: string, to: string) => {
    if (to === "VERIFIED" && outcome.trim().length < 5) { toast.show(t("pro.outcomeNeeded"), "error"); return; }
    move.mutate({ action, to, ...(to === "VERIFIED" ? { measuredOutcome: outcome.trim() } : {}) }, { onError: (e) => toast.show(e.message, "error"), onSuccess: () => setOutcome("") });
  };
  return (
    <>
      <Nav.Screen options={{ title: t("pro.actions") }} />
      <PlatformScreen q={q} testID="actions">
        {(rows) => (
          <>
            <Button small variant="secondary" icon="sync" title={t("pro.actionsRefresh")} loading={refresh.isPending} onPress={() => refresh.mutate({}, { onError: (e) => toast.show(e.message, "error") })} testID="actions-refresh" />
            {!rows.length ? <EmptyState icon="check" title={t("pro.noActions")} /> : null}
            {rows.map((a) => (
              <Card key={a.id} testID={`action-${a.id}`} style={{ gap: 8 }}>
                <Row style={{ justifyContent: "space-between" }}><T weight="semibold" style={{ flex: 1 }}>{label("rule", a.ruleId)}</T><Badge label={label("severity", a.severity)} tone={a.severity === "P0" ? "danger" : "warning"} /></Row>
                <T variant="small">{a.recommendation}</T>
                <T variant="caption" muted>{t("pro.evidence")}: {a.evidence.join(" · ")}</T>
                <T variant="caption" muted>{label("actionStatus", a.status)}{a.measuredOutcome ? ` · ${a.measuredOutcome}` : ""}</T>
                {ACTION_NEXT[a.status]?.includes("VERIFIED") ? <Field label={t("pro.outcome")} value={outcome} onChangeText={setOutcome} testID={`outcome-${a.id}`} /> : null}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {(ACTION_NEXT[a.status] ?? []).map((to) => <Button key={to} small variant={to === "DISMISSED" ? "ghost" : "secondary"} title={label("actionStatus", to)} disabled={move.isPending} onPress={() => run(a.id, to)} testID={`move-${a.id}-${to}`} />)}
                </View>
              </Card>
            ))}
          </>
        )}
      </PlatformScreen>
    </>
  );
}
