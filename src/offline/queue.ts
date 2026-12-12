import { prefs } from "@/lib/storage";
import { ApiError } from "@/api/errors";
import type { Method } from "@/api/client";
import type { Product } from "@/api/products";
import { SEALED, open, seal } from "./vault";

/** Offline-first write queue (see Docs/OFFLINE_SYNC.md). Pure logic + a tiny persisted store; the transport is injected so it is unit-testable. */
export type OpStatus = "pending" | "failed" | "conflict";
export interface Precondition {
  /** GET path that returns the current server copy (e.g. `/encounters/<id>`). */
  path: string;
  /** Field holding the server revision (default `updatedAt`). */
  field?: string;
  /** Value of that field when the user started editing (the base revision). null = no check. */
  base: string | null;
}
export interface QueuedOp {
  id: string;
  product: Product;
  /** Owner (email) so a different staff member never replays someone else's queue. */
  owner: string;
  method: Method;
  path: string;
  body?: unknown;
  idempotencyKey: string;
  label: string;
  createdAt: string;
  attempts: number;
  status: OpStatus;
  error?: string;
  /** Server copy captured when a conflict was detected, shown in the resolution sheet. */
  serverState?: unknown;
  precondition?: Precondition;
  /** S14: this op replays only after the op with this id has gone through (a queued sign-off never signs before its queued record edit). */
  after?: string;
  /** S14: a clinical write (vitals, visit record, sign-off). Discarding one needs an explicit confirmation; a discarded record takes its queued sign-off with it. */
  clinical?: boolean;
}
export type Transport = (op: QueuedOp) => Promise<unknown>;
export type Reader = (product: Product, path: string) => Promise<Record<string, unknown>>;

const KEY = "kw-offline-queue-v1";
const MAX_ATTEMPTS = 6;
type Listener = () => void;

let ops: QueuedOp[] = [];
let loaded = false;
let flushing = false;
let lastSyncAt: string | null = null;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

let loading: Promise<void> | null = null;
let writing: Promise<void> = Promise.resolve();
/** Encrypted writes in call order; each writes the queue as it is when its turn comes, so an older state never lands on a newer one. */
const persist = () => (writing = writing.catch(() => {}).then(async () => prefs.set(KEY, await seal(JSON.stringify(ops)))));

/** Whose ops screens may show: the signed-in staff only (null = not yet known, e.g. before sessions load in a test). */
let activeOwners: string[] | null = null;
export const setActiveOwners = (owners: string[] | null) => { activeOwners = owners; emit(); };
export const visibleQueue = () => (activeOwners ? ops.filter((o) => activeOwners!.includes(o.owner)) : ops);

export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

async function read() {
  const raw = await prefs.get(KEY);
  const text = raw ? await open(raw) : null; // a Keychain error throws: stay unloaded and try again, never overwrite what is stored
  let stored: QueuedOp[] = [];
  try { stored = text ? (JSON.parse(text) as QueuedOp[]) : []; } catch { stored = []; }
  ops = stored; loaded = true;
  if (raw && text && !raw.startsWith(SEALED)) await persist().catch(() => {}); // move a plain-text queue under encryption
  emit();
}
export async function loadQueue(): Promise<QueuedOp[]> {
  if (!loaded) await (loading ??= read().catch(() => {}).finally(() => { loading = null; }));
  return ops;
}
export const subscribe = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const getQueue = () => ops;
export const snapshot = () => {
  const mine = visibleQueue();
  return {
    total: mine.length,
    pending: mine.filter((o) => o.status === "pending").length,
    failed: mine.filter((o) => o.status === "failed").length,
    conflicts: mine.filter((o) => o.status === "conflict").length,
    syncing: flushing,
    lastSyncAt,
  };
};

export async function enqueue(input: Omit<QueuedOp, "id" | "createdAt" | "attempts" | "status" | "idempotencyKey"> & { idempotencyKey?: string }): Promise<QueuedOp> {
  await loadQueue();
  if (!loaded) throw new Error("OFFLINE_STORE_UNAVAILABLE");
  const op: QueuedOp = { ...input, id: uid(), idempotencyKey: input.idempotencyKey ?? uid() + uid(), createdAt: new Date().toISOString(), attempts: 0, status: "pending" };
  ops = [...ops, op];
  try { await persist(); } catch (e) { remove(op.id); throw e; } // not saved on the phone: say so instead of "queued"
  emit();
  return op;
}

const patchOp = (id: string, patch: Partial<QueuedOp>) => { ops = ops.map((o) => (o.id === id ? { ...o, ...patch } : o)); };
const remove = (id: string) => { ops = ops.filter((o) => o.id !== id); };

/** A server copy is newer than the base the user edited from => conflict (never silently overwrite clinical data). */
export const hasConflict = (pre: Precondition | undefined, server: Record<string, unknown> | null): boolean => {
  if (!pre || pre.base == null || !server) return false;
  const cur = server[pre.field ?? "updatedAt"];
  return cur != null && String(cur) !== String(pre.base);
};

/** Replays pending ops oldest-first for `owner`. Stops at a network failure (still offline). Per-op outcome:
 *  2xx -> removed; precondition mismatch / 409 -> `conflict`; other 4xx -> `failed` (needs the user); 5xx -> retry (attempts++). */
export async function flush(opts: { owner: string; send: Transport; read?: Reader }): Promise<{ sent: number; conflicts: number; failed: number; offline: boolean }> {
  await loadQueue();
  if (flushing) return { sent: 0, conflicts: 0, failed: 0, offline: false };
  flushing = true; emit();
  let sent = 0, conflicts = 0, failed = 0, offline = false;
  try {
    for (const op of [...ops]) {
      if (op.owner !== opts.owner || op.status !== "pending") continue;
      if (op.after && ops.some((o) => o.id === op.after)) continue; // its prerequisite is still queued (or in conflict): wait
      try {
        if (op.precondition && opts.read) {
          const server = await opts.read(op.product, op.precondition.path);
          if (hasConflict(op.precondition, server)) { patchOp(op.id, { status: "conflict", serverState: server, error: "SERVER_CHANGED" }); conflicts++; continue; }
        }
        await opts.send(op);
        remove(op.id); sent++;
      } catch (e) {
        const err = e as ApiError;
        if (err instanceof ApiError && err.isNetwork) { offline = true; break; }
        if (err instanceof ApiError && err.isConflict) { patchOp(op.id, { status: "conflict", serverState: err.details ?? null, error: err.code }); conflicts++; }
        else if (err instanceof ApiError && err.retryable) { const attempts = op.attempts + 1; patchOp(op.id, attempts >= MAX_ATTEMPTS ? { status: "failed", attempts, error: err.message } : { attempts, error: err.message }); if (attempts >= MAX_ATTEMPTS) failed++; }
        else { patchOp(op.id, { status: "failed", attempts: op.attempts + 1, error: (err as Error)?.message ?? "ERROR" }); failed++; }
      }
    }
    if (!offline) lastSyncAt = new Date().toISOString();
  } finally { flushing = false; await persist(); emit(); }
  return { sent, conflicts, failed, offline };
}

/** Conflict / failure resolution. keepMine = replay with a fresh base (user decided their edit wins; server copy is shown first), discard = drop it. */
export async function resolve(id: string, action: "keepMine" | "retry" | "discard", o: { confirmClinical?: boolean } = {}): Promise<boolean> {
  await loadQueue();
  if (action === "discard") {
    const op = ops.find((x) => x.id === id);
    if (op?.clinical && !o.confirmClinical) return false;
    // ops chained after a discarded one are dropped with it (a sign-off without its record edit would sign the wrong version)
    const drop = new Set([id]); let grew = true;
    while (grew) { grew = false; for (const x of ops) if (x.after && drop.has(x.after) && !drop.has(x.id)) { drop.add(x.id); grew = true; } }
    ops = ops.filter((x) => !drop.has(x.id));
  }
  else {
    // keepMine: the user decided their edit wins, so the server-side base-revision guard (baseUpdatedAt) must not reject the replay again
    const op = ops.find((x) => x.id === id);
    const body = action === "keepMine" && op && op.body && typeof op.body === "object" && !Array.isArray(op.body) ? Object.fromEntries(Object.entries(op.body as Record<string, unknown>).filter(([k]) => k !== "baseUpdatedAt")) : undefined;
    patchOp(id, { status: "pending", error: undefined, serverState: undefined, attempts: 0, precondition: undefined, ...(body ? { body } : {}) });
  }
  await persist(); emit();
  return true;
}
/** Ops that depend on `id` (shown before a discard). */
export const dependentsOf = (id: string) => ops.filter((x) => x.after === id);
/** Deletes the unsent ops of one person (optionally of one product only: the same e-mail may be signed in to several). */
export async function clearOwner(owner?: string, product?: Product) { await loadQueue(); ops = owner ? ops.filter((o) => o.owner !== owner || (!!product && o.product !== product)) : []; await persist(); emit(); }
export const unsentCount = (owner: string, product: Product) => ops.filter((o) => o.owner === owner && o.product === product).length;
export const __resetForTests = () => { ops = []; loaded = true; loading = null; writing = Promise.resolve(); activeOwners = null; flushing = false; lastSyncAt = null; listeners.clear(); };
export const __unloadForTests = () => { ops = []; loaded = false; loading = null; };
