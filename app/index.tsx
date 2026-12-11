import { Redirect } from "expo-router";
import { useSessions } from "@/auth/SessionProvider";
import { usePlatformConnection } from "@/workspace/hooks";

export default function Index() {
  const { ready, products } = useSessions();
  const platform = usePlatformConnection();
  if (!ready || !platform.ready) return null;
  return <Redirect href={products.length || platform.connected ? "/(tabs)" : "/sign-in"} />;
}
