import type { Product } from "@/api/products";
import type { Session } from "@/api/types";
import type { IconName } from "@/components/Icon";

export interface RoleRow { mode: string; ref: string | null; nameEn: string | null; nameAr: string | null }
export interface OrgList { orgRefs: string[]; organizations: Array<{ id: string; nameEn: string; nameAr: string; status: string; roles: string[] }> }
export interface AgencyRow { id: string; nameEn: string; nameAr: string; status: string; myRole: string }

export type WorkspaceKind = "product" | "professional" | "organization" | "facility" | "agency" | "driver";
export interface Workspace {
  id: string; kind: WorkspaceKind; ref: string; nameEn: string; nameAr: string;
  /** i18n key suffix under `ws.role.*`, or null when `roleText` carries a product role. */
  role: string | null; roleText?: string; product?: Product; icon: IconName; route: string;
}

const name = (en: string | null | undefined, ar: string | null | undefined, ref: string) => ({ nameEn: en || ar || ref, nameAr: ar || en || ref });

export function buildWorkspaces(i: { products: Product[]; sessions: Partial<Record<Product, Session>>; roles?: RoleRow[]; orgs?: OrgList; agencies?: AgencyRow[] }): Workspace[] {
  const out: Workspace[] = [];
  for (const r of i.roles ?? []) if (r.mode === "PRACTITIONER" && r.ref) out.push({ id: `professional:${r.ref}`, kind: "professional", ref: r.ref, ...name(r.nameEn, r.nameAr, r.ref), role: "practitioner", icon: "stethoscope", route: "/pro" });
  for (const p of i.products) {
    const s = i.sessions[p];
    if (!s) continue;
    const org = s.bootstrap?.org;
    out.push({ id: `product:${p}`, kind: "product", ref: p, ...name(org?.name, org?.nameAr, p), role: null, roleText: s.bootstrap?.user.role, product: p, icon: p === "pharmacy" ? "pill" : p === "lab" ? "flask" : p === "radiology" ? "scan" : "stethoscope", route: "/(tabs)/work" });
  }
  for (const o of i.orgs?.organizations ?? []) out.push({ id: `organization:${o.id}`, kind: "organization", ref: o.id, ...name(o.nameEn, o.nameAr, o.id), role: o.roles.includes("OWNS") ? "owner" : "member", icon: "home", route: `/org/${o.id}` });
  for (const r of i.roles ?? []) if (r.mode === "FACILITY" && r.ref) out.push({ id: `facility:${r.ref}`, kind: "facility", ref: r.ref, ...name(r.nameEn, r.nameAr, r.ref), role: "hospital", icon: "heart", route: `/facility/${r.ref}` });
  for (const a of i.agencies ?? []) {
    const driver = a.myRole === "DRIVER";
    out.push({ id: `agency:${a.id}`, kind: driver ? "driver" : "agency", ref: a.id, ...name(a.nameEn, a.nameAr, a.id), role: driver ? "driver" : a.myRole.toLowerCase(), icon: driver ? "truck" : "navigation", route: driver ? `/agency/driver/${a.id}` : `/agency/${a.id}` });
  }
  return out;
}
export const workspaceName = (w: Pick<Workspace, "nameEn" | "nameAr">, lang: string) => (lang.startsWith("ar") ? w.nameAr : w.nameEn);

/** Agency roles that may open each agency area; mirrors the platform policy, which stays authoritative. */
export const AGENCY_AREAS = {
  money: ["OWNER", "ADMIN", "FINANCE", "OPERATIONS"],
  coordinate: ["OWNER", "ADMIN", "COORDINATOR", "OPERATIONS", "TRAVEL", "DISPATCH"],
  sales: ["OWNER", "ADMIN", "SALES", "COORDINATOR", "SUPPORT"],
} as const;
export const mayOpen = (area: keyof typeof AGENCY_AREAS, role: string | undefined) => !!role && (AGENCY_AREAS[area] as readonly string[]).includes(role);
