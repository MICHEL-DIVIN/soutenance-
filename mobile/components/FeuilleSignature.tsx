import { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { PadSignature } from "@/components/PadSignature";
import { formatCourt } from "@/lib/dates";
import { erreurSignature } from "@/lib/signature";
import type { FicheVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

/**
 * Feuille de signature (CU7) : le professeur relit le contenu de la fiche puis signe du doigt, comme au bas d'une page.
 * Utilisée depuis la liste des fiches et depuis la séance qui vient de se terminer. `onSigner` reçoit le tracé validé.
 */
export function FeuilleSignature({ fiche, enCours, erreur, onFermer, onSigner }: { fiche: FicheVue | null; enCours: boolean; erreur?: string | null; onFermer: () => void; onSigner: (signature: { traits: number[][] }) => void }) {
  const [traits, setTraits] = useState<number[][]>([]);
  const [cle, setCle] = useState(0);
  const probleme = erreurSignature({ traits });
  const effacer = () => {
    setTraits([]);
    setCle((n) => n + 1);
  };

  // Chaque ouverture repart d'un cadre vide.
  useEffect(() => {
    setTraits([]);
    setCle((n) => n + 1);
  }, [fiche?.id]);

  return (
    <Modal visible={fiche !== null} transparent animationType="slide" onRequestClose={onFermer}>
      <View style={styles.fond}>
        <View style={styles.feuille}>
          <View style={styles.poignee} />
          <Text style={styles.titre}>Signer la fiche</Text>
          {fiche && (
            <>
              <Text style={styles.sous}>
                {fiche.seance.ue.nom} · {formatCourt(fiche.seance.date)} · {fiche.seance.classe.nom}
              </Text>
              <Text style={styles.resume} numberOfLines={3}>
                {fiche.contenuTraite}
              </Text>
            </>
          )}
          <Text style={styles.consigne}>En signant, vous validez le contenu déclaré par le délégué. Signez du doigt, comme au bas d&apos;une page.</Text>
          <PadSignature cle={cle} onChange={setTraits} />
          {traits.length > 0 && probleme && <Text style={styles.alerte}>{probleme}</Text>}
          {erreur && <Text style={styles.erreur}>{erreur}</Text>}
          <View style={styles.actions}>
            <Button label="Effacer" variant="soft" icon="refresh" disabled={traits.length === 0} onPress={effacer} style={{ flex: 1 }} />
            <Button label="Signer" icon="checkmark" disabled={probleme !== null} loading={enCours} onPress={() => onSigner({ traits })} style={{ flex: 1.3 }} />
          </View>
          <Button label="Annuler" variant="outline" onPress={onFermer} style={{ marginTop: 10, height: 46 }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  feuille: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 20, paddingBottom: 36 },
  poignee: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 14 },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 19, color: colors.ink },
  sous: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary, marginTop: 3, marginBottom: 14 },
  resume: { fontFamily: fontFamily.body, fontSize: 13.5, color: colors.ink, lineHeight: 19, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 12, marginBottom: 10 },
  consigne: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginBottom: 12, lineHeight: 18 },
  alerte: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.warningInk, marginTop: 8 },
  erreur: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.dangerInk, marginTop: 8 },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
});
