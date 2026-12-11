import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ListRow } from "@/components/kit";
import { usePlatformConnection, useWorkspaces } from "./hooks";
import { workspaceName } from "./workspaces";

/** Persistent switcher on Home: shown once there is something to switch to, or a Passport workspace to open. */
export function WorkspaceCard() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { connected } = usePlatformConnection();
  const { list, active } = useWorkspaces();
  if (!connected || !active || (list.length < 2 && active.kind === "product")) return null;
  return <ListRow testID="workspace-card" icon={active.icon} title={workspaceName(active, i18n.language)} subtitle={t("ws.current")} badge={t("ws.switch")} badgeTone="ink" onPress={() => router.push("/workspaces" as never)} />;
}

/** Work tab: the non-product workspaces (product tiles are listed by the tab itself). */
export function PlatformWork() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { list, select } = useWorkspaces();
  const rows = list.filter((w) => w.kind !== "product");
  if (!rows.length) return null;
  return (
    <>
      {rows.map((w) => <ListRow key={w.id} testID={`work-${w.id}`} icon={w.icon} title={workspaceName(w, i18n.language)} subtitle={w.role ? t(`ws.role.${w.role}`, { defaultValue: w.role }) : ""} onPress={() => { select(w.id); router.push(w.route as never); }} />)}
    </>
  );
}
