import { useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";
import { Badge, Banner, Button, Card, Chip, Field, Row, Screen, Sheet, T } from "@/components/ui";
import { QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { packUsableNow, packVerdict, post, type CycleRow, type PackRow } from "@/modules/dental/work";
import { OfflineNote, useDental, useWrite } from "@/modules/dental/shared";

/**
 * Sterilization is a safety control: this screen shows what the server decided and cannot override it. A pack can be used only when its cycle was released,
 * it is not recalled, not used and not expired; the button is not even offered otherwise, and the server refuses anyway.
 */
export default function DentalSterilization() {
  const { t } = useTranslation(); const d = useDental(); const w = useWrite();
  const cycles = useRead<{ cycles: CycleRow[] }>("dental", "/sterilizer-cycles"); const packs = useRead<{ packs: PackRow[] }>("dental", "/packs"); const cfg = useRead<{ config: { sterilization?: { programs: Record<string, unknown> } } }>("dental", "/config/effective", { enabled: d.can("dental.admin") || d.can("dental.view") });
  const refresh = usePullRefresh(cycles, async () => { await packs.refetch(); });
  const [rec, setRec] = useState(false); const [f, setF] = useState({ sterilizerId: "", cycleNumber: "", program: "", temperatureC: "", holdMinutes: "" }); const [chem, setChem] = useState("PASS"); const [bio, setBio] = useState("PENDING");
  const [useFor, setUseFor] = useState<PackRow | null>(null); const [pt, setPt] = useState(""); const [visit, setVisit] = useState(""); const now = new Date().toISOString();
  const after = async () => { await Promise.all([cycles.refetch(), packs.refetch()]); };
  return <Screen refresh={refresh} testID="dental-sterilization"><Stack.Screen options={{ title: t("tiles.dental.sterilization.title") }} /><OfflineNote online={w.online} />
    {cfg.data && !cfg.data.config.sterilization ? <Banner tone="danger" body={t("dental.w.ster.noPolicy")} testID="no-policy" /> : null}
    <Banner tone="warning" body={t("dental.w.ster.noOverride")} />
    {d.can("dental.sterilization.manage") ? <Button title={t("dental.w.ster.record")} testID="cycle-record" onPress={() => setRec(true)} /> : null}
    <T weight="semibold">{t("dental.w.ster.cycles")}</T>
    <QueryView q={cycles} cached={cycles.fromCache} isEmpty={(x) => !x.cycles.length} empty={{ icon: "shield", title: t("dental.w.ster.noCycles") }}>{({ cycles: cs }) => <View style={{ gap: 8 }}>{cs.map((c) => <Card key={c.id} style={{ gap: 4 }} testID={`cycle-${c.id}`}>
      <Row style={{ justifyContent: "space-between" }}><T weight="semibold" forceLatin>{c.sterilizerId} #{c.cycleNumber}</T><Badge tone={c.status === "RELEASED" ? "success" : "danger"} label={t(`dental.w.ster.${c.status === "RELEASED" ? "released" : c.status === "RECALLED" ? "recalled" : c.status === "FAILED" ? "failed" : "held"}`)} /></Row>
      {c.reasons.length ? <T variant="small" muted>{t("dental.w.ster.why")}: {c.reasons.map((r) => t(`dental.w.ster.reason.${r}`, { defaultValue: r })).join("; ")}</T> : null}
      <Row style={{ flexWrap: "wrap" }}>{c.biologicalIndicator === "PENDING" && d.can("dental.sterilization.manage") ? <><Button small variant="secondary" title={`${t("dental.w.ster.recordBio")}: ${t("dental.w.ster.pass")}`} testID={`bi-pass-${c.id}`} onPress={async () => { if (await w.run(() => post(`/sterilizer-cycles/${c.id}/bi-result`, { result: "PASS" }), t("dental.w.saved"))) void after(); }} /><Button small variant="secondary" title={`${t("dental.w.ster.recordBio")}: ${t("dental.w.ster.fail")}`} testID={`bi-fail-${c.id}`} onPress={async () => { if (await w.run(() => post(`/sterilizer-cycles/${c.id}/bi-result`, { result: "FAIL" }), t("dental.w.saved"))) void after(); }} /></> : null}
        {c.status === "RELEASED" && d.can("dental.sterilization.manage") ? <Button small title={t("dental.w.ster.makePack")} testID={`pack-${c.id}`} onPress={async () => { if (await w.run(() => post("/packs", { packId: `pack-${Date.now().toString(36)}`, cycleId: c.id, label: `${c.sterilizerId} #${c.cycleNumber}` }), t("dental.w.saved"))) void after(); }} /> : null}</Row></Card>)}</View>}</QueryView>
    <T weight="semibold">{t("dental.w.ster.packs")}</T>
    <QueryView q={packs} cached={packs.fromCache} isEmpty={(x) => !x.packs.length} empty={{ icon: "box", title: t("dental.w.ster.noPacks") }}>{({ packs: ps }) => <View style={{ gap: 8 }}>{ps.map((p) => { const v = packVerdict(p, now); return <Card key={p.id} style={{ gap: 4 }} testID={`packrow-${p.id}`}>
      <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{p.label}</T><Badge tone={v === "READY" ? "success" : "danger"} label={t(`dental.w.ster.${v === "READY" ? "ready" : v === "USED" ? "usedP" : v === "EXPIRED" ? "expired" : v === "RECALLED" ? "recalledP" : "notReleased"}`)} /></Row>
      <T variant="small" muted>{p.expiresAt.slice(0, 10)}</T>
      {packUsableNow(p, now) && (d.can("dental.assist") || d.can("dental.sterilization.manage")) ? <Button small title={t("dental.w.ster.use")} testID={`use-${p.id}`} onPress={() => setUseFor(p)} /> : null}</Card>; })}</View>}</QueryView>
    <Sheet visible={rec} onClose={() => setRec(false)} title={t("dental.w.ster.record")} testID="cycle-sheet" footer={<Button title={t("dental.w.save")} testID="cycle-save" loading={w.busy} onPress={async () => { if (!f.sterilizerId || !f.cycleNumber || !f.program || !f.temperatureC || !f.holdMinutes) return;
      if (await w.run(() => post("/sterilizer-cycles", { cycleId: `cyc-${Date.now().toString(36)}`, sterilizerId: f.sterilizerId, cycleNumber: Number(f.cycleNumber), program: f.program, measured: { temperatureC: Number(f.temperatureC), holdMinutes: Number(f.holdMinutes) }, chemicalIndicator: chem, biologicalIndicator: bio }), t("dental.w.saved"))) { setRec(false); void after(); } }} />}>
      <View style={{ gap: 8 }}>{([["sterilizerId", "sterilizer"], ["cycleNumber", "cycleNo"], ["program", "program"], ["temperatureC", "temp"], ["holdMinutes", "hold"]] as const).map(([k, l]) => <Field key={k} label={t(`dental.w.ster.${l}`)} value={f[k]} onChangeText={(v) => setF((x) => ({ ...x, [k]: v }))} keyboardType={k === "sterilizerId" || k === "program" ? "default" : "number-pad"} testID={`cycle-${k}`} />)}
        <T variant="small">{t("dental.w.ster.chem")}</T><Row style={{ flexWrap: "wrap" }}>{["PASS", "FAIL", "NOT_USED"].map((x) => <Chip key={x} label={t(`dental.w.ster.${x === "PASS" ? "pass" : x === "FAIL" ? "fail" : "notUsed"}`)} selected={chem === x} onPress={() => setChem(x)} />)}</Row>
        <T variant="small">{t("dental.w.ster.bio")}</T><Row style={{ flexWrap: "wrap" }}>{["PENDING", "PASS", "FAIL", "NOT_TESTED"].map((x) => <Chip key={x} label={t(`dental.w.ster.${x === "PENDING" ? "pending" : x === "PASS" ? "pass" : x === "FAIL" ? "fail" : "notTested"}`)} selected={bio === x} onPress={() => setBio(x)} />)}</Row></View></Sheet>
    <Sheet visible={!!useFor} onClose={() => setUseFor(null)} title={t("dental.w.ster.use")} testID="use-sheet" footer={<Button title={t("dental.w.ster.use")} testID="use-confirm" loading={w.busy} onPress={async () => { const p = useFor; if (!p || !pt.trim() || !visit.trim()) return; if (await w.run(() => post(`/packs/${p.id}/use`, { patientRef: pt.trim(), visitRef: visit.trim() }), t("dental.w.ster.used"))) { setUseFor(null); setPt(""); setVisit(""); void after(); } }} />}>
      <View style={{ gap: 8 }}><Field label={t("dental.w.ster.usePatient")} value={pt} onChangeText={setPt} autoCapitalize="none" testID="use-patient" /><Field label={t("dental.w.ster.useVisit")} value={visit} onChangeText={setVisit} autoCapitalize="none" testID="use-visit" /></View></Sheet>
  </Screen>;
}
