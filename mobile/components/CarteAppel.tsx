import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { CarteHero } from "@/components/CarteHero";
import { peutDemarrer } from "@/lib/dates";
import type { SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

const minutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
/** Heure à partir de laquelle le démarrage est permis : 30 minutes avant le début. */
const ouverture = (h: string) => {
  const m = Math.max(0, minutes(h) - 30);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * La séance à lancer, en grand : c'est l'écran de l'appel, l'équivalent du scanner côté étudiant.
 * Elle dit d'abord où l'on en est (démarrage ouvert ou pas encore, pointage en cours), puis propose
 * l'action du moment - démarrer (CU23) ou rouvrir le QR et l'appel (CU18, CU6, CU19).
 */
export function CarteAppel({ seance: s, onOuvrir, onDemarrer, demarrageEnCours = false }: { seance: SeanceVue; onOuvrir: (s: SeanceVue) => void; onDemarrer: (s: SeanceVue) => void; demarrageEnCours?: boolean }) {
  const enCours = s.statut === "en_cours";
  const ouvert = peutDemarrer(s);
  const part = s.nbInscrits ? Math.round((s.nbPresents / s.nbInscrits) * 100) : 0;

  return (
    <CarteHero>
      <View style={styles.haut}>
        <View style={styles.icone}>
          <Ionicons name="qr-code-outline" size={28} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.surtitre}>{enCours ? "Séance en cours" : "Prochaine séance"}</Text>
          <Text style={styles.titre} numberOfLines={2}>
            {s.ue.nom}
          </Text>
          <Text style={styles.horaire}>
            {s.heureDebut} – {s.heureFin}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {s.classe.nom} · {s.salle.nom}
          </Text>
        </View>
      </View>

      {s.remplacant && <Text style={styles.alerte}>Vous remplacez {s.titulaire.nom}</Text>}

      <View style={styles.etat}>
        {enCours ? (
          <>
            <View style={styles.etatLigne}>
              <View style={[styles.point, { backgroundColor: colors.success }]} />
              <Text style={styles.etatTexte}>Pointage ouvert</Text>
              <Text style={styles.etatCompte}>
                {s.nbPresents} / {s.nbInscrits} présents
              </Text>
            </View>
            <View style={styles.piste}>
              <View style={[styles.jauge, { width: `${part}%` }]} />
            </View>
          </>
        ) : (
          <View style={styles.etatLigne}>
            <View style={[styles.point, { backgroundColor: ouvert ? colors.success : colors.inkMuted }]} />
            <Text style={styles.etatTexte}>{ouvert ? "Le démarrage est ouvert" : `Démarrage possible dès ${ouverture(s.heureDebut)}`}</Text>
          </View>
        )}
      </View>

      {enCours ? (
        <Button label="Afficher le QR et l'appel" icon="qr-code-outline" onPress={() => onOuvrir(s)} style={styles.action} />
      ) : (
        <Button label="Démarrer la séance" icon="play" disabled={!ouvert} loading={demarrageEnCours} onPress={() => onDemarrer(s)} style={styles.action} />
      )}
    </CarteHero>
  );
}

const styles = StyleSheet.create({
  haut: { flexDirection: "row", alignItems: "center", gap: 14 },
  icone: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  surtitre: { fontFamily: fontFamily.bodySemiBold, fontSize: 10.5, color: colors.inkMuted, textTransform: "uppercase", letterSpacing: 1 },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, lineHeight: 23, marginTop: 3 },
  horaire: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.ink, marginTop: 4, fontVariant: ["tabular-nums"] },
  meta: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary, marginTop: 2 },
  alerte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5, color: colors.warningInk, marginTop: 12 },
  etat: { marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line, gap: 8 },
  etatLigne: { flexDirection: "row", alignItems: "center", gap: 8 },
  point: { width: 8, height: 8, borderRadius: 4 },
  etatTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 13.5, color: colors.ink },
  etatCompte: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: colors.inkSecondary },
  piste: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  jauge: { height: "100%", borderRadius: 3, backgroundColor: colors.success },
  action: { marginTop: 16, height: 48 },
});
