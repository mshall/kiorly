import AsyncStorage from "@react-native-async-storage/async-storage";
import { cacheKey, clearReadCache, readCache, writeCache } from "@/offline/readCache";

jest.mock("@/offline/vault", () => ({ seal: async (t: string) => `sealed:${Buffer.from(t).toString("base64")}`, open: async (s: string) => (s.startsWith("sealed:") ? Buffer.from(s.slice(7), "base64").toString() : null) }));

beforeEach(async () => { await AsyncStorage.clear(); });

it("stores nothing readable and gives the copy back within a day", async () => {
  const key = cacheKey("clinic", "/patients");
  await writeCache(key, { name: "Synthetic Person" });
  expect(await AsyncStorage.getItem(key)).not.toContain("Synthetic");
  expect((await readCache<{ name: string }>(key))?.data.name).toBe("Synthetic Person");
  expect(await readCache(key, Date.now() + 25 * 3600 * 1000)).toBeNull();
});

it("wipes one product's copies and leaves the rest", async () => {
  await writeCache(cacheKey("clinic", "/a"), 1);
  await writeCache(cacheKey("lab", "/b"), 2);
  await AsyncStorage.setItem("kw-theme", "dark");
  await clearReadCache("clinic");
  expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual([cacheKey("lab", "/b"), "kw-theme"].sort());
});
