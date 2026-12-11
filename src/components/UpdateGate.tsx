import { StyleSheet, View } from "react-native";
import Constants from "expo-constants";
import { useTranslation } from "react-i18next";
import { isUpdateRequired } from "@kiorly/mobile-foundation";
import { useSessions } from "@/auth/SessionProvider";
import { useTheme } from "@/theme";
import { T } from "@/components/ui";

/** Blocks a build older than the `minAppVersion` any signed-in product sends in its bootstrap. Fails open: no minimum never locks staff out of their work. */
export function UpdateGate() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { products, bootstrapOf } = useSessions();
  if (!products.some((p) => isUpdateRequired(Constants.expoConfig?.version, bootstrapOf(p)?.minAppVersion))) return null;
  return (
    <View testID="update-required" accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: colors.ground, justifyContent: "center", padding: 24, gap: 12 }]}>
      <T variant="h2" accessibilityRole="header">{t("update.title")}</T>
      <T muted>{t("update.body")}</T>
    </View>
  );
}
