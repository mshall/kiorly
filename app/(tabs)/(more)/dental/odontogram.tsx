import { useState } from "react";
import { Pressable, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Badge, Card, Row, Screen, T } from "@/components/ui";
import { QueryView, Segmented } from "@/components/kit";
import { EmptyState } from "@/components/states";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import { radius, useTheme } from "@/theme";
import { conditionKnown, conditionTone, formatTooth, NUMBERINGS, rowsFor, toothInfo, type Dentition, type Numbering } from "@/modules/dental/logic";
import { useDentalGate } from "@/modules/dental/useGate";

export interface Finding { condition: string; surfaces?: string[]; material?: string }
export interface OdontogramData { dentition: Dentition; version?: number; signed?: boolean; findings: Record<string, Finding[]> }

/** Localised full tooth name, e.g. AR "الضرس الأول (الفك السفلي، الجهة اليسرى)". */
export function toothNameOf(t: TFunction, fdi: number): string {
  const i = toothInfo(fdi); if (!i) return String(fdi);
  const kind = i.primary ? "primary" : "permanent";
  return t(`dental.toothName.${kind}`, { name: t(`dental.pos.${kind}.${i.position}`), arch: t(`dental.toothName.arch.${i.arch}`), side: t(`dental.toothName.side.${i.side}`) });
}
const label = (t: TFunction, c: string) => (conditionKnown(c) ? t(`dental.condition.${c}`) : t("dental.odontogram.otherFinding"));

/** Read-only odontogram: FDI grid with condition badges, FDI / Universal / Palmer toggle, Arabic tooth names. Charting is never done here. */
export default function Odontogram() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { patientId } = useLocalSearchParams<{ patientId?: string }>();
  const gate = useDentalGate();
  const [num, setNum] = useState<Numbering>("FDI");
  const [sel, setSel] = useState<number | null>(null);
  const res = useRead<OdontogramData>("clinic", `/dental/patients/${encodeURIComponent(String(patientId ?? ""))}/odontogram`, { enabled: gate.charting && !!patientId });
  const refresh = usePullRefresh(res);
  const title = t("tiles.dental.odontogram.title");
  if (!gate.charting) return <Screen testID="dental-odontogram"><Stack.Screen options={{ title }} /><EmptyState icon="lock" title={t("dental.unavailable")} /></Screen>;
  if (!patientId) return <Screen testID="dental-odontogram"><Stack.Screen options={{ title }} /><EmptyState icon="users" title={t("dental.odontogram.needPatient")} /></Screen>;
  return (
    <Screen refresh={refresh} testID="dental-odontogram">
      <Stack.Screen options={{ title }} />
      <Segmented<Numbering> testID="numbering" accessibilityLabel={t("dental.odontogram.numbering")} value={num} onChange={(v) => setNum(v)} options={NUMBERINGS.map((n) => ({ value: n, label: t(`dental.odontogram.${n}`) }))} />
      <QueryView q={res} cached={res.fromCache} isEmpty={(d) => !d.dentition}>
        {(d) => {
          const count = Object.values(d.findings ?? {}).reduce((n, f) => n + f.length, 0);
          const info = sel ? d.findings?.[String(sel)] ?? [] : [];
          return (
            <View style={{ gap: 12 }}>
              <Row gap={8} style={{ flexWrap: "wrap" }}>
                {d.version != null ? <Badge tone="muted" label={t("dental.odontogram.version", { n: d.version })} /> : null}
                <Badge tone={d.signed ? "success" : "warning"} label={d.signed ? t("dental.odontogram.signed") : t("dental.odontogram.unsigned")} />
              </Row>
              <T variant="caption" muted>{t("dental.odontogram.readOnly")}</T>
              {rowsFor(d.dentition).map((g) => (
                <Card key={g.id} style={{ gap: 8 }}>
                  <T weight="semibold">{g.id === "permanent" ? t("dental.odontogram.permanentTeeth") : t("dental.odontogram.primaryTeeth")}</T>
                  {([["upper", g.upper], ["lower", g.lower]] as const).map(([arch, teeth]) => (
                    <View key={arch} style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, direction: "ltr" }} accessibilityLabel={arch === "upper" ? t("dental.odontogram.upper") : t("dental.odontogram.lower")}>
                      {teeth.map((fdi) => {
                        const f = d.findings?.[String(fdi)] ?? []; const on = sel === fdi; const tone = f[0] ? conditionTone(f[0].condition) : null;
                        return (
                          <Pressable key={fdi} testID={`tooth-${fdi}`} onPress={() => setSel(on ? null : fdi)} accessibilityRole="button" accessibilityState={{ selected: on }}
                            accessibilityLabel={`${t("dental.odontogram.tooth", { code: formatTooth(fdi, num), name: toothNameOf(t, fdi) })}${f.length ? `. ${f.map((x) => label(t, x.condition)).join(", ")}` : ""}`}
                            style={{ width: 40, minHeight: 56, borderRadius: radius, borderWidth: on ? 2 : 1, borderColor: on ? colors.ink : colors.border, backgroundColor: on ? colors.soft : colors.surface, alignItems: "center", justifyContent: "center", paddingVertical: 4, gap: 2 }}>
                            <T variant="caption" weight="semibold" forceLatin numberOfLines={1} color={colors.text}>{formatTooth(fdi, num)}</T>
                            {f.length ? <T variant="caption" forceLatin color={tone === "danger" ? colors.danger : colors.ink2}>{f.length > 1 ? `${f.length}` : (f[0]?.condition ?? "").slice(0, 2)}</T> : <T variant="caption" muted>·</T>}
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </Card>
              ))}
              {count === 0 ? <T muted>{t("dental.odontogram.empty")}</T> : null}
              <Card style={{ gap: 8 }} testID="tooth-detail">
                {sel ? (
                  <>
                    <T weight="semibold" accessibilityRole="header">{`${formatTooth(sel, num)} · ${toothNameOf(t, sel)}`}</T>
                    {info.length === 0 ? <T muted>{t("dental.odontogram.noFindings")}</T> : info.map((x, i) => (
                      <Row key={i} gap={8} style={{ flexWrap: "wrap" }}>
                        <Badge tone={conditionTone(x.condition)} label={label(t, x.condition)} />
                        {x.surfaces?.length ? <T variant="small" muted>{x.surfaces.map((s) => t(`dental.surface.${s}`, { defaultValue: s })).join(", ")}</T> : null}
                      </Row>
                    ))}
                  </>
                ) : <T muted>{t("dental.odontogram.select")}</T>}
              </Card>
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
