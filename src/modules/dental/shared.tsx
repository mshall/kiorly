import { useCallback, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useSessions } from "@/auth/SessionProvider";
import { useOnline } from "@/offline/network";
import { Banner, Button, Sheet, T, useToast } from "@/components/ui";
import { ApiError } from "@/api/errors";
import { toothInfo } from "@/modules/dental/logic";

/** Permissions and flags of the signed-in dental user (from the dental bootstrap). The server checks again on every call. */
export function useDental() {
  const { sessions } = useSessions();
  const b = sessions.dental?.bootstrap; const perms = (b as unknown as { permissions?: string[] } | undefined)?.permissions ?? [];
  return { perms, can: (p: string) => perms.includes(p), flags: b?.flags ?? {}, bootstrap: b };
}
export function toothName(t: TFunction, fdi: number): string {
  const i = toothInfo(fdi); if (!i) return String(fdi); const kind = i.primary ? "primary" : "permanent";
  return t(`dental.toothName.${kind}`, { name: t(`dental.pos.${kind}.${i.position}`), arch: t(`dental.toothName.arch.${i.arch}`), side: t(`dental.toothName.side.${i.side}`) });
}
/** Runs a write: refuses while offline (clinical writes are never queued), shows a toast with the server's reason, returns the result or null. */
export function useWrite() {
  const { t } = useTranslation(); const toast = useToast(); const online = useOnline(); const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>, okMsg?: string): Promise<T | null> => {
    if (!online) { toast.show(t("dental.w.offline"), "error"); return null; }
    setBusy(true);
    try { const r = await fn(); if (okMsg) toast.show(okMsg, "success"); return r; }
    catch (e) { const a = e as ApiError; toast.show(a.code === "VERSION_CONFLICT" ? t("dental.w.chart.conflict") : a.message || t("dental.w.retry"), "error"); return null; }
    finally { setBusy(false); }
  }, [online, t, toast]);
  return { run, busy, online };
}
/** Confirmation sheet: a clinical act (sign, complete) is never one tap. */
export function Confirm({ visible, title, body, confirm, onConfirm, onClose, busy, children, testID }: { visible: boolean; title: string; body?: string; confirm: string; onConfirm: () => void; onClose: () => void; busy?: boolean; children?: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  return <Sheet visible={visible} onClose={onClose} title={title} testID={testID} footer={<View style={{ flexDirection: "row", gap: 8 }}><Button title={t("dental.w.cancel")} variant="secondary" onPress={onClose} /><Button title={confirm} onPress={onConfirm} loading={busy} testID={testID ? `${testID}-ok` : undefined} /></View>}>
    {body ? <T>{body}</T> : null}{children}
  </Sheet>;
}
export const OfflineNote = ({ online }: { online: boolean }) => { const { t } = useTranslation(); return online ? null : <Banner tone="warning" body={t("dental.w.offline")} testID="dental-offline" />; };
