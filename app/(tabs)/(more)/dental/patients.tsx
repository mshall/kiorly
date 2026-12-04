import { useEffect, useState } from "react";
import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Button, Field, Screen } from "@/components/ui";
import { useDental } from "@/modules/dental/shared";
import { canRegister } from "@/modules/dental/frontdesk";
import { ListRow, QueryView } from "@/components/kit";
import { useRead, usePullRefresh } from "@/hooks/useRead";
import type { PatientRow } from "@/modules/dental/work";

/** Patient search on the dental API (name, phone or number). Opens the patient's chart. */
export default function DentalPatients() {
  const { t } = useTranslation(); const router = useRouter(); const d = useDental(); const [q, setQ] = useState(""); const [dq, setDq] = useState("");
  useEffect(() => { const id = setTimeout(() => setDq(q.trim()), 250); return () => clearTimeout(id); }, [q]);
  const res = useRead<{ patients: PatientRow[] }>("dental", "/patients", { query: { q: dq } }); const refresh = usePullRefresh(res);
  return <Screen refresh={refresh} testID="dental-patients"><Stack.Screen options={{ title: t("tiles.dental.patients.title") }} />
    {canRegister(d.perms) ? <Button small variant="secondary" icon="plus" title={t("wcStaff.dental.register")} onPress={() => router.push("/dental/register" as never)} testID="patient-register" /> : null}
    <Field label={t("dental.w.patients.search")} value={q} onChangeText={setQ} autoCapitalize="none" testID="patient-search" accessibilityLabel={t("dental.w.patients.search")} />
    <QueryView q={res} cached={res.fromCache} isEmpty={(d) => !d.patients.length} empty={{ icon: "users", title: t("dental.w.patients.empty"), hint: t("dental.w.patients.emptyHint") }}>{(d) => <>
      {d.patients.map((p) => <ListRow key={p.patientRef} testID={`patient-${p.patientRef}`} title={p.fullName ?? p.patientRef} subtitle={`${p.patientRef} · ${t("dental.w.patients.years", { n: p.age })}`} badge={p.alerts ? t("dental.w.patients.allergy", { n: p.alerts }) : undefined} badgeTone="danger" onPress={() => router.push({ pathname: "/dental/patient", params: { ref: p.patientRef } })} />)}</>}</QueryView>
  </Screen>;
}
