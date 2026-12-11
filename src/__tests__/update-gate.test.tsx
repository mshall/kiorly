import { render, screen } from "@testing-library/react-native";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { UpdateGate } from "@/components/UpdateGate";

let mockMinimum: string | null = null;
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => ({ products: ["clinic"], bootstrapOf: () => ({ minAppVersion: mockMinimum }) }) }));
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "1.0.0" }, executionEnvironment: "standalone" } }));

const show = () => render(<ThemeProvider><UpdateGate /></ThemeProvider>);

it("stays out of the way without a newer minimum", async () => {
  await show();
  expect(screen.queryByTestId("update-required")).toBeNull();
});

it("blocks a build older than the server's minimum", async () => {
  mockMinimum = "2.0.0";
  await i18n.changeLanguage("en");
  await show();
  expect(screen.getByText("Update the app")).toBeTruthy();
});
