import { Fragment } from "react";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen, T } from "@/components/ui";
import { ListRow } from "@/components/kit";
import { EmptyState } from "@/components/states";
import { useSessions } from "@/auth/SessionProvider";
import { PRODUCT_META } from "@/api/products";
import { calendarTiles, tilesFor } from "@/modules/registry";
import { haptic } from "@/lib/haptics";
import { PractitionerCalendar } from "@/modules/pro/PractitionerCalendar";
import { usePlatformConnection } from "@/workspace/hooks";

/** Calendar tab: the person's one professional calendar (platform), then the product schedules they are allowed to open. */
export default function Calendar() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { sessions, products, isEntitled } = useSessions();
  const { connected } = usePlatformConnection();
  const groups = products.filter(isEntitled).map((p) => ({ product: p, tiles: calendarTiles(tilesFor(p, sessions[p]?.bootstrap?.modules, sessions[p]?.bootstrap)) })).filter((g) => g.tiles.length);
  return (
    <Screen style={{ paddingTop: insets.top + 8 }} title={t("calendar.title")} testID="calendar">
      <PractitionerCalendar />
      {!groups.length && !connected ? <EmptyState icon="calendar" title={t("calendar.empty")} hint={t("calendar.emptyHint")} /> : null}
      {groups.map((g) => (
        <Fragment key={g.product}>
          <T variant="h2">{t(PRODUCT_META[g.product].nameKey)}</T>
          {g.tiles.map((x) => <ListRow key={x.key} testID={`calendar-${x.key}`} icon={x.icon} title={t(`tiles.${x.key}.title`)} subtitle={t(`tiles.${x.key}.desc`)} onPress={() => { haptic.tap(); router.push(x.route as never); }} />)}
        </Fragment>
      ))}
    </Screen>
  );
}
