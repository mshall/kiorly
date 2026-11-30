import type { ReactElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n, { resources } from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ApiError } from "@/api/errors";
import type { Bootstrap } from "@/api/types";
import { tilesFor } from "@/modules/registry";
import { dentalChartingVisible, dentalTilesFor, dentalVisible, fdiToPalmer, fdiToUniversal, formatTooth, packStatusOf, packUsable, rowsFor } from "@/modules/dental/logic";

const mockRequest = jest.fn();
jest.mock("@/api/client", () => {
  const request = (...a: unknown[]) => mockRequest(...a);
  return { request, api: { get: (p: string, path: string, o?: unknown) => request(p, "GET", path, o), post: jest.fn(), patch: jest.fn(), put: jest.fn(), del: jest.fn() }, configureClient: jest.fn() };
});
const mockBoot: { current: Bootstrap } = { current: undefined as unknown as Bootstrap };
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => ({ sessions: { clinic: { email: "d@x.test", bootstrap: mockBoot.current } }, products: ["clinic"], isEntitled: () => true }) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));

import Chairs from "../../app/(tabs)/(more)/dental/chairs";
import Odontogram from "../../app/(tabs)/(more)/dental/odontogram";
import Sterilization from "../../app/(tabs)/(more)/dental/sterilization";

type Over = { flags?: Record<string, boolean>; entitlements?: string[]; roles?: string[] };
const boot = (o: Over = {}): Bootstrap => ({ apiVersion: 1, product: "clinic", serverTime: "", user: { id: "u", name: "Dr", email: "e", role: (o.roles ?? ["DENTIST"])[0] as string, roles: o.roles ?? ["DENTIST"] }, org: { id: "o", name: "o", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, device: null, modules: [{ key: "clinic.schedule", enabled: true, screens: [] }], flags: o.flags ?? { "dental.staff_app": true, "dental.enabled": true }, entitlements: o.entitlements ?? ["dental.access"] });
const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};
const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const keys = (b: Bootstrap) => tilesFor("clinic", b.modules, b).map((t) => t.key);

describe("dental module visibility", () => {
  it("is hidden when the flag is off or absent (default off)", () => {
    expect(keys(boot({ flags: { "dental.staff_app": false, "dental.enabled": true } }))).toEqual(["clinic.schedule"]);
    const b = boot(); delete b.flags;
    expect(dentalVisible(b)).toBe(false);
    expect(tilesFor("clinic", b.modules, b).some((t) => t.key.startsWith("dental."))).toBe(false);
  });
  it("is hidden without the dental.access entitlement", () => {
    expect(dentalVisible(boot({ entitlements: [] }))).toBe(false);
    const b = boot(); delete b.entitlements; expect(dentalVisible(b)).toBe(false);
  });
  it("is hidden for roles other than dentist or dental assistant", () => {
    expect(dentalVisible(boot({ roles: ["PHYSICIAN"] }))).toBe(false);
    expect(dentalVisible(boot({ roles: ["RECEPTIONIST"] }))).toBe(false);
  });
  it("is visible for a dentist and a dental assistant when flag and entitlement are both on", () => {
    expect(keys(boot())).toEqual(expect.arrayContaining(["dental.chairs", "dental.odontogram", "dental.sterilization"]));
    expect(dentalVisible(boot({ roles: ["DENTAL_ASSISTANT"] }))).toBe(true);
  });
  it("sterilization stays offered when the other dental features are off; chairs and odontogram go", () => {
    const b = boot({ flags: { "dental.staff_app": true } });
    expect(dentalChartingVisible(b)).toBe(false);
    expect(dentalTilesFor(b).map((t) => t.key)).toEqual(["dental.sterilization"]);
  });
  it("does not touch other products' tiles", () => { expect(tilesFor("lab", [], boot()).length).toBe(0); expect(tilesFor("pharmacy", undefined, boot()).length).toBe(0); });
  it("every dental tile has a route file and EN + AR titles", () => {
    const fs = require("node:fs"); const path = require("node:path");
    for (const t of dentalTilesFor(boot())) {
      expect(fs.existsSync(path.join(__dirname, "../../app/(tabs)/(more)", `${t.route}.tsx`))).toBe(true);
      for (const l of ["en", "ar"] as const) { const v = `tiles.${t.key}.title`.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], resources[l].translation); expect(typeof v).toBe("string"); }
    }
  });
});

describe("tooth numbering", () => {
  it("maps FDI 36 to Universal 19 and Palmer LL6", () => {
    expect(formatTooth(36, "FDI")).toBe("36"); expect(formatTooth(36, "UNIVERSAL")).toBe("19"); expect(formatTooth(36, "PALMER")).toBe("LL6");
    expect(fdiToUniversal(18)).toBe("1"); expect(fdiToUniversal(48)).toBe("32"); expect(fdiToUniversal(55)).toBe("A"); expect(fdiToPalmer(55)).toBe("URE"); expect(fdiToPalmer(11)).toBe("UR1");
  });
  it("charts 32 permanent and 20 primary teeth", () => {
    const n = (d: "PERMANENT" | "PRIMARY" | "MIXED") => rowsFor(d).reduce((a, r) => a + r.upper.length + r.lower.length, 0);
    expect(n("PERMANENT")).toBe(32); expect(n("PRIMARY")).toBe(20); expect(n("MIXED")).toBe(52);
  });
});

describe("i18n", () => {
  const flat = (o: unknown, p = ""): Record<string, string> => Object.entries(o as Record<string, unknown>).reduce((a, [k, v]) => (typeof v === "object" && v ? { ...a, ...flat(v, `${p}${k}.`) } : { ...a, [`${p}${k}`]: String(v) }), {} as Record<string, string>);
  const pick = (l: "en" | "ar") => { const t = resources[l].translation as Record<string, unknown>; return { ...flat(t.dental, "dental."), ...flat((t.tiles as Record<string, unknown>).dental, "tiles.dental.") }; };
  it("has an Arabic string for every English key and vice versa, none empty", () => {
    const en = pick("en"); const ar = pick("ar");
    expect(Object.keys(en).length).toBeGreaterThan(80);
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
    for (const [k, v] of Object.entries(ar)) { expect(v.trim()).not.toBe(""); if (!/odontogram\.FDI$/.test(k)) expect(v).toMatch(/[؀-ۿ]/); }
  });
  it("Arabic tooth names follow the engine's naming", async () => {
    await setLang("ar"); expect(i18n.t("dental.pos.permanent.6")).toBe("الضرس الأول"); expect(i18n.t("dental.condition.CARIES")).toBe("تسوس");
  });
});

describe("pack check screen", () => {
  beforeEach(() => { mockRequest.mockReset(); mockBoot.current = boot({ flags: { "dental.staff_app": true } }); mockParams = {}; });
  afterEach(async () => { await setLang("ar"); });
  const check = async (id: string) => { const input = await screen.findByTestId("pack-input"); await fireEvent.changeText(input, id); await fireEvent(input, "submitEditing"); };
  const cases: [string, string, boolean][] = [["RELEASED", "Released", true], ["QUARANTINED", "Quarantined", false], ["FAILED", "Failed", false], ["EXPIRED", "Expired", false], ["ALREADY_USED", "Already used", false]];
  it.each(cases)("renders %s from the API and offers no override", async (status, text, ok) => {
    await setLang("en"); mockRequest.mockResolvedValue({ packId: "P-1", status, reasons: ok ? [] : ["BIOLOGICAL_INDICATOR_PENDING"] });
    await wrap(<Sterilization />); await check("P-1");
    expect(await screen.findByTestId(`pack-status-${status}`)).toBeTruthy();
    expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    expect(mockRequest).toHaveBeenCalledWith("clinic", "GET", "/dental/sterilization/packs/P-1/check", undefined);
    expect(screen.queryAllByRole("button").map((b) => b.props.testID ?? b.props.accessibilityLabel).filter((x) => x !== "scan-open" && x !== "pack-again" && x !== "Scan")).toEqual([]);
    expect(screen.queryByRole("button", { name: /override|use anyway|ignore|proceed|release|accept/i })).toBeNull();
    expect(screen.queryByTestId("pack-override")).toBeNull();
    expect(!!screen.queryByTestId("pack-no-override")).toBe(!ok);
    expect(packUsable({ status })).toBe(ok);
  });
  it("shows an unknown server status as do-not-use, never as released", async () => {
    await setLang("en"); mockRequest.mockResolvedValue({ packId: "P-2", status: "SOMETHING_NEW" });
    await wrap(<Sterilization />); await check("P-2");
    expect(await screen.findByTestId("pack-status-UNKNOWN")).toBeTruthy(); expect(screen.getByText(/do not use/i)).toBeTruthy(); expect(packStatusOf("used")).toBe("ALREADY_USED");
  });
  it("fails closed when offline or not found", async () => {
    await setLang("en"); mockRequest.mockRejectedValue(new ApiError(0, "NETWORK", "offline"));
    await wrap(<Sterilization />); await check("P-3");
    expect(await screen.findByText(/Do not use the pack until it is checked/)).toBeTruthy(); expect(screen.queryByTestId("pack-result")).toBeNull();
  });
  it("renders in Arabic", async () => {
    await setLang("ar"); mockRequest.mockResolvedValue({ packId: "P-4", status: "QUARANTINED" });
    await wrap(<Sterilization />); await check("P-4");
    expect(await screen.findByText("في الحجر")).toBeTruthy();
  });
  it("is unavailable when the module is not visible (deep link)", async () => {
    mockBoot.current = boot({ flags: {} }); await setLang("en"); await wrap(<Sterilization />);
    expect(await screen.findByText("Dental is not switched on for your account.")).toBeTruthy(); expect(screen.queryByTestId("pack-input")).toBeNull();
  });
});

describe("odontogram screen", () => {
  const DATA = { dentition: "PERMANENT", version: 2, signed: true, findings: { "36": [{ condition: "CARIES", surfaces: ["O"] }], "11": [{ condition: "MISSING" }] } };
  beforeEach(() => { mockRequest.mockReset(); mockBoot.current = boot(); mockParams = { patientId: "p1" }; mockRequest.mockResolvedValue(DATA); });
  afterEach(async () => { await setLang("ar"); });
  it("toggles numbering FDI -> Universal -> Palmer on the grid", async () => {
    await setLang("en"); await wrap(<Odontogram />);
    expect(await screen.findByText("36")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("numbering-UNIVERSAL")); expect(await screen.findByText("19")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("numbering-PALMER")); expect(await screen.findByText("LL6")).toBeTruthy();
    expect(screen.queryByText("Charting is done")).toBeNull();
  });
  it("shows the Arabic tooth name and condition for a selected tooth", async () => {
    await setLang("ar"); await wrap(<Odontogram />);
    await fireEvent.press(await screen.findByTestId("tooth-36"));
    expect(await screen.findByText(/الضرس الأول \(الفك السفلي، الجهة اليسرى\)/)).toBeTruthy(); expect(screen.getByText("تسوس")).toBeTruthy();
  });
  it("is read only: no edit controls", async () => {
    await setLang("en"); await wrap(<Odontogram />); await screen.findByTestId("tooth-36");
    expect(screen.queryByRole("button", { name: /save|sign off|edit|amend|add finding|chart this/i })).toBeNull();
  });
  it("is unavailable when dental.enabled is off", async () => {
    mockBoot.current = boot({ flags: { "dental.staff_app": true } }); await setLang("en"); await wrap(<Odontogram />);
    expect(await screen.findByText("Dental is not switched on for your account.")).toBeTruthy(); expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe("chairs screen", () => {
  beforeEach(() => { mockRequest.mockReset(); mockPush.mockReset(); mockBoot.current = boot(); mockRequest.mockResolvedValue({ chairs: [{ id: "c1", name: "Chair 1", nameAr: "الكرسي 1", bookings: [{ appointmentId: "a2", patientId: "p2", patientNameEn: "Omar", patientNameAr: "عمر", startsAt: "2026-12-01T10:00:00Z" }, { appointmentId: "a1", patientId: "p1", patientNameEn: "Dalia", patientNameAr: "داليا", startsAt: "2026-12-01T08:00:00Z", status: "CONFIRMED" }] }, { id: "c2", name: "Chair 2", bookings: [] }] }); });
  afterEach(async () => { await setLang("ar"); });
  it("lists chairs with bookings in time order and opens the patient's odontogram", async () => {
    await setLang("en"); await wrap(<Chairs />);
    await screen.findByTestId("chair-c1");
    const rows = screen.getAllByTestId(/^booking-/); expect(rows.map((r) => r.props.testID)).toEqual(["booking-a1", "booking-a2"]);
    expect(screen.getByText("No bookings")).toBeTruthy();
    await fireEvent.press(rows[0]!); expect(mockPush).toHaveBeenCalledWith({ pathname: "/dental/odontogram", params: { patientId: "p1" } });
  });
  it("shows Arabic chair and patient names", async () => {
    await setLang("ar"); await wrap(<Chairs />); expect(await screen.findByText("الكرسي 1")).toBeTruthy(); expect(screen.getByText("داليا")).toBeTruthy();
  });
});
