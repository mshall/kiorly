import fs from "fs";
import path from "path";
import type { ReactElement } from "react";
import { act, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ToastProvider } from "@/components/ui";
import { BrandHeader } from "@/components/BrandHeader";
import { buildLogo } from "@/brand/kiorly-logo/model";

const root = path.resolve(__dirname, "../..");
const wrap = (ui: ReactElement) => render(
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}><ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider></SafeAreaProvider>);

describe("brand header: a quiet bar, not a gradient banner", () => {
  it("shows the Kiorly lockup (named for assistive tech) and the controls passed in", async () => {
    await act(async () => { await i18n.changeLanguage("en"); });
    await wrap(<BrandHeader><></></BrandHeader>);
    expect(screen.getByTestId("brand-header")).toBeTruthy();
    expect(screen.getByTestId("brand-lockup").props.accessibilityLabel).toBe("Kiorly");
  });
  it("no screen draws the old indigo-to-ocean gradient banner", () => {
    for (const f of ["app/sign-in.tsx", "app/(tabs)/index.tsx", "app/(tabs)/me.tsx", "app/(tabs)/(more)/upgrade.tsx"]) {
      const src = fs.readFileSync(path.join(root, f), "utf8");
      expect(src).not.toMatch(/#0369A1|#362FA2|colors=\{scheme === "dark" \? \["#1B1A4E"/); // brand-allow: legacy-record (asserts the retired colour stays absent)
    }
  });
});

describe("Kiorly unified identity V1.0: KiorlyLogo per product", () => {
  it("indigo bars everywhere; the product accent only on the accent bars and the ly wordmark", () => {
    const l = buildLogo({ product: "clinic", theme: "light", variant: "full", size: 48 });
    expect(l.colors.primary).toBe("#3730A3");
    expect(l.colors.accent).toBe("#0D9488");
    expect(l.colors.coral).toBe("#E8735E");
    expect(buildLogo({ product: "clinic", theme: "dark", variant: "full", size: 48 }).colors.primary).toBe("#6366F1");
  });
  it("every workspace product resolves and an unknown id falls back to core", () => {
    for (const p of ["clinic", "pharmacy", "laboratory", "lab", "radiology", "dental", "nurse", "surgical", "medical-travel", "business"]) expect(buildLogo({ product: p, theme: "light" }).label).toBeTruthy();
    expect(buildLogo({ product: "nope", theme: "light" }).colors.accent).toBe(buildLogo({ product: "core", theme: "light" }).colors.accent);
  });
});
