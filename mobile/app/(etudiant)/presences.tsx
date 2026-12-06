import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { Chips } from "@/components/Chips";
import { EmptyState } from "@/components/EmptyState";
import { Bandeau, Carte, Chargement, Ecran, PastilleJustificatif, PastillePresence, Titre } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { formatJour } from "@/lib/dates";
import type { PresenceEtudiantVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

type Filtre = "toutes" | "absences" | "a_justifier";
const justifiable = (p: PresenceEtudiantVue) => p.statut === "absent" && (p.statutValidationJustificatif === null || p.statutValidationJustificatif === "refuse");

/** CU3 - Consulter ses présences ; point d'extension vers CU4 sur une absence non justifiée. */
export default function PresencesScreen() {
  const { donnees: toutes, erreur, chargement, recharger } = useApi<PresenceEtudiantVue[]>("presences/moi");
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  // Matière choisie depuis l'accueil (« Mes matières ») : l'écran ne montre alors que ses séances, statistiques comprises.
  const { ue } = useLocalSearchParams<{ ue?: string }>();
  const matiere = ue ? toutes?.find((p) => p.seance.ue.code === ue)?.seance.ue : undefined;
  const donnees = useMemo(() => (ue && toutes ? toutes.filter((p) => p.seance.ue.code === ue) : toutes), [toutes, ue]);

  const stats = useMemo(() => {
    const liste = donnees ?? [];
    const presents = liste.filter((p) => p.statut === "present").length;
    return {
      taux: liste.length ? Math.round((presents / liste.length) * 100) : 100,
      absences: liste.filter((p) => p.statut === "absent").length,
      justifiees: liste.filter((p) => p.statut === "absent_justifie").length,
      aJustifier: liste.filter(justifiable).length,
    };
  }, [donnees]);

  const liste = (donnees ?? []).filter((p) => (filtre === "absences" ? p.statut !== "present" : filtre === "a_justifier" ? justifiable(p) : true));

  return (
    <Ecran onRefresh={recharger} refreshing={chargement && donnees !== null}>
      <Titre sous="Historique de vos présences, séance par séance">Mes présences</Titre>
      {ue && (
        <Pressable onPress={() => router.setParams({ ue: undefined })} style={styles.filtreUe} accessibilityRole="button" accessibilityLabel="Retirer le filtre de matière">
          <Ionicons name="book-outline" size={16} color={colors.primary} />
          <Text style={styles.filtreUeTexte} numberOfLines={1}>
            {matiere ? `${matiere.code} · ${matiere.nom}` : ue}
          </Text>
          <Ionicons name="close-circle" size={18} color={colors.primary} />
        </Pressable>
      )}
      <View style={styles.stats}>
        {[
          { v: `${stats.taux}%`, l: "présence", c: colors.success },
          { v: String(stats.absences), l: "absences", c: colors.danger },
          { v: String(stats.justifiees), l: "justifiées", c: colors.violet },
        ].map((s) => (
          <Carte key={s.l} style={styles.stat}>
            <Text style={[styles.statValeur, { color: s.c }]}>{s.v}</Text>
            <Text style={styles.statLibelle}>{s.l}</Text>
          </Carte>
        ))}
      </View>
      <View style={{ marginBottom: 14 }}>
        <Chips
          options={[
            { value: "toutes", label: `Toutes (${donnees?.length ?? 0})` },
            { value: "absences", label: "Absences" },
            { value: "a_justifier", label: `À justifier (${stats.aJustifier})` },
          ]}
          selected={filtre}
          onSelect={setFiltre}
        />
      </View>
      {erreur && <Bandeau texte={erreur} />}
      {!donnees && !erreur && <Chargement />}
      {donnees && liste.length === 0 && <EmptyState icon="checkmark-done-outline" title="Rien dans cette catégorie" />}
      <View style={{ gap: 10 }}>
        {liste.map((p) => (
          <Carte key={p.id}>
            <View style={styles.ligne}>
              <View style={{ flex: 1 }}>
                <Text style={styles.ue} numberOfLines={1}>
                  {p.seance.ue.nom}
                </Text>
                <Text style={styles.meta}>
                  {formatJour(p.seance.date)} · {p.seance.heureDebut}–{p.seance.heureFin}
                </Text>
                <Text style={styles.meta}>
                  {p.modeValidation === "manuel" ? `Saisie par l'enseignant à ${p.heureValidation}` : p.statut === "present" ? `Scan à ${p.heureValidation}` : "Non pointé à la clôture"}
                </Text>
              </View>
              <PastillePresence statut={p.statut} />
            </View>
            {(p.statutValidationJustificatif || justifiable(p)) && (
              <View style={styles.bas}>
                {p.statutValidationJustificatif && <PastilleJustificatif statut={p.statutValidationJustificatif} />}
                {p.statutValidationJustificatif === "refuse" && p.motifRefus ? (
                  <Text style={styles.motifRefus} numberOfLines={4}>
                    <Text style={{ fontFamily: fontFamily.bodySemiBold }}>Motif du refus : </Text>
                    {p.motifRefus}
                  </Text>
                ) : null}
                {justifiable(p) && (
                  <Button
                    label={p.statutValidationJustificatif === "refuse" ? "Nouveau justificatif" : "Justifier"}
                    variant="soft"
                    icon="document-attach-outline"
                    style={styles.bouton}
                    onPress={() =>
                      router.push({
                        pathname: "/justifier",
                        params: { presenceId: p.id, libelle: `${p.seance.ue.nom} - ${formatJour(p.seance.date)}, ${p.seance.heureDebut}` },
                      })
                    }
                  />
                )}
              </View>
            )}
          </Carte>
        ))}
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", gap: 10, marginBottom: 16 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 14 },
  statValeur: { fontFamily: fontFamily.bodyBold, fontSize: 22 },
  statLibelle: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkSecondary, marginTop: 2 },
  ligne: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  ue: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 2 },
  bas: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  bouton: { height: 40, paddingHorizontal: 14 },
  filtreUe: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 8, maxWidth: "100%", backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 14 },
  filtreUeTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.primaryDark, flexShrink: 1 },
  motifRefus: { width: "100%", fontFamily: fontFamily.body, fontSize: 12.5, lineHeight: 18, color: colors.dangerInk, backgroundColor: colors.dangerSoft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
});
