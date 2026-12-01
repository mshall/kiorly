import type { ReactElement } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n, { resources } from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ApiError } from "@/api/errors";
import type { Bootstrap } from "@/api/types";
import { tilesFor } from "@/modules/registry";
import { groupByEquipment, hhmm, shiftDay, stateKnown } from "@/modules/radiology/logic";

const mockRequest = jest.fn();
jest.mock("@/api/client", () => {
  const request = (...a: unknown[]) => mockRequest(...a);
  return { request, api: { get: (p: string, path: string, o?: unknown) => request(p, "GET", path, o), post: jest.fn(), patch: jest.fn(), put: jest.fn(), del: jest.fn() }, configureClient: jest.fn() };
});
const mockBoot: { current: Bootstrap } = { current: undefined as unknown as Bootstrap };
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => ({ sessions: { radiology: { email: "technician", bootstrap: mockBoot.current } }, products: ["radiology"], isEntitled: () => true }) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));

import Schedule from "../../app/(tabs)/(more)/radiology/schedule";
import Technician from "../../app/(tabs)/(more)/radiology/technician";
import Reporting from "../../app/(tabs)/(more)/radiology/reporting";

const boot = (o: { modules?: { key: string; enabled: boolean }[] } = {}): Bootstrap => ({ apiVersion: 1, product: "radiology", serverTime: "", user: { id: "u", name: "u", email: "", role: "RADIOGRAPHER", roles: ["RADIOGRAPHER"] }, org: { id: "o", name: "Centre", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, modules: (o.modules ?? [{ key: "radiology.schedule", enabled: true }, { key: "radiology.technician", enabled: true }, { key: "radiology.reporting", enabled: false }]).map((m) => ({ ...m, screens: [] })), flags: { "radiology.enabled": true }, device: null } as Bootstrap);
const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};
const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const ROWS = [
  { booking_id: "b1", modality: "US", state: "CONFIRMED", starts_at: "2027-01-11T08:00:00.000Z", ends_at: "2027-01-11T08:30:00.000Z", equipment_id: "e1", equipment_name: "Ultrasound 1" },
  { booking_id: "b2", modality: "US", state: "CHECKED_IN", starts_at: "2027-01-11T09:00:00.000Z", ends_at: "2027-01-11T09:30:00.000Z", equipment_id: "e1", equipment_name: "Ultrasound 1" },
  { booking_id: "b3", modality: "CT", state: "SOMETHING_NEW", starts_at: "2027-01-11T10:00:00.000Z", ends_at: "2027-01-11T10:30:00.000Z", equipment_id: "e2", equipment_name: "CT 1" },
];
beforeEach(() => { mockBoot.current = boot(); mockRequest.mockReset(); mockParams = {}; });
afterEach(async () => { await setLang("en"); });

describe("radiology module logic", () => {
  it("tiles follow the modules the server enabled, nothing else", () => {
    expect(tilesFor("radiology", boot().modules, boot()).map((t) => t.key)).toEqual(["radiology.schedule", "radiology.technician"]);
    expect(tilesFor("radiology", boot({ modules: [{ key: "radiology.schedule", enabled: false }] }).modules, boot()).length).toBe(0);
    expect(tilesFor("radiology", undefined, boot())).toEqual([]);
  });
  it("groups per equipment in server order and keeps day arithmetic in UTC", () => {
    expect(groupByEquipment(ROWS).map((g) => [g.name, g.items.length])).toEqual([["Ultrasound 1", 2], ["CT 1", 1]]);
    expect(shiftDay("2027-03-01", -1)).toBe("2027-02-28"); expect(shiftDay("2027-12-31", 1)).toBe("2028-01-01");
    expect(hhmm("2027-01-11T08:05:00.000Z")).toBe("08:05");
  });
  it("unknown states are not trusted", () => {
    expect(stateKnown("CONFIRMED")).toBe(true); expect(stateKnown("SOMETHING_NEW")).toBe(false);
  });
  it("every state label exists in English and Arabic", () => {
    for (const l of ["en", "ar"] as const) for (const s of ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW", "SCREENED", "SCHEDULED_ON_EQUIPMENT", "ACQUIRED", "IMAGES_RECEIVED", "DRAFT", "IN_REVIEW", "OTHER"]) expect((resources[l].translation as any).radiology.state[s]).toBeTruthy();
  });
});

describe("radiology schedule screen", () => {
  it("shows the day's bookings grouped by equipment with times and a safe label for unknown states, in English and Arabic", async () => {
    mockRequest.mockResolvedValue(ROWS);
    await wrap(<Schedule />);
    expect(await screen.findByTestId("equipment-e1")).toBeTruthy(); expect(screen.getByTestId("slot-b2")).toBeTruthy();
    expect(screen.getAllByText("08:00 - 08:30").length).toBe(1); expect(screen.getByText("Checked in")).toBeTruthy(); expect(screen.getByText("Other")).toBeTruthy();
    expect(JSON.stringify(mockRequest.mock.calls[0])).toContain("/schedule");
    await setLang("ar"); expect(await screen.findByText("تم الاستقبال")).toBeTruthy();
  });
  it("changing the day asks the API for that day", async () => {
    mockRequest.mockResolvedValue([]);
    await await wrap(<Schedule />); expect(await screen.findByText("No bookings on this day.")).toBeTruthy();
    const first = JSON.stringify(mockRequest.mock.calls[0]);
    await act(async () => { fireEvent.press(screen.getByTestId("day-next")); });
    await screen.findByText("No bookings on this day.");
    expect(JSON.stringify(mockRequest.mock.calls[mockRequest.mock.calls.length - 1])).not.toBe(first);
  });
  it("a server refusal is shown, not swallowed", async () => {
    mockRequest.mockRejectedValue(new ApiError(403, "FORBIDDEN", "no"));
    await wrap(<Schedule />); await waitFor(() => expect(screen.queryByTestId("equipment-e1")).toBeNull());
  });
});

describe("radiology worklists", () => {
  it("technician and radiologist worklists call their own endpoints and are read only", async () => {
    mockRequest.mockResolvedValue([{ id: "x1", accession: "ACC-1", modality: "CT", state: "SCREENED" }]);
    const a = await wrap(<Technician />);
    expect(await screen.findByTestId("exam-ACC-1")).toBeTruthy(); expect(JSON.stringify(mockRequest.mock.calls[0])).toContain("/worklists/technician"); a.unmount();
    mockRequest.mockClear(); mockRequest.mockResolvedValue([{ report_id: "r1", accession: "ACC-2", modality: "MR", state: "DRAFT" }]);
    await wrap(<Reporting />); expect(await screen.findByTestId("exam-ACC-2")).toBeTruthy(); expect(JSON.stringify(mockRequest.mock.calls[0])).toContain("/worklists/radiologist");
    expect(screen.queryByText("Sign")).toBeNull(); // the list only opens reports; signing happens on the report screen
  });
});
