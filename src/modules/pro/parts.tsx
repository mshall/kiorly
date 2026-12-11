import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Card, T } from "@/components/ui";
import { KV, ListRow, SectionTitle } from "@/components/kit";
import { formatDay, formatTime, pick } from "@/lib/format";
import { money } from "@/workspace/format";
import { useLabel } from "@/workspace/ui";
import type { Entry, Task, Total } from "./types";

/** A titled list that says so when it is empty. */
export function Section({ title, empty, children, count, testID }: { title: string; empty?: string; count: number; children: ReactNode; testID?: string }) {
  return (
    <>
      <SectionTitle title={title} />
      {count ? children : empty ? <T muted testID={testID ? `${testID}-empty` : undefined}>{empty}</T> : null}
    </>
  );
}

export function Totals({ totals, empty }: { totals: Total[]; empty: string }) {
  const { t, i18n } = useTranslation();
  if (!totals.length) return <T muted>{empty}</T>;
  return (
    <>
      {totals.map((x) => (
        <Card key={x.currency} testID={`total-${x.currency}`} style={{ gap: 4 }}>
          <T weight="semibold">{x.currency}</T>
          <KV k={t("pro.outstanding")} v={money(x.outstandingMinor, x.currency, i18n.language)} />
          <KV k={t("pro.settled")} v={money(x.settledMinor, x.currency, i18n.language)} />
        </Card>
      ))}
    </>
  );
}

export function TaskRow({ task }: { task: Task }) {
  const { i18n } = useTranslation();
  const label = useLabel();
  const own = i18n.language.startsWith("ar") ? task.titleAr ?? task.titleEn : task.titleEn;
  const urgent = task.severity === "URGENT";
  return <ListRow testID={`task-${task.id}`} icon={urgent ? "alert" : "clipboard"} iconTone={urgent ? "danger" : task.severity === "WARNING" ? "warning" : "ink"} title={own ?? label("task", task.kind)} subtitle={[pick(task, "orgName", i18n.language), task.dueAt ? formatDay(task.dueAt, i18n.language) : ""].filter(Boolean).join(" · ")} badge={label("severity", task.severity)} />;
}

export function EntryRow({ entry, title, onPress }: { entry: Pick<Entry, "category" | "state" | "startsAt" | "endsAt">; title?: string; onPress?: () => void }) {
  const { i18n } = useTranslation();
  const label = useLabel();
  return <ListRow icon="calendar" title={title || label("category", entry.category)} subtitle={`${formatDay(entry.startsAt, i18n.language)} · ${formatTime(entry.startsAt, i18n.language)}–${formatTime(entry.endsAt, i18n.language)}`} badge={label("state", entry.state)} onPress={onPress} />;
}
