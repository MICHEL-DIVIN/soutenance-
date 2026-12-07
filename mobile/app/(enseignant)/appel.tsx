import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { CarteAppel } from "@/components/CarteAppel";
import { EmptyState } from "@/components/EmptyState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SeanceLigne } from "@/components/SeanceLigne";
import { TuilesChiffres } from "@/components/TuilesChiffres";
import { Bandeau, Chargement, Ecran } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { dateISO } from "@/lib/dates";
import { useDemarrerSeance } from "@/lib/seances";
import { useSession } from "@/lib/session";
import type { SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

/**
 * Onglet central : l'appel du jour. Équivalent, côté enseignant, du scanner de l'étudiant -
 * CU23 (démarrer), CU18 (QR dynamique), CU6 (saisie manuelle) et CU19 (clôturer) partent tous d'ici.
 */
export default function AppelScreen() {
  const { profil } = useSession();
  const aujourdhui = dateISO();
  const { demarrer, enCours: demarrage, erreur: erreurDemarrage } = useDemarrerSeance();
  const { donnees, erreur, nature, recharger } = useApi<SeanceVue[]>(`seances?du=${aujourdhui}&au=${aujourdhui}`, 15_000);

  if (!profil) return null;

  const miennes = (donnees ?? []).filter((s) => s.enseignant.id === profil.id && s.statut !== "annulee").sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  const aLancer = miennes.filter((s) => s.statut === "en_cours" || (s.statut === "prevue" && !s.nonAssuree)).sort((a, b) => Number(b.statut === "en_cours") - Number(a.statut === "en_cours"));
  const terminees = miennes.filter((s) => s.statut === "effectuee");
  const [prochaine, ...ensuite] = aLancer;
  const ouvrir = (s: SeanceVue) => router.push(`/seance/${s.id}`);

  return (
    <Ecran onRefresh={recharger}>
      <ScreenHeader title="Lancer l'appel" subtitle="Le démarrage vaut preuve de votre présence" />
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!donnees} onReessayer={recharger} />
      {erreurDemarrage && <Bandeau texte={erreurDemarrage} />}
      {!donnees && !erreur && <Chargement />}

      {miennes.length > 0 && (
        <TuilesChiffres
          tuiles={[
            { valeur: String(aLancer.filter((s) => s.statut === "prevue").length), libelle: "à lancer" },
            { valeur: String(aLancer.filter((s) => s.statut === "en_cours").length), libelle: "en cours", couleur: aLancer.some((s) => s.statut === "en_cours") ? colors.success : undefined },
            { valeur: String(terminees.length), libelle: "terminées" },
          ]}
        />
      )}

      {donnees && aLancer.length === 0 && (
        <EmptyState icon="qr-code-outline" title="Aucune séance à lancer" text="Vos séances du jour apparaissent ici, dès 30 minutes avant leur début." />
      )}

      {prochaine && (
        <>
          <CarteAppel seance={prochaine} onOuvrir={ouvrir} onDemarrer={demarrer} demarrageEnCours={demarrage === prochaine.id} />
          {prochaine.statut === "prevue" && (
          <View style={styles.aide}>
            <Ionicons name="information-circle-outline" size={16} color={colors.inkMuted} />
            <Text style={styles.aideTexte}>Démarrer ouvre le pointage : le QR se renouvelle toutes les 30 secondes et s&apos;affiche sur votre téléphone ou sur la tablette de la salle.</Text>
          </View>
          )}
        </>
      )}

      {ensuite.length > 0 && (
        <View style={{ marginTop: 24 }}>
          <Text style={styles.section}>Ensuite aujourd&apos;hui</Text>
          <View style={{ gap: 12, marginTop: 10 }}>
            {ensuite.map((s) => (
              <SeanceLigne key={s.id} seance={s} moi={profil.id} onOuvrir={ouvrir} onDemarrer={demarrer} demarrageEnCours={demarrage === s.id} />
            ))}
          </View>
        </View>
      )}

      {terminees.length > 0 && (
        <View style={{ marginTop: 26 }}>
          <Text style={styles.section}>Terminées aujourd&apos;hui</Text>
          <Text style={styles.aideSection}>Touchez une séance pour requalifier une absence pendant 24 h.</Text>
          <View style={{ gap: 12 }}>
            {terminees.map((s) => (
              <SeanceLigne key={s.id} seance={s} moi={profil.id} onOuvrir={ouvrir} onDemarrer={demarrer} demarrageEnCours={demarrage === s.id} />
            ))}
          </View>
        </View>
      )}
    </Ecran>
  );
}

const styles = StyleSheet.create({
  section: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3 },
  aideSection: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted, marginTop: 2, marginBottom: 12 },
  aide: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 14, paddingHorizontal: 4 },
  aideTexte: { flex: 1, fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, lineHeight: 18 },
});
