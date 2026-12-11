import { useState } from "react";
import { Stack as Nav, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, Field, Row, T, useToast } from "@/components/ui";
import { KV } from "@/components/kit";
import { EmptyState } from "@/components/states";
import { formatDay, formatTime } from "@/lib/format";
import { usePlatformRead, usePlatformWrite } from "@/workspace/hooks";
import { PlatformScreen, useLabel } from "@/workspace/ui";
import { nextDriverStep } from "@/modules/pro/logic";
import type { DriverTask } from "@/modules/pro/types";

const STEP_KEY = { EN_ROUTE: "pro.enRoute", ON_BOARD: "pro.onBoard", COMPLETED: "pro.completed" } as const;

/** Driver: assigned transfers only. The platform sends no medical information, and none is shown. */
export default function DriverTasks() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const label = useLabel();
  const toast = useToast();
  const lang = i18n.language;
  const base = `/medical-travel/agencies/${encodeURIComponent(String(id))}/my-tasks`;
  const q = usePlatformRead<DriverTask[]>(base, !!id);
  const update = usePlatformWrite<{ task: string; status?: string; incident?: string }>("POST", (b) => `${base}/${encodeURIComponent(b.task)}`, ({ task: _task, ...body }) => body);
  const [report, setReport] = useState<string | null>(null);
  const [text, setText] = useState("");
  const fail = () => toast.show(t("states.errorBody"), "error");
  return (
    <>
      <Nav.Screen options={{ title: t("pro.driver") }} />
      <PlatformScreen q={q} testID="driver">
        {(rows) => !rows.length ? <EmptyState icon="truck" title={t("pro.noTransfers")} /> : rows.map((x) => {
          const step = nextDriverStep(x.status);
          return (
            <Card key={x.id} testID={`transfer-${x.id}`} style={{ gap: 8 }}>
              <Row style={{ justifyContent: "space-between" }}><T variant="h2">{formatTime(x.startsAt, lang)} · {formatDay(x.startsAt, lang)}</T><Badge label={label("status", x.status)} /></Row>
              <T weight="semibold">{x.traveller}</T>
              <KV k={t("pro.pickup")} v={x.pickup} />
              <KV k={t("pro.dropoff")} v={x.dropoff} />
              <T variant="caption" muted>{[t("pro.passengers", { count: x.passengers }), x.flightRef ? t("pro.flight", { ref: x.flightRef }) : ""].filter(Boolean).join(" · ")}</T>
              {step ? <Button title={t(STEP_KEY[step])} loading={update.isPending && update.variables?.task === x.id} onPress={() => update.mutate({ task: x.id, status: step }, { onError: fail })} testID={`step-${x.id}`} /> : null}
              {x.status !== "COMPLETED" && x.status !== "CANCELLED" ? (
                report === x.id ? (
                  <>
                    <Field label={t("pro.incident")} value={text} onChangeText={setText} multiline testID="incident-text" />
                    <Button small title={t("pro.incidentSend")} disabled={text.trim().length < 3} onPress={() => update.mutate({ task: x.id, incident: text.trim() }, { onError: fail, onSuccess: () => { setReport(null); setText(""); toast.show(t("pro.incidentSent"), "success"); } })} testID="incident-send" />
                  </>
                ) : <Button small variant="secondary" icon="alert" title={t("pro.incident")} onPress={() => { setReport(x.id); setText(""); }} testID={`incident-${x.id}`} />
              ) : null}
            </Card>
          );
        })}
      </PlatformScreen>
    </>
  );
}
