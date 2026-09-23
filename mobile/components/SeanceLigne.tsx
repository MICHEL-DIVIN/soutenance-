import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Pastille, PastilleSeance, PastilleSignature } from "@/components/Ui";
import { formatCourt, peutDemarrer } from "@/lib/dates";
import type { SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardRaised } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

/**
 * Séance de l'enseignant (CU20) : horaire à gauche, UE / classe / salle, statut ; les actions du moment
 * — démarrer (CU23) ou rouvrir le QR et l'appel (CU18, CU6, CU19) — sont proposées sous la carte.
 * Même recette que les lignes d'historique de l'étudiant (relief BILINKS, filet vertical).
 */
export function SeanceLigne({
  seance: s,
  moi,
  onOuvrir,
  onDemarrer,
  demarrageEnCours = false,
}: {
  seance: SeanceVue;
  /** Identifiant de l'enseignant connecté : une séance assurée par un remplaçant n'est plus la sienne. */
  moi: string;
  onOuvrir: (s: SeanceVue) => void;
  onDemarrer?: (s: SeanceVue) => void;
  demarrageEnCours?: boolean;
}) {
  const assureeParAutre = s.enseignant.id !== moi;
  const ouvrable = !assureeParAutre && s.statut !== "annulee";
  const aDemarrer = !assureeParAutre && s.statut === "prevue" && peutDemarrer(s);
  const enCours = !assureeParAutre && s.statut === "en_cours";

  return (
    <View style={[styles.carte, s.statut === "en_cours" && styles.enCours, s.statut === "annulee" && { opacity: 0.6 }]}>
      <Pressable
        disabled={!ouvrable}
        onPress={() => onOuvrir(s)}
        accessibilityRole="button"
        accessibilityLabel={`${s.ue.nom}, ${s.heureDebut}, ${s.classe.nom}`}
        style={({ pressed }) => [styles.ligne, pressed && ouvrable && styles.appui]}
      >
        <View style={styles.heures}>
          <Text style={styles.debut}>{s.heureDebut}</Text>
          <Text style={styles.fin}>{s.heureFin}</Text>
        </View>
        <View style={styles.filet} />
        <View style={styles.corps}>
          <Text style={[styles.ue, s.statut === "annulee" && { textDecorationLine: "line-through" }]} numberOfLines={1}>
            {s.ue.nom}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {s.classe.nom} · {s.salle.nom}
            {s.salle.exceptionnelle ? " (exceptionnelle)" : ""}
          </Text>
          {s.remplacant && <Text style={styles.alerte}>{assureeParAutre ? `Assurée par ${s.remplacant.nom}` : `Vous remplacez ${s.titulaire.nom}`}</Text>}
          {s.reporteeVers && <Text style={styles.alerte}>Reportée au {formatCourt(s.reporteeVers.date)} à {s.reporteeVers.heureDebut}</Text>}
          <View style={styles.pastilles}>
            <PastilleSeance statut={s.statut} />
            {s.fiche && <PastilleSignature statut={s.fiche.statut} />}
            {s.statut === "effectuee" && !assureeParAutre && <Pastille texte={`${s.nbPresents}/${s.nbInscrits} présents`} ton="neutre" icone="people-outline" />}
          </View>
        </View>
      </Pressable>
      {aDemarrer && onDemarrer && <Button label="Démarrer la séance" icon="play" loading={demarrageEnCours} onPress={() => onDemarrer(s)} style={styles.action} />}
      {enCours && <Button label="Afficher le QR et l'appel" icon="qr-code-outline" onPress={() => onOuvrir(s)} style={styles.action} />}
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { ...cardRaised, backgroundColor: colors.surface, borderRadius: 18, padding: 16 },
  enCours: { borderColor: colors.primary, borderWidth: 2 },
  ligne: { flexDirection: "row", alignItems: "stretch", gap: 14 },
  appui: { opacity: 0.7 },
  heures: { width: 46 },
  debut: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink, fontVariant: ["tabular-nums"] },
  fin: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 3, fontVariant: ["tabular-nums"] },
  filet: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  corps: { flex: 1, minWidth: 0, gap: 3 },
  ue: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink, letterSpacing: -0.2 },
  meta: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  alerte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5, color: colors.warningInk },
  pastilles: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 6 },
  action: { marginTop: 14, height: 46 },
});
