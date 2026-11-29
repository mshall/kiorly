import type { ReactElement } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ToastProvider } from "@/components/ui";

const mockGet = jest.fn(); const mockPost = jest.fn(); const mockPut = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock("expo-camera", () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: false }, jest.fn()] }));
jest.mock("@/api/client", () => ({
  request: (_p: string, _m: string, path: string, o?: { query?: unknown }) => mockGet(path, o?.query),
  api: { get: (_p: string, path: string, o?: { query?: unknown }) => mockGet(path, o?.query), post: (_p: string, path: string, body: unknown) => mockPost(path, body), put: (_p: string, path: string, body: unknown) => mockPut(path, body), del: jest.fn() },
}));
jest.mock("@/auth/SessionProvider", () => {
  const boot = { user: { role: "PHARMACIST", branchId: "b1" }, modules: [{ key: "pharmacy.rx", enabled: true, screens: ["rx.queue", "rx.detail", "rx.safety", "rx.override"] }] };
  return { useSessions: () => ({ sessions: { pharmacy: { email: "p@x", bootstrap: boot } }, products: ["pharmacy"] }) };
});

import RxQueue from "../../app/(tabs)/(more)/pharmacy/rx/index";
import RxDetail from "../../app/(tabs)/(more)/pharmacy/rx/[id]";
import Barcode from "../../app/(tabs)/(more)/pharmacy/barcode";
import Expiry from "../../app/(tabs)/(more)/pharmacy/expiry";

const wrap = (ui: ReactElement) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><QueryClientProvider client={qc}><ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider></QueryClientProvider></SafeAreaProvider>);
};
beforeEach(async () => { mockGet.mockReset(); mockPost.mockReset(); mockPut.mockReset(); mockParams = {}; await act(async () => { await i18n.changeLanguage("en"); }); });

describe("Pharmacy screens", () => {
  it("Rx queue lists urgent first with allergy flag", async () => {
    mockGet.mockResolvedValue({ total: 2, urgent: 1, items: [
      { id: "a", status: "RECEIVED", priority: "NORMAL", source: "X", ageMinutes: 900, patient: { displayName: "Hassan Demo", allergies: ["sulfa"] }, prescriberName: "Dr A", lines: 2, controlled: false, hasAllergyOnFile: true },
      { id: "b", status: "RECEIVED", priority: "URGENT", source: "X", ageMinutes: 10, patient: { displayName: "Mona", allergies: [] }, prescriberName: "Dr B", lines: 1, controlled: false, hasAllergyOnFile: false }] });
    await wrap(<RxQueue />);
    await waitFor(() => expect(screen.getByTestId("rx-b")).toBeTruthy());
    expect(screen.getAllByText("Urgent").length).toBeGreaterThan(0);
    expect(screen.getByText(/allergy on file/)).toBeTruthy();
  });

  it("Rx detail: runs checks, shows locked BLOCK and lets a pharmacist override a WARN with a reason", async () => {
    mockParams = { id: "rx1" };
    mockGet.mockImplementation(async (path: string) => path.startsWith("/dispensings/") ? { id: "d1", status: "DRAFT", safetyChecks: [] } : { id: "rx1", status: "RECEIVED", priority: "NORMAL", prescriberName: "Dr A", patient: { id: "p", displayName: "Hassan", allergies: ["sulfa"] }, lines: [{ id: "l1", drugId: "dr1", drugName: "Amoxirex", drug: { id: "dr1", brandName: "Amoxirex" }, quantity: 2 }] });
    mockPost.mockImplementation(async (path: string) => path === "/dispensings" ? { id: "d1", status: "DRAFT", safetyChecks: [{ id: "c1", kind: "ALLERGY", outcome: "WARN", detail: "Sulfa", overridable: true }, { id: "c2", kind: "INTERACTION", outcome: "BLOCK", detail: "x", overridable: false }] } : {});
    await wrap(<RxDetail />);
    await waitFor(() => expect(screen.getByTestId("rx-run-checks")).toBeTruthy());
    expect(screen.getByTestId("rx-allergies")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rx-run-checks"));
    await waitFor(() => expect(screen.getByTestId("check-ALLERGY")).toBeTruthy());
    expect(screen.getByText("Contraindicated. Cannot be overridden.")).toBeTruthy();
    expect(screen.queryByTestId("override-INTERACTION")).toBeNull();
    expect(screen.getByTestId("rx-signoff").props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId("override-ALLERGY"));
    await waitFor(() => expect(screen.getByTestId("override-reason")).toBeTruthy());
    expect(screen.getByTestId("override-confirm").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("override-reason"), "Tolerated before, counselled");
    await fireEvent.press(screen.getByTestId("override-confirm"));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith("/dispensings/d1/override/c1", { reason: "Tolerated before, counselled" }));
  });

  it("Rx detail: a quantity the prescriber did not state blocks the checks until the pharmacist confirms it (EN and AR)", async () => {
    mockParams = { id: "rx2" };
    let confirmed = false;
    mockGet.mockImplementation(async () => ({ id: "rx2", status: "RECEIVED", priority: "NORMAL", prescriberName: "Dr A", patient: { id: "p", displayName: "Hassan", allergies: [] }, lines: [{ id: "l1", drugId: "dr1", drug: { id: "dr1", brandName: "Amoxirex" }, quantity: confirmed ? 21 : 1, quantitySource: "UNSPECIFIED", quantityConfirmedAt: confirmed ? "2026-11-30T10:00:00Z" : null, qtyDispensed: 0 }] }));
    mockPut.mockImplementation(async () => { confirmed = true; return {}; });
    await wrap(<RxDetail />);
    await waitFor(() => expect(screen.getByTestId("qty-unstated-l1")).toBeTruthy());
    expect(screen.getByText("Quantity not stated by the prescriber")).toBeTruthy();
    expect(screen.getByTestId("rx-run-checks").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("qty-input-l1"), "0");
    await fireEvent.press(screen.getByTestId("qty-confirm-l1"));
    expect(mockPut).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId("qty-input-l1"), "٢١");
    await fireEvent.press(screen.getByTestId("qty-confirm-l1"));
    await waitFor(() => expect(mockPut).toHaveBeenCalledWith("/prescriptions/rx2/lines/l1/quantity", { quantity: 21 }));
    await waitFor(() => expect(screen.getByTestId("qty-confirmed-l1")).toBeTruthy());
    expect(screen.getByTestId("rx-run-checks").props.accessibilityState.disabled).toBeFalsy();
    await act(async () => { await i18n.changeLanguage("ar"); });
    expect(screen.getByText("الكمية مؤكدة من الصيدلي")).toBeTruthy();
  });

  it("Rx detail: an e-Rx the prescriber cancelled after dispensing shows the needs-review indicator, no actions, EN and AR", async () => {
    mockParams = { id: "rx3" };
    mockGet.mockImplementation(async () => ({ id: "rx3", status: "PARTIALLY_DISPENSED", erxState: "CANCELLED", erxReasonCode: "SAFETY", needsReview: true, reviewReason: "ERX_CANCELLED_AFTER_DISPENSE", priority: "NORMAL", prescriberName: "Dr A", patient: { id: "p", displayName: "Hassan", allergies: [] }, lines: [{ id: "l1", drugId: "dr1", drug: { id: "dr1", brandName: "Amoxirex" }, quantity: 10, qtyDispensed: 3 }] }));
    await wrap(<RxDetail />);
    await waitFor(() => expect(screen.getByTestId("rx-needs-review")).toBeTruthy());
    expect(screen.getByText("The prescriber cancelled this prescription")).toBeTruthy();
    expect(screen.getByText(/Cancelled after medicine was already dispensed/)).toBeTruthy();
    expect(screen.getByText(/Safety concern/)).toBeTruthy();
    expect(screen.queryByTestId("rx-run-checks")).toBeNull();
    expect(screen.queryByTestId("rx-signoff")).toBeNull();
    await act(async () => { await i18n.changeLanguage("ar"); });
    expect(screen.getByText("ألغى الطبيب هذه الوصفة")).toBeTruthy();
    expect(screen.getByText(/أُلغيت بعد صرف الدواء بالفعل/)).toBeTruthy();
  });

  it("Rx detail: a resolved review still says the prescriber withdrew it", async () => {
    mockParams = { id: "rx4" };
    mockGet.mockImplementation(async () => ({ id: "rx4", status: "SUPERSEDED", erxState: "SUPERSEDED", needsReview: false, reviewResolvedAt: "2026-11-30T10:00:00Z", priority: "NORMAL", prescriberName: "Dr A", patient: { id: "p", displayName: "Hassan", allergies: [] }, lines: [] }));
    await wrap(<RxDetail />);
    await waitFor(() => expect(screen.getByTestId("rx-needs-review")).toBeTruthy());
    expect(screen.getByText("The prescriber replaced this prescription with a newer version")).toBeTruthy();
    expect(screen.getByText(/Review done/)).toBeTruthy();
  });

  it("Rx detail: a normal Rx shows no needs-review indicator", async () => {
    mockParams = { id: "rx5" };
    mockGet.mockImplementation(async () => ({ id: "rx5", status: "VALIDATED", priority: "NORMAL", prescriberName: "Dr A", patient: { id: "p", displayName: "Mona", allergies: [] }, lines: [] }));
    await wrap(<RxDetail />);
    await waitFor(() => expect(screen.getByText("Mona")).toBeTruthy());
    expect(screen.queryByTestId("rx-needs-review")).toBeNull();
  });

  it("Barcode lookup shows price, stock and FEFO lots", async () => {
    mockParams = { code: "62200000010077" };
    mockGet.mockResolvedValue({ found: true, code: "62200000010077", drug: { id: "d", brandName: "Amoxirex 500mg", rxOnly: true }, price: "70.00", requiresPrescription: true, stock: { onHand: 14, available: 12, nearestExpiry: "2028-01-13T00:00:00.000Z" },
      lots: [{ id: "2", lotNumber: "L21", expiryDate: "2028-07-11T00:00:00.000Z", status: "AVAILABLE", qtyOnHand: 12, daysToExpiry: 599 }, { id: "1", lotNumber: "L22", expiryDate: "2028-01-13T00:00:00.000Z", status: "AVAILABLE", qtyOnHand: 2, daysToExpiry: 419 }] });
    await wrap(<Barcode />);
    await waitFor(() => expect(screen.getByTestId("barcode-result")).toBeTruthy());
    expect(screen.getByText("Amoxirex 500mg")).toBeTruthy();
    expect(screen.getByText("Use first")).toBeTruthy();
    expect(screen.getByTestId("lot-L22")).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith("/mobile/pharmacy/barcode/62200000010077", undefined);
  });

  it("Expiry dashboard renders buckets and low stock in Arabic", async () => {
    await act(async () => { await i18n.changeLanguage("ar"); });
    mockGet.mockResolvedValue({ expiry: { expired: { lots: 4, units: 56 }, within30: { lots: 46, units: 1 }, within60: { lots: 44, units: 1 }, within90: { lots: 0, units: 0 }, items: [{ lotId: "x", drugId: "d", brandName: "Medixmeto", brandNameAr: "ميتوبرولول", lotNumber: "L1", expiryDate: "2026-10-29T00:00:00.000Z", daysToExpiry: -22, qtyOnHand: 22, status: "EXPIRED" }] }, lowStock: { count: 1, items: [{ drugId: "z", brandName: "Zora", minQty: 7, onHand: 0, suggestedOrder: 27 }] } });
    await wrap(<Expiry />);
    await waitFor(() => expect(screen.getByTestId("exp-x")).toBeTruthy());
    expect(screen.getByText("ميتوبرولول")).toBeTruthy();
    expect(screen.getByTestId("low-z")).toBeTruthy();
  });
});
