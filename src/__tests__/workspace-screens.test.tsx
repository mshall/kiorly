import type { ReactElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ToastProvider } from "@/components/ui";
import { __resetPlatformForTests } from "@/workspace/platform";
import { __resetWorkspaceForTests } from "@/workspace/hooks";
import Driver from "../../app/(tabs)/(more)/agency/driver/[id]";
import Actions from "../../app/(tabs)/(more)/agency/actions/[id]";
import Agency from "../../app/(tabs)/(more)/agency/[id]";
import Facility from "../../app/(tabs)/(more)/facility/[ref]";
import Surgery from "../../app/(tabs)/(more)/surgery";
import Workspaces from "../../app/(tabs)/(more)/workspaces";

const mockPush = jest.fn();
const mockParams: { current: Record<string, string> } = { current: { id: "a1", ref: "f1" } };
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => mockParams.current, Stack: { Screen: () => null } }));
const mockToken = () => "token";
const mockSessions = { ready: true, products: ["clinic"], sessions: {}, passportToken: mockToken };
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => mockSessions }));

const routes: Record<string, [number, unknown]> = {};
const calls: Array<{ method: string; path: string; body?: unknown }> = [];
beforeEach(async () => {
  __resetPlatformForTests(); __resetWorkspaceForTests(); mockPush.mockReset(); calls.length = 0;
  for (const k of Object.keys(routes)) delete routes[k];
  global.fetch = jest.fn(async (url: string, init: { method: string; body?: string }) => {
    const path = url.replace(/^.*\/api\/v1/, "").split("?")[0];
    calls.push({ method: init.method, path, body: init.body ? JSON.parse(init.body) : undefined });
    const [status, body] = routes[`${init.method} ${path}`] ?? [404, { code: "NOT_FOUND" }];
    return { ok: status < 400, status, statusText: "x", text: async () => JSON.stringify(body) };
  }) as never;
  await act(async () => { await i18n.changeLanguage("en"); });
});

const wrap = (ui: ReactElement) => render(
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false, gcTime: 0 } } })}><ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider></QueryClientProvider>
  </SafeAreaProvider>);

describe("driver", () => {
  it("shows only the transfer and moves it to the next step", async () => {
    routes["GET /medical-travel/agencies/a1/my-tasks"] = [200, [{ id: "t1", kind: "AIRPORT", pickup: "CAI T3", dropoff: "Hotel", startsAt: "2027-01-02T09:00:00.000Z", passengers: 2, flightRef: "MS800", status: "ASSIGNED", traveller: "Guest One" }]];
    routes["POST /medical-travel/agencies/a1/my-tasks/t1"] = [201, {}];
    await wrap(<Driver />);
    await fireEvent.press(await screen.findByTestId("step-t1"));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ status: "EN_ROUTE" });
  });
});

describe("action center", () => {
  const action = { id: "x1", ruleId: "CASE_STALLED", category: "operational", severity: "P2", evidence: ["case:c1"], recommendation: "Contact the patient", status: "COMPLETED", measuredOutcome: null };
  it("will not verify without a measured result", async () => {
    routes["GET /revenue-assurance/agency/a1/actions"] = [200, [action]];
    await wrap(<Actions />);
    await fireEvent.press(await screen.findByTestId("move-x1-VERIFIED"));
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
    await fireEvent.changeText(screen.getByTestId("outcome-x1"), "Patient booked");
    routes["POST /revenue-assurance/agency/a1/actions/x1/transition"] = [201, {}];
    await fireEvent.press(screen.getByTestId("move-x1-VERIFIED"));
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ to: "VERIFIED", measuredOutcome: "Patient booked" });
  });
});

describe("travel company", () => {
  it("does not ask for money screens for a coordinator", async () => {
    routes["GET /medical-travel/agencies"] = [200, [{ id: "a1", nameEn: "Travel", nameAr: "سفر", status: "APPROVED", myRole: "COORDINATOR" }]];
    routes["GET /medical-travel/agencies/a1/workspace"] = [200, { today: [], atRisk: [], followUps: [], openInquiries: 3 }];
    routes["GET /medical-travel/agencies/a1/trips"] = [200, []];
    await wrap(<Agency />);
    expect(await screen.findByText("Open requests: 3")).toBeTruthy();
    expect(screen.queryByTestId("agency-actions")).toBeNull();
    expect(calls.some((c) => c.path.startsWith("/revenue-assurance"))).toBe(false);
  });
});

describe("hospital", () => {
  it("keeps the rest of the screen when money is refused", async () => {
    routes["GET /professional/organizations/f1"] = [200, { facility: { nameEn: "Hospital A", nameAr: "مستشفى", status: "VERIFIED", licenceValidTo: null }, branches: [], practitioners: [], upcoming: [], exceptions: [] }];
    routes["GET /professional/organizations/f1/finance"] = [403, { code: "ORGANIZATION_FINANCE_FORBIDDEN" }];
    await wrap(<Facility />);
    expect(await screen.findByTestId("finance-no-grant")).toBeTruthy();
    expect(screen.getByText("Nothing needs attention")).toBeTruthy();
  });
});

describe("honest states", () => {
  it("says a flag-off workspace is not available", async () => {
    routes["GET /professional/me/surgeon"] = [403, { code: "FEATURE_DISABLED", message: "off" }];
    await wrap(<Surgery />);
    expect(await screen.findByTestId("unavailable")).toBeTruthy();
  });
  it("says when the account has no practitioner record, in Arabic too", async () => {
    await act(async () => { await i18n.changeLanguage("ar"); });
    routes["GET /professional/me/surgeon"] = [404, { code: "PRACTITIONER_NOT_LINKED" }];
    await wrap(<Surgery />);
    expect(await screen.findByText("لا يوجد سجل مهني")).toBeTruthy();
  });
});

describe("workspace switching", () => {
  it("lists what the platform reports and opens the chosen one", async () => {
    routes["GET /professional/me/roles"] = [200, { roles: [{ mode: "FACILITY", ref: "f1", nameEn: "Hospital A", nameAr: null }] }];
    routes["GET /medical-travel/agencies"] = [403, { code: "FEATURE_DISABLED" }];
    await wrap(<Workspaces />);
    await fireEvent.press(await screen.findByTestId("ws-facility:f1"));
    expect(mockPush).toHaveBeenCalledWith("/facility/f1");
  });
});
