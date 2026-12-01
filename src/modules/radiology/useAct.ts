import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ApiError } from "@/api/errors";
import { useOnline } from "@/offline/network";
import { errorKey } from "@/modules/radiology/logic";

/**
 * One server action with a busy flag and a worded error. Writes are never queued: offline means nothing is sent (a clinical action must reach the server now).
 * The server decides whether the action is allowed; the app only words the refusal.
 */
export function useAct(after?: () => void | Promise<void>) {
  const { t } = useTranslation();
  const online = useOnline();
  const [busy, setBusy] = useState<string | null>(null);
  const [errKey, setError] = useState<string | null>(null); // a translation key, worded at render so a language switch updates it
  const run = useCallback(async (key: string, method: "post" | "put", path: string, body?: unknown): Promise<boolean> => {
    setError(null);
    if (!online) { setError("radiology.offline"); return false; }
    setBusy(key);
    try { await api[method]("radiology", path, body); await after?.(); return true; }
    catch (e) { setError(errorKey(e instanceof ApiError ? e.code : undefined)); return false; }
    finally { setBusy(null); }
  }, [online, after]);
  return { run, busy, error: errKey ? t(errKey) : null, clearError: () => setError(null) };
}
