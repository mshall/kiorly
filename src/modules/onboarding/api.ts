import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, parseErrorBody } from "@/api/errors";
import { CLIENT_HEADER } from "@/api/products";
import { PASSPORT_ISSUER } from "@/auth/passport";
import { useSessions } from "@/auth/SessionProvider";
import type { Session } from "@/api/types";
import { needsExchange } from "@/auth/productExchange";
import type { ActivationGate, Invitation, ProviderApplication } from "@/modules/onboarding/logic";

/**
 * Kiorly platform (applicant side, OB-14) and Passport account API (invitations) for the signed-in person.
 * Applicant routes used (planned with close-platform; the operator routes exist since 9b3e9a70):
 *   GET  /me/provider-applications                                    -> { applications: ProviderApplication[] }
 *   GET  /me/provider-applications/:id/activation-gates               -> { gates: ActivationGate[] }
 *   POST /me/provider-applications/:id/documents  (multipart file, taskKey) -> { evidenceRef }   (object store, scanned, 10 MB)
 *   POST /me/provider-applications/:id/tasks/:taskKey/evidence { evidenceRef } -> ProviderApplication   (contract operation attachProviderTaskEvidence)
 * Passport: GET /api/invitations, POST /api/invitations/:id/accept (body may carry credential_evidence_ref), POST /api/invitations/:id/decline.
 * A 404 from the platform means "not offered yet": the screen says so instead of failing.
 */
// EXPO_PUBLIC_KIORLY_API wins; the legacy EXPO_PUBLIC_KIOREX_API is the fallback (a static env read, so Metro can inline each)
export const KIORLY_API: string = (process.env.EXPO_PUBLIC_KIORLY_API ?? process.env.EXPO_PUBLIC_KIOREX_API ?? (__DEV__ ? "http://localhost:4000/api/v1" : "")).replace(/\/+$/, "");

/** The Passport access token of this person: from any Passport session (Clinic, Pharmacy, Lab use it directly; Radiology and Dental keep it aside). */
export function passportTokenOf(sessions: Partial<Record<string, Session | undefined>>): string | null {
  for (const s of Object.values(sessions)) {
    if (s?.auth !== "passport") continue;
    if (s.passportAccessToken) return s.passportAccessToken;
    if (!needsExchange(s.product)) return s.token;
  }
  return null;
}

async function call<T>(base: string, path: string, token: string | null, init: { method?: string; json?: unknown; form?: FormData; idempotencyKey?: string } = {}): Promise<T> {
  if (!base) throw new ApiError(404, "NOT_CONFIGURED", "Not configured");
  if (!token) throw new ApiError(401, "SIGN_IN", "Sign in with Kiorly Passport");
  const headers: Record<string, string> = { Accept: "application/json", Authorization: `Bearer ${token}`, "X-Kiorly-Client": CLIENT_HEADER };
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  if (init.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
  let res: Response;
  try { res = await fetch(`${base}${path}`, { method: init.method ?? (init.json !== undefined || init.form ? "POST" : "GET"), headers, body: init.form ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined) }); }
  catch (e) { throw new ApiError(0, "NETWORK", (e as Error)?.message || "Network request failed"); }
  const text = await res.text(); let body: unknown = null; if (text) { try { body = JSON.parse(text); } catch { body = null; } }
  if (!res.ok) throw parseErrorBody(res.status, body, res.statusText || "Request failed");
  return body as T;
}

export function useOnboardingApi() {
  const { sessions } = useSessions(); const token = passportTokenOf(sessions as never); const qc = useQueryClient();
  const kx = useCallback(<T,>(path: string, init?: Parameters<typeof call>[3]) => call<T>(KIORLY_API, path, token, init), [token]);
  const pp = useCallback(<T,>(path: string, init?: Parameters<typeof call>[3]) => call<T>(PASSPORT_ISSUER, path, token, init), [token]);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ["onboarding"] }), [qc]);
  return { token, kx, pp, refresh };
}

export function useApplications() {
  const { kx, token } = useOnboardingApi();
  return useQuery<ProviderApplication[], ApiError>({ queryKey: ["onboarding", "applications", !!token], queryFn: async () => (await kx<{ applications: ProviderApplication[] }>("/me/provider-applications")).applications ?? [], retry: false });
}
export function useGates(applicationId: string | undefined) {
  const { kx } = useOnboardingApi();
  return useQuery<ActivationGate[], ApiError>({ queryKey: ["onboarding", "gates", applicationId], enabled: !!applicationId, queryFn: async () => (await kx<{ gates: ActivationGate[] }>(`/me/provider-applications/${applicationId}/activation-gates`)).gates ?? [], retry: false });
}
export function useInvitations() {
  const { pp, token } = useOnboardingApi();
  return useQuery<Invitation[], ApiError>({ queryKey: ["onboarding", "invitations", !!token], queryFn: async () => (await pp<{ invitations: Invitation[] }>("/api/invitations")).invitations ?? [], retry: false });
}
