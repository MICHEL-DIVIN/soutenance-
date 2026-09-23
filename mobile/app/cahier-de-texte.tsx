import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Chips } from "@/components/Chips";
import { EmptyState } from "@/components/EmptyState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Bandeau, Carte, Chargement, Ecran, Pastille } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { ajouterJours, dateISO, formatCourt, formatJour } from "@/lib/dates";
import type { CahierEntree } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

/** CU30 — Cahier de texte de la classe : seules les fiches signées par l'enseignant sont diffusées. */
export default function CahierDeTexteScreen() {
  // Étape 2 du CU30 : on choisit une UE ou une période. La période est bornée côté serveur, l'UE filtre les entrées reçues.
  const [periode, setPeriode] = useState<"tout" | "30j" | "7j">("tout");
  const [ueCode, setUeCode] = useState("");
  const jours = periode === "30j" ? 30 : periode === "7j" ? 7 : 0;
  const { donnees, erreur, chargement, recharger } = useApi<CahierEntree[]>(jours ? `cahier-de-texte?du=${ajouterJours(dateISO(), -jours)}` : "cahier-de-texte");
  const ues = useMemo(() => [...new Set((donnees ?? []).map((e) => e.seance.ue.code))], [donnees]);
  const entrees = (donnees ?? []).filter((e) => !ueCode || e.seance.ue.code === ueCode);
  return (
    <Ecran onRefresh={recharger} refreshing={chargement && donnees !== null} bas={40}>
      <ScreenHeader back title="Cahier de texte" subtitle="Ce qui a réellement été traité en cours" />
      <View style={{ gap: 8, marginBottom: 16 }}>
        <Chips
          options={[
            { value: "tout", label: "Toute l'année" },
            { value: "30j", label: "30 jours" },
            { value: "7j", label: "7 jours" },
          ]}
          selected={periode}
          onSelect={setPeriode}
        />
        {ues.length > 1 && <Chips options={[{ value: "", label: "Toutes les UE" }, ...ues.map((c) => ({ value: c, label: c }))]} selected={ueCode} onSelect={setUeCode} />}
      </View>
      {erreur && <Bandeau texte={erreur} />}
      {!donnees && !erreur && <Chargement />}
      {donnees && entrees.length === 0 && <EmptyState icon="book-outline" title="Aucune séance documentée" text={periode !== "tout" || ueCode ? "Essayez une période plus large ou une autre UE." : undefined} />}
      <View style={{ gap: 12 }}>
        {entrees.map(({ seance, fiche }) => (
          <Carte key={seance.id}>
            <Text style={styles.date}>
              {formatJour(seance.date)} · {seance.heureDebut}
            </Text>
            <Text style={styles.ue}>{seance.ue.nom}</Text>
            <Text style={styles.meta}>{seance.enseignant.nom}</Text>
            {fiche ? (
              <>
                <View style={styles.chapitres}>
                  {fiche.chapitres.map((c) => (
                    <Pastille key={c.id} texte={c.titre} ton="primary" icone="bookmark-outline" />
                  ))}
                </View>
                <Text style={styles.contenu}>{fiche.contenuTraite}</Text>
                {fiche.remarques ? <Text style={styles.meta}>Remarques : {fiche.remarques}</Text> : null}
                {fiche.dateSignature ? <Text style={styles.signature}>Validée par l&apos;enseignant le {formatCourt(fiche.dateSignature)}</Text> : null}
              </>
            ) : (
              <Text style={styles.vide}>Séance non documentée</Text>
            )}
          </Carte>
        ))}
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  date: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5, color: colors.primary },
  ue: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink, marginTop: 3 },
  meta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 2 },
  chapitres: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  contenu: { fontFamily: fontFamily.body, fontSize: 14, color: colors.ink, lineHeight: 20, marginTop: 10 },
  signature: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.successInk, marginTop: 8 },
  vide: { fontFamily: fontFamily.body, fontStyle: "italic", fontSize: 13.5, color: colors.inkMuted, marginTop: 10 },
});
