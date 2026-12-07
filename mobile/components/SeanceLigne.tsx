import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { Pastille, PastilleSeance, PastilleSignature } from "@/components/Ui";
import { formatCourt, peutDemarrer } from "@/lib/dates";
import type { IoniconName } from "@/lib/icons";
import type { SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardRaised } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

/** Couleur d'un taux de présence : elle n'apparaît que si le chiffre appelle une réaction. */
export const couleurPresence = (taux: number) => (taux >= 90 ? colors.success : taux >= 75 ? colors.warning : colors.danger);

/**
 * Séance de l'enseignant (CU20), en trois zones : l'horaire à gauche, puis la matière avec son statut, la classe et la
 * salle, et enfin ce qui reste à savoir selon l'état de la séance - la présence (barre et taux) et la fiche de cours
 * pour une séance effectuée. Le statut « Prévue » n'est pas répété sur chaque carte : il est la règle, pas une
 * information. Les actions du moment - démarrer (CU23) ou rouvrir le QR et l'appel (CU18, CU6, CU19) - sont proposées
 * sous la carte.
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
  const annulee = s.statut === "annulee";
  const ouvrable = !assureeParAutre && !annulee;
  const aDemarrer = !assureeParAutre && s.statut === "prevue" && peutDemarrer(s);
  const enCours = !assureeParAutre && s.statut === "en_cours";
  const effectuee = s.statut === "effectuee" && !assureeParAutre;
  const taux = s.nbInscrits > 0 ? Math.round((s.nbPresents / s.nbInscrits) * 100) : null;

  return (
    <View style={[styles.carte, s.statut === "en_cours" && styles.enCours, annulee && { opacity: 0.6 }]}>
      <Pressable
        disabled={!ouvrable}
        onPress={() => onOuvrir(s)}
        accessibilityRole="button"
        accessibilityLabel={`${s.ue.nom}, ${s.heureDebut}, ${s.classe.nom}`}
        style={({ pressed }) => [styles.ligne, pressed && ouvrable && styles.appui]}
      >
        <View style={styles.heures}>
          <Text style={styles.debut}>{s.heureDebut}</Text>
          <View style={[styles.trait, s.statut === "en_cours" && { backgroundColor: colors.primary }]} />
          <Text style={styles.fin}>{s.heureFin}</Text>
        </View>

        <View style={styles.corps}>
          <View style={styles.titreLigne}>
            <Text style={[styles.ue, annulee && { textDecorationLine: "line-through" }]} numberOfLines={2}>
              {s.ue.nom}
            </Text>
            {(s.statut !== "prevue" || s.nonAssuree) && <PastilleSeance statut={s.statut} nonAssuree={s.nonAssuree} />}
          </View>

          <View style={styles.metas}>
            <Meta icone="people-outline" texte={s.classe.nom} />
            <Meta icone="location-outline" texte={`${s.salle.nom}${s.salle.exceptionnelle ? " (exceptionnelle)" : ""}`} />
          </View>

          {s.remplacant && <Text style={styles.alerte}>{assureeParAutre ? `Assurée par ${s.remplacant.nom}` : `Vous remplacez ${s.titulaire.nom}`}</Text>}
          {s.reporteeVers && (
            <Text style={styles.alerte}>
              Reportée au {formatCourt(s.reporteeVers.date)} à {s.reporteeVers.heureDebut}
            </Text>
          )}

          {effectuee && taux !== null && (
            <View style={styles.presence}>
              <View style={styles.presenceTete}>
                <Text style={styles.presenceTexte}>
                  {s.nbPresents}/{s.nbInscrits} présents
                </Text>
                <Text style={[styles.presenceTaux, { color: couleurPresence(taux) }]}>{taux} %</Text>
              </View>
              <View style={styles.piste}>
                <View style={[styles.remplissage, { width: `${taux}%`, backgroundColor: couleurPresence(taux) }]} />
              </View>
            </View>
          )}

          {(s.fiche || effectuee) && (
            <View style={styles.pastilles}>
              {s.fiche ? <PastilleSignature statut={s.fiche.statut} /> : <Pastille texte="Fiche à rédiger" ton="warning" icone="create-outline" />}
            </View>
          )}
        </View>
      </Pressable>
      {aDemarrer && onDemarrer && <Button label="Démarrer la séance" icon="play" loading={demarrageEnCours} onPress={() => onDemarrer(s)} style={styles.action} />}
      {enCours && <Button label="Afficher le QR et l'appel" icon="qr-code-outline" onPress={() => onOuvrir(s)} style={styles.action} />}
    </View>
  );
}

function Meta({ icone, texte }: { icone: IoniconName; texte: string }) {
  return (
    <View style={styles.meta}>
      <Ionicons name={icone} size={14} color={colors.inkMuted} />
      <Text style={styles.metaTexte} numberOfLines={1}>
        {texte}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { ...cardRaised, backgroundColor: colors.surface, borderRadius: 20, padding: 14 },
  enCours: { borderColor: colors.primary, borderWidth: 2 },
  ligne: { flexDirection: "row", alignItems: "stretch", gap: 12 },
  appui: { opacity: 0.7 },
  heures: { width: 46, alignItems: "center", paddingTop: 1 },
  debut: { fontFamily: fontFamily.bodyBold, fontSize: 15.5, color: colors.ink, fontVariant: ["tabular-nums"] },
  trait: { width: 3, flex: 1, minHeight: 10, borderRadius: 2, backgroundColor: colors.border, marginVertical: 4 },
  fin: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, fontVariant: ["tabular-nums"] },
  corps: { flex: 1, minWidth: 0, gap: 6 },
  titreLigne: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  ue: { flex: 1, fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink, letterSpacing: -0.2, lineHeight: 21 },
  metas: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4 },
  meta: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 },
  metaTexte: { flexShrink: 1, fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary },
  alerte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5, color: colors.warningInk },
  presence: { gap: 5, marginTop: 2 },
  presenceTete: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  presenceTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkSecondary },
  presenceTaux: { fontFamily: fontFamily.bodyBold, fontSize: 12.5 },
  piste: { height: 5, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  remplissage: { height: 5, borderRadius: 3 },
  pastilles: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  action: { marginTop: 12, height: 46 },
});
