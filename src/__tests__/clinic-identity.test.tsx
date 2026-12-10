import type { ReactElement } from "react";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ApiError } from "@/api/errors";
import { markOnline } from "@/offline/network";
import { getQueue, __resetForTests } from "@/offline/queue";
import { passportErrorKey, passportForm, passportFormValid, confirmCreateBody } from "@/modules/clinic/passportScan";
import { inviteBody, inviteValid } from "@/modules/clinic/invites";
import { pushLayout } from "@/lib/layoutSync";
import { storageKey, useHomeLayout } from "@/lib/homeLayout";
import { prefs } from "@/lib/storage";

const mockRequest = jest.fn();
jest.mock("@/api/client", () => {
  const request = (...a: unknown[]) => mockRequest(...a);
  return { request, api: { get: (p: string, path: string) => request(p, "GET", path), post: (p: string, path: string, b?: unknown) => request(p, "POST", path, { body: b }), put: (p: string, path: string, b?: unknown) => request(p, "PUT", path, { body: b }) }, configureClient: jest.fn() };
});
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => ({}), Stack: { Screen: () => null } }));

import PassportScan from "../../app/(tabs)/(more)/clinic/passport-scan";
import Invite from "../../app/(tabs)/(more)/clinic/registration-invite";

const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};
const apiErr = (status: number, errorCode: string) => new ApiError(status, `HTTP_${status}`, "m", { errorCode });
const released = (over: Record<string, unknown> = {}) => ({ approvalRef: "a1", status: "RELEASED", missingForCreate: ["firstNameAr"], draft: { nameEn: "Mona Hassan", firstNameEn: "Mona", lastNameEn: "Hassan", phone: "01000000000", gender: "F", nationalIdLast4: "1234" },
  match: { outcome: "STRONG", refAlreadyLinked: false, refOutOfScope: false, candidates: [{ patientId: "p9", fullNameEn: "Mona Hassan", fullNameAr: null, birthYear: 1990, outcome: "STRONG", reasons: [] }] }, ...over });

let handlers: Record<string, unknown> = {};
let calls: { method: string; path: string; body?: unknown }[] = [];
beforeEach(async () => {
  calls = []; handlers = {}; mockPush.mockReset(); __resetForTests(); markOnline(true);
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (_p: string, method: string, path: string, o?: { body?: unknown }) => {
    calls.push({ method, path, body: o?.body });
    const v = handlers[`${method} ${path}`];
    if (v instanceof Error) throw v;
    if (v === undefined) throw apiErr(404, "NOT_FOUND");
    return v;
  });
  await act(async () => { await i18n.changeLanguage("en"); });
});
afterEach(() => markOnline(true));

const scanCode = async () => {
  await fireEvent.changeText(screen.getByTestId("passport-code"), "kxp.token.value");
  await fireEvent(screen.getByTestId("passport-code"), "submitEditing");
};

describe("Health ID scan", () => {
  it("shows what was shared and links only when staff pick a patient", async () => {
    handlers = { "POST /patients/passport/redeem": released(), "POST /patients/passport/confirm": { patientId: "p9" } };
    await wrap(<PassportScan />);
    await scanCode();
    await screen.findByTestId("passport-released");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    expect(calls[0].body).toEqual({ token: "kxp.token.value", workflow: "registration" });
    await fireEvent.press(screen.getByTestId("passport-link-p9"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/clinic/patient/p9"));
    expect(calls.at(-1)?.body).toEqual({ approvalRef: "a1", action: "link", patientId: "p9" });
  });
  it("keeps create disabled until the missing names are typed", async () => {
    handlers = { "POST /patients/passport/redeem": released(), "POST /patients/passport/confirm": { patientId: "new" } };
    await wrap(<PassportScan />);
    await scanCode();
    await fireEvent.press(await screen.findByTestId("passport-create"));
    expect(screen.getByTestId("passport-create-confirm").props.accessibilityState?.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("passport-first-ar"), "منى");
    await fireEvent.changeText(screen.getByTestId("passport-last-ar"), "حسن");
    await fireEvent.press(screen.getByTestId("passport-create-confirm"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/clinic/patient/new"));
  });
  it("offers no new patient when the Health ID is already linked", async () => {
    handlers = { "POST /patients/passport/redeem": released({ match: { outcome: "EXACT", refAlreadyLinked: true, refOutOfScope: false, candidates: [] } }) };
    await wrap(<PassportScan />);
    await scanCode();
    await screen.findByTestId("passport-already-linked");
    expect(screen.queryByTestId("passport-create")).toBeNull();
  });
  it("polls while the patient decides", async () => {
    jest.useFakeTimers();
    try {
      handlers = { "POST /patients/passport/redeem": { approvalRef: "a1", status: "PENDING_PATIENT_APPROVAL", pollAfterSeconds: 3 }, "GET /patients/passport/approvals/a1": released() };
      await wrap(<PassportScan />);
      await scanCode();
      await screen.findByTestId("passport-waiting");
      await act(async () => { await jest.advanceTimersByTimeAsync(3100); });
      await screen.findByTestId("passport-released");
    } finally { jest.useRealTimers(); }
  });
  it("does not send or queue anything offline", async () => {
    markOnline(false);
    await wrap(<PassportScan />);
    await scanCode();
    expect(mockRequest).not.toHaveBeenCalled();
    expect(getQueue()).toHaveLength(0);
  });
  it("names a refusal", async () => {
    handlers = { "POST /patients/passport/redeem": apiErr(410, "PASSPORT_TOKEN_EXPIRED") };
    await wrap(<PassportScan />);
    await scanCode();
    expect(await screen.findByText("This code has expired. Ask for a fresh one.")).toBeTruthy();
    expect(passportErrorKey(apiErr(403, "NOPE"))).toBe("notAllowed");
  });
  it("never copies a name from one language into the other", () => {
    const f = passportForm({ firstNameEn: "Mona", lastNameEn: "Hassan" });
    expect(f.firstNameAr).toBe("");
    expect(passportFormValid(f)).toBe(false);
    expect(confirmCreateBody("a", { ...f, phone: " 1 " }).overrides.phone).toBe("1");
  });
});

describe("registration link", () => {
  it("needs an address that fits the channel", () => {
    const base = { clinicId: "c", channel: "WHATSAPP" as const, phone: "", email: "", locale: "ar" as const };
    expect(inviteValid(base)).toBe(false);
    expect(inviteValid({ ...base, phone: "01000000000" })).toBe(true);
    expect(inviteValid({ ...base, channel: "EMAIL", email: "x" })).toBe(false);
    expect(inviteBody({ ...base, phone: "01000000000" })).toEqual({ clinicId: "c", channel: "WHATSAPP", locale: "ar", expiresInHours: 48, phone: "01000000000" });
  });
  it("sends for the only branch and says when the feature is off", async () => {
    handlers = { "GET /clinics": [{ id: "c1", nameEn: "Maadi" }], "POST /patients/registration/invites": apiErr(403, "FEATURE_DISABLED") };
    await wrap(<Invite />);
    await fireEvent.changeText(screen.getByTestId("invite-phone"), "01000000000");
    await waitFor(() => expect(screen.getByTestId("invite-send").props.accessibilityState?.disabled).toBeFalsy());
    await fireEvent.press(screen.getByTestId("invite-send"));
    await screen.findByTestId("invite-featureOff");
  });
});

describe("layout sync", () => {
  const layout = { schemaVersion: 1 as const, templateId: "home-default", templateVersion: 1, dashboardId: "home", instances: [] };
  it("retries once on the server's revision after a conflict", async () => {
    const seen: unknown[] = [];
    mockRequest.mockImplementation(async (_p: string, _m: string, _path: string, o?: { body?: { revision: string | null } }) => {
      seen.push(o?.body?.revision);
      return seen.length === 1 ? { ok: false, revision: "4" } : { ok: true, revision: "5" };
    });
    expect(await pushLayout(layout, "2")).toBe("5");
    expect(seen).toEqual(["2", "4"]);
  });
  const SECTIONS = [{ id: "a" }, { id: "b" }];
  it("takes the server's arrangement, and keeps a change that has not arrived yet", async () => {
    const server = (first: string, second: string) => ({ ...layout, instances: [first, second].map((id) => ({ instanceId: id, typeId: id, schemaVersion: 1, size: "m", hidden: false })) });
    handlers = { "GET /me/preferences/dashboards/home": { layout: server("b", "a"), revision: "1" } };
    const one = await renderHook(() => useHomeLayout("x@y.test", SECTIONS, [], true));
    await waitFor(() => expect(one.result.current.visible).toEqual(["b", "a"]));
    handlers = { "PUT /me/preferences/dashboards/home": apiErr(503, "DOWN") };
    await act(async () => { one.result.current.up("a"); });
    await waitFor(async () => expect(await prefs.get(`${storageKey("x@y.test")}:dirty`)).toBe("1"));
    await one.unmount();
    handlers = { "GET /me/preferences/dashboards/home": { layout: server("b", "a"), revision: "1" }, "PUT /me/preferences/dashboards/home": { ok: true, revision: "2" } };
    const two = await renderHook(() => useHomeLayout("x@y.test", SECTIONS, [], true));
    await waitFor(async () => expect(await prefs.get(`${storageKey("x@y.test")}:dirty`)).toBeFalsy());
    expect(two.result.current.visible).toEqual(["a", "b"]);
  });
  it("gives up quietly when the server refuses", async () => {
    handlers = { "PUT /me/preferences/dashboards/home": apiErr(404, "NOT_FOUND") };
    expect(await pushLayout(layout, null)).toBe(false);
  });
});
