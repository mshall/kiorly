import { Stack as Nav, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Screen, T } from "@/components/ui";
import { ListRow } from "@/components/kit";
import { EmptyState } from "@/components/states";
import { useWorkspaces } from "@/workspace/hooks";
import { workspaceName } from "@/workspace/workspaces";
import { haptic } from "@/lib/haptics";
import { useLabel } from "@/workspace/ui";

export default function Workspaces() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const label = useLabel();
  const { list, active, select } = useWorkspaces();
  return (
    <Screen testID="workspaces" style={{ gap: 10 }}>
      <Nav.Screen options={{ title: t("ws.title") }} />
      <T variant="small" muted>{t("ws.switchHint")}</T>
      {!list.length ? <EmptyState icon="home" title={t("ws.empty")} hint={t("ws.emptyHint")} /> : null}
      {list.map((w) => (
        <ListRow key={w.id} testID={`ws-${w.id}`} icon={w.icon} title={workspaceName(w, i18n.language)} subtitle={[w.product ? t(`product.${w.product}`) : null, w.role ? t(`ws.role.${w.role}`, { defaultValue: w.role }) : w.roleText ? label("userRole", w.roleText) : null].filter(Boolean).join(" · ")}
          badge={w.id === active?.id ? t("ws.current") : undefined} badgeTone="success"
          onPress={() => { haptic.select(); select(w.id); router.push(w.route as never); }} />
      ))}
      <ListRow icon="plus" title={t("ws.addBusiness")} subtitle={t("ws.addBusinessWeb")} testID="ws-add-business" />
    </Screen>
  );
}
