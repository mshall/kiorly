import { __resetPlatformForTests, lendProductToken, platform, platformState, signOutPlatform } from "@/workspace/platform";

const mockRefresh = jest.fn(async () => true);
jest.mock("@/api/client", () => ({ refreshOnce: (...a: unknown[]) => mockRefresh(...(a as [])) }));
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, statusText: "x", text: async () => JSON.stringify(body) });

beforeEach(() => { __resetPlatformForTests(); mockRefresh.mockClear(); });

describe("platform client", () => {
  it("says it is not connected instead of calling without a token", async () => {
    const f = jest.fn(); global.fetch = f as never;
    await expect(platform("GET", "/professional/me/home")).rejects.toMatchObject({ code: "PLATFORM_NOT_CONNECTED" });
    expect(f).not.toHaveBeenCalled();
  });
  it("sends the lent Passport token and retries once with the refreshed one", async () => {
    let token = "old";
    lendProductToken({ product: "clinic", token: () => token });
    mockRefresh.mockImplementation(async () => { token = "new"; return true; });
    const f = jest.fn().mockResolvedValueOnce(reply(401, { code: "INVALID_TOKEN" })).mockResolvedValueOnce(reply(200, { ok: 1 }));
    global.fetch = f as never;
    await expect(platform("GET", "/x")).resolves.toEqual({ ok: 1 });
    expect(f.mock.calls.map((c) => c[1].headers.Authorization)).toEqual(["Bearer old", "Bearer new"]);
  });
  it("keeps the server's refusal code", async () => {
    lendProductToken({ product: "clinic", token: () => "t" });
    global.fetch = jest.fn().mockResolvedValue(reply(403, { code: "FEATURE_DISABLED", message: "off", key: "kiorex.professional_workspace" })) as never;
    await expect(platform("GET", "/x")).rejects.toMatchObject({ code: "FEATURE_DISABLED", status: 403 });
  });
  it("forgets nothing it does not own on platform sign-out", async () => {
    lendProductToken({ product: "clinic", token: () => "t" });
    await signOutPlatform();
    expect(platformState()).toMatchObject({ grant: null, borrowedFrom: "clinic", available: true });
  });
});
