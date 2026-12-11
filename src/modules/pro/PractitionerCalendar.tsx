import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card, Field, T, useToast } from "@/components/ui";
import { SectionTitle } from "@/components/kit";
import { usePlatformConnection, usePlatformRead, usePlatformWrite } from "@/workspace/hooks";
import { PlatformState } from "@/workspace/ui";
import { parseWhen } from "./logic";
import { EntryRow, Section } from "./parts";
import type { CalendarData } from "./types";

const DAY = 86_400_000;

/** One practitioner calendar across organisations. Other organisations' entries arrive as busy time with no details. */
export function PractitionerCalendar() {
  const { t } = useTranslation();
  const toast = useToast();
  const { connected, ownGrant } = usePlatformConnection();
  const path = useMemo(() => {
    const from = new Date(); from.setHours(0, 0, 0, 0);
    return `/professional/me/calendar?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(new Date(from.getTime() + 14 * DAY).toISOString())}`;
  }, []);
  const q = usePlatformRead<CalendarData>(path);
  const add = usePlatformWrite<{ startsAt: string; endsAt: string; title?: string }>("POST", () => "/professional/me/calendar/blocks");
  const remove = usePlatformWrite<{ id: string }>("DELETE", (b) => `/professional/me/calendar/blocks/${encodeURIComponent(b.id)}`);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(""); const [start, setStart] = useState(""); const [end, setEnd] = useState("");
  // A person who only uses one product's calendar is not told about the professional one.
  if (!connected) return null;
  if (!q.data) return ownGrant ? <PlatformState q={q} /> : null;
  const save = () => {
    const startsAt = parseWhen(start); const endsAt = parseWhen(end);
    if (!startsAt || !endsAt || endsAt <= startsAt) { toast.show(t("pro.blockBad"), "error"); return; }
    add.mutate({ startsAt, endsAt, ...(title.trim() ? { title: title.trim() } : {}) }, { onError: (e) => toast.show(e.message, "error"), onSuccess: () => { setOpen(false); setTitle(""); setStart(""); setEnd(""); } });
  };
  const entries = q.data.entries.filter((e) => e.state !== "CANCELLED");
  return (
    <>
      <SectionTitle title={t("pro.myCalendar")} />
      {q.data.conflicts.length ? <T variant="small" testID="calendar-conflicts">{t("pro.conflicts", { count: q.data.conflicts.length })}</T> : null}
      <Section title={t("pro.upcoming")} empty={t("pro.noCalendar")} count={entries.length}>
        {entries.map((e) => (
          <EntryRow key={e.id} entry={e} title={e.privateTitle ?? undefined} onPress={e.source === "PERSONAL" ? () => remove.mutate({ id: e.id }, { onError: (x) => toast.show(x.message, "error") }) : undefined} />
        ))}
      </Section>
      {entries.some((e) => e.source === "PERSONAL") ? <T variant="caption" muted>{t("pro.tapToRemove")}</T> : null}
      {open ? (
        <Card style={{ gap: 8 }}>
          <Field label={t("pro.blockTitle")} value={title} onChangeText={setTitle} testID="block-title" />
          <Field label={t("pro.blockStart")} value={start} onChangeText={setStart} keyboardType="numbers-and-punctuation" testID="block-start" />
          <Field label={t("pro.blockEnd")} value={end} onChangeText={setEnd} keyboardType="numbers-and-punctuation" testID="block-end" />
          <Button title={t("pro.blockSave")} onPress={save} loading={add.isPending} testID="block-save" />
        </Card>
      ) : <Button small variant="secondary" icon="plus" title={t("pro.block")} onPress={() => setOpen(true)} testID="block-open" />}
    </>
  );
}
