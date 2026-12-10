// The home arrangement follows a Clinic account between devices (Clinic API `/me/preferences/dashboards`, ADR-112: section ids and flags only).
// The phone copy is what is shown; a server that is unreachable, older or refusing never gets in the way.
import { api } from "@/api/client";
import type { DashboardLayout } from "@/lib/dashboard-engine";

const PATH = "/me/preferences/dashboards/home";
const opts = { query: { context: "kiorly-staff" }, quiet: true };

export interface Remote { layout: unknown; revision: string | null }

export async function pullLayout(): Promise<Remote | null> {
  try {
    const r = await api.get<Remote>("clinic", PATH, opts);
    return r && "revision" in r ? r : null;
  } catch { return null; }
}

/** Saves what this person just chose. On a conflict their latest choice wins: one retry on the server's revision. Returns the new revision, or false if it did not arrive. */
export async function pushLayout(layout: DashboardLayout, revision: string | null): Promise<string | false> {
  const put = (rev: string | null) => api.put<{ ok: boolean; revision: string }>("clinic", PATH, { layout, revision: rev }, opts);
  try {
    let r = await put(revision);
    if (r && !r.ok) r = await put(r.revision || null);
    return r?.ok ? r.revision : false;
  } catch { return false; }
}
