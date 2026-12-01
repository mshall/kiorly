import type { ReactElement } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n, { resources } from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ApiError } from "@/api/errors";
import type { Bootstrap } from "@/api/types";
import { tilesFor } from "@/modules/registry";
import { sortWorkOrders, workOrderStateKnown } from "@/modules/dental/product";

const mockRequest = jest.fn();
jest.mock("@/api/client", () => {
  const request = (...a: unknown[]) => mockRequest(...a);
  return { request, api: { get: (p: string, path: string, o?: unknown) => request(p, "GET", path, o), post: jest.fn(), patch: jest.fn(), put: jest.fn(), del: jest.fn() }, configureClient: jest.fn() };
});
const mockBoot: { current: Bootstrap } = { current: undefined as unknown as Bootstrap };
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => ({ sessions: { dental: { email: "assistant", bootstrap: mockBoot.current } }, products: ["dental"], isEntitled: () => true }) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));

import WorkOrders from "../../app/(tabs)/(more)/dental/workorders";

const boot = (on = true): Bootstrap => ({ apiVersion: 1, product: "dental", serverTime: "", user: { id: "u", name: "u", email: "", role: "ASSISTANT", roles: ["ASSISTANT"] }, org: { id: "o", name: "Clinic", plan: "PRO" }, entitlement: { key: "mobile_staff_app", enabled: true, requiredPlan: "PRO", reason: null }, safetyAlertsOnly: false, modules: [{ key: "dental.workorders", enabled: on, screens: [] }], flags: { "dental.enabled": true }, device: null } as Bootstrap);
const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};
const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const ROWS = [
  { id: "wo-b", state: "IN_PRODUCTION", overdue: false, remakes: 0, vendorKind: "EXTERNAL", dueAt: "2027-02-25T09:00:00.000Z", items: 2 },
  { id: "wo-a", state: "SENT", overdue: true, remakes: 1, vendorKind: "IN_HOUSE", dueAt: "2027-02-20T09:00:00.000Z", items: 1 },
  { id: "wo-c", state: "BRAND_NEW", overdue: false, remakes: 0, vendorKind: "EXTERNAL", dueAt: "2027-02-22T09:00:00.000Z", items: 1 },
];
beforeEach(() => { mockBoot.current = boot(); mockRequest.mockReset(); });
afterEach(async () => { await setLang("en"); });

describe("dental product", () => {
  it("shows the work-order tile only when the server enabled it, under the dental product", () => {
    expect(tilesFor("dental", boot().modules, boot()).map((t) => t.key)).toEqual(["dental.workorders"]);
    const all = ["dental.schedule", "dental.patients", "dental.recalls", "dental.sterilization", "dental.workorders"].map((key) => ({ key, enabled: true }));
    expect(tilesFor("dental", all, boot()).map((t) => t.key)).toEqual(["dental.schedule", "dental.patients", "dental.recalls", "dental.sterilization", "dental.workorders"]);
    expect(tilesFor("dental", boot(false).modules, boot(false))).toEqual([]);
    expect(tilesFor("clinic", boot().modules, boot()).some((t) => t.key === "dental.workorders")).toBe(false);
  });
  it("sorts overdue first then by due date, and does not trust unknown states", () => {
    expect(sortWorkOrders(ROWS).map((r) => r.id)).toEqual(["wo-a", "wo-c", "wo-b"]);
    expect(workOrderStateKnown("SENT")).toBe(true); expect(workOrderStateKnown("BRAND_NEW")).toBe(false);
  });
  it("every state label exists in English and Arabic", () => {
    for (const l of ["en", "ar"] as const) for (const s of ["DRAFT", "SENT", "ACCEPTED_BY_VENDOR", "IN_PRODUCTION", "SHIPPED", "RECEIVED", "TRY_IN", "COMPLETED", "REMAKE_REQUESTED", "REJECTED_BY_VENDOR", "CANCELLED", "OTHER"]) expect((resources[l].translation as any).dental.workorders.state[s]).toBeTruthy();
  });
});

describe("dental work orders screen", () => {
  it("lists orders from the dental API, overdue first, in English and Arabic, with no patient details", async () => {
    mockRequest.mockResolvedValue(ROWS);
    await wrap(<WorkOrders />);
    expect(await screen.findByTestId("workorder-wo-a")).toBeTruthy(); expect(screen.getByText("Overdue")).toBeTruthy(); expect(screen.getByText("In production")).toBeTruthy(); expect(screen.getByText("Other")).toBeTruthy();
    expect(JSON.stringify(mockRequest.mock.calls[0])).toContain("/mobile/work-orders"); expect(mockRequest.mock.calls[0][0]).toBe("dental");
    await setLang("ar"); expect(await screen.findByText("متأخر")).toBeTruthy();
    expect(screen.queryByTestId("wo-send-wo-a")).toBeNull(); // no permission in this session: no action is offered
  });
  it("shows an empty state and survives a server refusal", async () => {
    mockRequest.mockResolvedValue([]); const a = await wrap(<WorkOrders />); expect(await screen.findByText("No lab work orders.")).toBeTruthy(); a.unmount();
    mockRequest.mockRejectedValue(new ApiError(403, "FORBIDDEN", "no")); await wrap(<WorkOrders />); await waitFor(() => expect(screen.queryByTestId("workorder-wo-a")).toBeNull());
  });
});
