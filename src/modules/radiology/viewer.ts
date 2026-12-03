/**
 * Image viewer launch (Radiology API `POST /v1/exams/:id/viewer-launch`). The server issues a 5-minute image token, writes VIEWER_LAUNCHED,
 * and the first request the viewer makes with that token writes IMAGE_VIEWED (hashes only). The app never stores the link and opens only https.
 */
import { ApiError } from "@/api/errors";

export interface ViewerLaunch { url: string; dicomwebRoot?: string; expiresInSeconds: number; notForDiagnosticUse?: boolean }
export type ViewerFailure = "offline" | "featureOff" | "notConfigured" | "noStudy" | "forbidden" | "insecure" | "generic";

/** A link is opened only when it is https (or plain http on a local development host, for the private test stack). */
export function safeViewerUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try { const u = new URL(url); if (u.protocol === "https:") return u.toString(); if (u.protocol === "http:" && /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test)$/.test(u.hostname)) return u.toString(); return null; } catch { return null; }
}
export function classifyViewerError(e: unknown): ViewerFailure {
  if (!(e instanceof ApiError)) return "generic";
  if (e.isNetwork) return "offline";
  const c = (e.details as { errorCode?: string } | undefined)?.errorCode ?? e.code;
  if (c === "FEATURE_DISABLED") return "featureOff";
  if (c === "VIEWER_NOT_CONFIGURED") return "notConfigured";
  if (c === "NO_STUDY") return "noStudy";
  if (c === "FORBIDDEN" || e.status === 403) return "forbidden";
  return "generic";
}
export const viewerPath = (examId: string) => `/exams/${encodeURIComponent(examId)}/viewer-launch`;
