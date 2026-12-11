import { useState } from "react";
import { Stack as Nav, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Button, Card, Field, Screen, T, useToast } from "@/components/ui";
import { KV, SectionTitle } from "@/components/kit";
import { usePlatformConnection, usePlatformWrite } from "@/workspace/hooks";
import { money } from "@/workspace/format";
import { PlatformState } from "@/workspace/ui";
import { TWIN_CHANGES, TWIN_FIELDS, twinBody } from "@/modules/pro/logic";
import type { Twin, TwinRun } from "@/modules/pro/types";

/** What-if on the platform's twin engine, from the person's own assumptions. Nothing is saved or changed. */
export default function BusinessTwin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { connected } = usePlatformConnection();
  const [currency, setCurrency] = useState("EGP");
  const [form, setForm] = useState<Record<string, string>>({});
  const run = usePlatformWrite<NonNullable<ReturnType<typeof twinBody>>, Twin>("POST", () => `/revenue-assurance/agency/${encodeURIComponent(String(id))}/twin`);
  const set = (k: string) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const submit = () => {
    const body = twinBody(currency.trim().toUpperCase(), form);
    if (!body) { toast.show(t("pro.twinInvalid"), "error"); return; }
    run.mutate(body, { onError: (e) => toast.show(e.message, "error") });
  };
  const column = (title: string, r: TwinRun, cur: string) => (
    <Card style={{ gap: 4 }}>
      <T weight="semibold">{title}</T>
      <KV k={t("pro.served")} v={r.servedCases} />
      <KV k={t("pro.unserved")} v={r.unservedCases} />
      <KV k={t("pro.revenue")} v={money(r.revenueMinor, cur, i18n.language)} />
      <KV k={t("pro.contribution")} v={money(r.contributionMinor, cur, i18n.language)} />
    </Card>
  );
  return (
    <Screen testID="twin" style={{ gap: 10 }}>
      <Nav.Screen options={{ title: t("pro.twin") }} />
      {!connected ? <PlatformState q={{ data: undefined, isError: false, error: null, refetch: async () => ({}) as never }} /> : (
        <>
          <T muted>{t("pro.twinHint")}</T>
          <SectionTitle title={t("pro.twinBaseline")} />
          <Field label={t("pro.currency")} value={currency} onChangeText={setCurrency} autoCapitalize="characters" testID="twin-currency" />
          {TWIN_FIELDS.map((k) => <Field key={k} label={t(`pro.${k}`)} value={form[k] ?? ""} onChangeText={set(k)} keyboardType="number-pad" testID={`twin-${k}`} />)}
          <SectionTitle title={t("pro.twinChange")} />
          {TWIN_CHANGES.map((k) => <Field key={k} label={t(`pro.${k}`)} value={form[k] ?? ""} onChangeText={set(k)} keyboardType="numbers-and-punctuation" placeholder="0" testID={`twin-${k}`} />)}
          <Button title={t("pro.twinRun")} onPress={submit} loading={run.isPending} testID="twin-run" />
          {run.data ? (
            <>
              <T variant="caption" muted>{t("pro.simulation")}</T>
              {column(t("pro.baseline"), run.data.baseline, run.data.currency)}
              {column(t("pro.scenario"), run.data.scenario, run.data.currency)}
              <KV k={t("pro.delta")} v={money(run.data.contributionDeltaMinor, run.data.currency, i18n.language)} />
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}
