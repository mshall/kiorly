import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Banner, Button, Row } from "@/components/ui";
import type { Act } from "@/modules/radiology/logic";

/** Buttons for the actions the server may allow. Risky ones ask once. Errors are worded by the caller's `useAct`. */
export default function ActionRow({ acts, busy, onRun, testID }: { acts: Act[]; busy: string | null; onRun: (a: Act) => void; testID?: string }) {
  const { t } = useTranslation();
  const [ask, setAsk] = useState<Act | null>(null);
  if (!acts.length) return null;
  return (
    <>
      <Row gap={8} style={{ flexWrap: "wrap" }} testID={testID}>
        {acts.map((a) => (
          <Button key={a.key} small variant={a.tone === "primary" ? "primary" : a.tone === "danger" ? "secondary" : "secondary"} title={t(`radiology.actions.${a.key}`)} loading={busy === a.key} disabled={!!busy}
            onPress={() => (a.confirm ? setAsk(a) : onRun(a))} testID={`act-${a.key}`} />
        ))}
      </Row>
      {ask ? (
        <Banner tone="warning" title={t(`radiology.actions.${ask.key}`)} body={t("radiology.confirmAsk")} testID="act-confirm">
          <Row gap={8}><Button small title={t("radiology.confirmYes")} onPress={() => { const a = ask; setAsk(null); onRun(a); }} testID="act-confirm-yes" />
            <Button small variant="secondary" title={t("common.cancel")} onPress={() => setAsk(null)} testID="act-confirm-no" /></Row>
        </Banner>) : null}
    </>
  );
}
