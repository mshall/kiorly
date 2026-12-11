import { ACTION_NEXT, nextDriverStep, parseWhen, twinBody, TWIN_FIELDS } from "@/modules/pro/logic";
import { money } from "@/workspace/format";
import { buildWorkspaces, mayOpen } from "@/workspace/workspaces";
import { workspaceStrings } from "@/i18n/modules/workspace";

const session = { bootstrap: { user: { role: "PHYSICIAN" }, org: { name: "Nile Clinic", nameAr: "عيادة النيل" } } } as never;

describe("workspaces", () => {
  it("lists professional, product, organisation, facility, agency and driver workspaces with their own routes", () => {
    const list = buildWorkspaces({
      products: ["clinic"], sessions: { clinic: session },
      roles: [{ mode: "PATIENT", ref: null, nameEn: null, nameAr: null }, { mode: "PRACTITIONER", ref: "p1", nameEn: "Dr A", nameAr: "د. أ" }, { mode: "FACILITY", ref: "f1", nameEn: "Hospital A", nameAr: null }],
      orgs: { orgRefs: [], organizations: [{ id: "o1", nameEn: "Group", nameAr: "مجموعة", status: "ACTIVE", roles: ["OWNS"] }] },
      agencies: [{ id: "a1", nameEn: "Travel", nameAr: "سفر", status: "APPROVED", myRole: "OWNER" }, { id: "a2", nameEn: "Cars", nameAr: "سيارات", status: "APPROVED", myRole: "DRIVER" }],
    });
    expect(list.map((w) => w.route)).toEqual(["/pro", "/(tabs)/work", "/org/o1", "/facility/f1", "/agency/a1", "/agency/driver/a2"]);
    expect(list.some((w) => w.id.includes("PATIENT"))).toBe(false);
    expect(list.find((w) => w.id === "facility:f1")?.nameAr).toBe("Hospital A");
    expect(list.find((w) => w.id === "organization:o1")?.role).toBe("owner");
  });
  it("opens agency areas only for the roles the platform allows", () => {
    expect(mayOpen("money", "OWNER")).toBe(true);
    expect(mayOpen("money", "COORDINATOR")).toBe(false);
    expect(mayOpen("coordinate", "DRIVER")).toBe(false);
    expect(mayOpen("money", undefined)).toBe(false);
  });
});

describe("professional logic", () => {
  it("advances a transfer one step and stops when it is closed", () => {
    expect(nextDriverStep("ASSIGNED")).toBe("EN_ROUTE");
    expect(nextDriverStep("EN_ROUTE")).toBe("ON_BOARD");
    expect(nextDriverStep("COMPLETED")).toBeNull();
    expect(nextDriverStep("CANCELLED")).toBeNull();
  });
  it("accepts only real times", () => {
    expect(parseWhen("2027-02-03 09:30")).toBe(new Date(2027, 1, 3, 9, 30).toISOString());
    expect(parseWhen("2027-02-30 09:30")).toBeNull();
    expect(parseWhen("tomorrow")).toBeNull();
  });
  it("never lets a completed action skip verification", () => {
    expect(ACTION_NEXT.COMPLETED).toEqual(["VERIFIED", "REOPENED"]);
    expect(ACTION_NEXT.APPROVAL_REQUIRED).not.toContain("IN_PROGRESS");
  });
  it("builds a simulation in minor units and refuses gaps", () => {
    const f = Object.fromEntries(TWIN_FIELDS.map((k) => [k, "10"]));
    const b = twinBody("EGP", { ...f, priceChange: "-5" })!;
    expect(b.baseline.avgRevenueMinor).toBe(1000);
    expect(b.change.priceDeltaBps).toBe(-500);
    expect(b.change.casesDeltaBps).toBe(0);
    expect(twinBody("EGP", { ...f, coordinators: "" })).toBeNull();
    expect(twinBody("egp", f)).toBeNull();
  });
  it("shows an unknown amount as unknown, not zero", () => {
    expect(money(null, "EGP", "en")).toBe("—");
    expect(money(12345, "USD", "en")).toContain("123.45");
    expect(money(100, "EGP", "ar")).toMatch(/1\.00/);
  });
  it("has the same keys in Arabic and English", () => {
    const keys = (o: object, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? keys(v as object, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(workspaceStrings.ar)).toEqual(keys(workspaceStrings.en));
  });
});
