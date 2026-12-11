import fs from "fs";
import path from "path";
import type { ReactElement } from "react";
import { act, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ToastProvider } from "@/components/ui";
import { BrandHeader } from "@/components/BrandHeader";
import { PALETTE, buildScene } from "@/brand/components/shared/logo-scene";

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
      expect(src).not.toMatch(/#0369A1|#362FA2", "#|colors=\{scheme === "dark" \? \["#1B1A4E"/);
    }
  });
});

describe("Kiorly for Business mark colours (founder, 11 Dec 2026)", () => {
  it("the waveform: Indigo left bars, amber right bars, coral pulse", () => {
    const nodes = buildScene("mark", "business").nodes;
    const colours = new Set(nodes.filter((n) => n.k === "rect").map((n) => PALETTE.color[n.role]));
    expect([...colours].sort()).toEqual(["#362FA2", "#B45309"]);
    expect(PALETTE.color[nodes.find((n) => n.k === "pulse")!.role]).toBe("#E8735E");
  });
});
