import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme";
import { KiorlyLogo } from "@/brand/kiorly-logo/KiorlyLogo.native";
import type { Workspace } from "@/workspace/workspaces";

/** Brand product (accent) for a workspace: the founder's registry decides the colours, the app only picks the id.
 *  Clinic work uses the clinic accent, organisations and facilities the business accent, travel agencies medical-travel. Home and sign-in default to business. */
export function brandProductFor(w: Pick<Workspace, "kind" | "product" | "role"> | null | undefined): string {
  if (!w) return "business";
  if (w.kind === "product") return w.product ?? "business";
  if (w.kind === "professional") return w.role === "nurse" ? "nurse" : "clinic";
  if (w.kind === "agency" || w.kind === "driver") return "medical-travel";
  return "business";
}

/** Kiorly icon mark (founder artwork via the vendored KiorlyLogo, never redrawn). `light` forces the dark-ground tone (for an indigo ground). */
export function KiorlyMark({ width = 60, light = false, product = "business" }: { width?: number; light?: boolean; product?: string }) {
  const { scheme } = useTheme();
  return <View aria-hidden><KiorlyLogo product={product} variant="icon" size={width} theme={light || scheme === "dark" ? "dark" : "light"} decorative /></View>;
}

/** Kiorly lockup with the product accent. Height in dp; follows the UI language and the chosen theme. */
export function KiorlyLockup({ height = 28, light = false, product = "business" }: { height?: number; light?: boolean; product?: string }) {
  const { scheme } = useTheme();
  const { t, i18n } = useTranslation();
  return <KiorlyLogo product={product} variant="full" size={height} lang={i18n.language.startsWith("ar") ? "ar" : "en"} theme={light || scheme === "dark" ? "dark" : "light"} title={t("app.name")} />;
}
