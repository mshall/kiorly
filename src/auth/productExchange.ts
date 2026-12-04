import { request } from "@/api/client";
import { ApiError } from "@/api/errors";
import type { Product } from "@/api/products";

/**
 * Radiology and Dental (Kiorly vertical framework) do not accept a Passport access token. The staff app trades its own Passport ID token, with the
 * nonce it sent, for a product session at `POST /v1/auth/passport` (`client: "mobile"`, shared Passport client `kiorly`). Access is decided by the
 * product's staff links; Passport organisations are hints only (ADR-013). A person linked to several practices gets ORG_CHOICE_REQUIRED with a
 * signed 5-minute ticket and picks one.
 */
export const EXCHANGE_PRODUCTS: readonly Product[] = ["radiology", "dental"] as const;
export const needsExchange = (p: Product) => EXCHANGE_PRODUCTS.includes(p);

export interface ProductSession { token: string; orgId: string; orgName: string; role: string; displayName?: string; expiresIn?: number }
export interface OrgOption { id: string; name: string }

export class OrgChoiceRequired extends Error {
  constructor(public orgs: OrgOption[], public ticket: string) { super("ORG_CHOICE_REQUIRED"); this.name = "OrgChoiceRequired"; }
}

/** Reads ORG_CHOICE_REQUIRED from the product's error body (`orgs`, `ticket` at the top level). Anything else is returned as null. */
export function orgChoiceOf(e: unknown): OrgChoiceRequired | null {
  if (!(e instanceof ApiError) || e.code !== "ORG_CHOICE_REQUIRED") return null;
  const d = (e.details ?? {}) as { orgs?: unknown; ticket?: unknown };
  const orgs = Array.isArray(d.orgs) ? d.orgs.filter((o): o is OrgOption => !!o && typeof (o as OrgOption).id === "string").map((o) => ({ id: o.id, name: typeof o.name === "string" && o.name ? o.name : o.id })) : [];
  return typeof d.ticket === "string" && orgs.length ? new OrgChoiceRequired(orgs, d.ticket) : null;
}

export type ExchangeInput = { idToken: string; nonce: string } | { orgId: string; ticket: string };
/** The request body: an ID token with its nonce, or (after a choice) the chosen organisation with the ticket. Never both. */
export const exchangeBody = (i: ExchangeInput) => ("ticket" in i ? { client: "mobile", orgId: i.orgId, ticket: i.ticket } : { client: "mobile", idToken: i.idToken, nonce: i.nonce });

export async function exchangeForProduct(p: Product, i: ExchangeInput): Promise<ProductSession> {
  if (!needsExchange(p)) throw new Error(`${p} takes the Passport token directly`);
  try {
    const r = await request<ProductSession>(p, "POST", "/auth/passport", { body: exchangeBody(i), auth: null, quiet: true });
    if (!r?.token) throw new ApiError(502, "NO_TOKEN", "The product answered without a session");
    return r;
  } catch (e) {
    const choice = orgChoiceOf(e);
    if (choice) throw choice;
    throw e;
  }
}

/** Full exchange: when the person must choose, `choose` is asked (a sheet on the sign-in screen); null = cancelled. */
export async function signInToProduct(p: Product, idToken: string, nonce: string, choose: (orgs: OrgOption[]) => Promise<string | null>): Promise<ProductSession> {
  try { return await exchangeForProduct(p, { idToken, nonce }); }
  catch (e) {
    if (!(e instanceof OrgChoiceRequired)) throw e;
    const orgId = await choose(e.orgs);
    if (!orgId) throw new ApiError(0, "ORG_CHOICE_CANCELLED", "No practice chosen");
    return exchangeForProduct(p, { orgId, ticket: e.ticket });
  }
}
