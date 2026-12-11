import { render, screen } from "@testing-library/react-native";
import Index from "../../app/index";

const mockConnection = { ready: true, connected: false };
jest.mock("@/workspace/hooks", () => ({ usePlatformConnection: () => mockConnection }));
const mockSessions: { ready: boolean; products: string[] } = { ready: true, products: [] };
jest.mock("@/auth/SessionProvider", () => ({ useSessions: () => mockSessions }));
jest.mock("expo-router", () => { const { Text } = require("react-native"); return { Redirect: ({ href }: { href: string }) => <Text testID="to">{href}</Text> }; });

const target = async () => { await render(<Index />); return screen.getByTestId("to").props.children as string; };

describe("app entry", () => {
  it("opens the app for a platform-only account", async () => { mockConnection.connected = true; expect(await target()).toBe("/(tabs)"); });
  it("asks for sign-in with no account at all", async () => { mockConnection.connected = false; expect(await target()).toBe("/sign-in"); });
  it("opens the app for a product account", async () => { mockSessions.products = ["clinic"]; expect(await target()).toBe("/(tabs)"); });
});
