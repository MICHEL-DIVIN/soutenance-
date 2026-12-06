import { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Bandeau, Carte, Chargement, Ecran } from "@/components/Ui";
import { api, messageErreur, useApi } from "@/lib/api";
import { formatJour } from "@/lib/dates";
import type { Chapitre, FicheVue, Referentiel, SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

/** CU5 - Rédiger (ou corriger après contestation) la fiche de cours d'une séance effectuée. */
export default function FicheScreen() {
  const { seanceId } = useLocalSearchParams<{ seanceId: string }>();
  const { donnees: seance } = useApi<SeanceVue>(`seances/${seanceId}`);
  const { donnees: fiche } = useApi<FicheVue | null>(`seances/${seanceId}/fiche`);
  const { donnees: referentiel } = useApi<Referentiel>("referentiel");
  const [contenu, setContenu] = useState("");
  const [remarques, setRemarques] = useState("");
  const [selection, setSelection] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    if (!fiche) return;
    setContenu(fiche.contenuTraite);
    setRemarques(fiche.remarques);
    setSelection(fiche.chapitres.map((c) => c.id));
  }, [fiche]);

  const chapitres = useMemo(() => (referentiel?.chapitres ?? []).filter((c) => c.ueId === seance?.ue.id), [referentiel, seance]);
  const ordonnes = useMemo(() => {
    const racines = chapitres.filter((c) => !c.parentId).sort((a, b) => a.ordre - b.ordre);
    return racines.flatMap((r) => [{ c: r, sous: false }, ...chapitres.filter((c) => c.parentId === r.id).sort((a, b) => a.ordre - b.ordre).map((c) => ({ c, sous: true }))]);
  }, [chapitres]);

  const basculer = (c: Chapitre) => setSelection((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : [...s, c.id]));

  const soumettre = async () => {
    setErreur(null);
    setEnCours(true);
    try {
      await api(`seances/${seanceId}/fiche`, { methode: "POST", corps: { contenuTraite: contenu, remarques, chapitreIds: selection } });
      router.back();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  if (!seance || !referentiel) return <Ecran><Chargement /></Ecran>;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Ecran bas={40}>
        <ScreenHeader back title={fiche ? "Corriger la fiche" : "Fiche de cours"} subtitle={`${seance.ue.nom} · ${formatJour(seance.date)}, ${seance.heureDebut}`} />
        {erreur && <Bandeau texte={erreur} />}
        {fiche?.motifContestation && <Bandeau ton="warning" texte={`Contestée par l'enseignant : ${fiche.motifContestation}`} />}

        <Text style={styles.label}>Chapitre(s) traité(s) (facultatif)</Text>
        <Text style={styles.aide}>Les chapitres cochés comptent dans l&apos;avancement du programme.</Text>
        <Carte style={{ paddingVertical: 6, marginBottom: 16 }}>
          {ordonnes.length === 0 && <Text style={styles.aucun}>Aucun chapitre n&apos;est encore défini pour cette UE : décrivez simplement le contenu ci-dessous.</Text>}
          {ordonnes.map(({ c, sous }) => {
            const coche = selection.includes(c.id);
            return (
              <Pressable key={c.id} onPress={() => basculer(c)} style={[styles.chapitre, sous && { paddingLeft: 30 }]}>
                <Ionicons name={coche ? "checkbox" : "square-outline"} size={22} color={coche ? colors.primary : colors.inkMuted} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.chapitreTitre, !sous && { fontFamily: fontFamily.bodySemiBold }]}>{c.titre}</Text>
                  {c.objectifPedagogique ? <Text style={styles.objectif}>{c.objectifPedagogique}</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </Carte>

        <Input label="Contenu réellement traité" multiline value={contenu} onChangeText={setContenu} placeholder="Notions, exercices, travaux demandés…" />
        <Input label="Remarques (facultatif)" value={remarques} onChangeText={setRemarques} placeholder="Ex. vidéoprojecteur en panne" />
        <Button label="Soumettre à la signature" icon="send-outline" loading={enCours} disabled={!contenu.trim()} onPress={soumettre} />
      </Ecran>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.inkSecondary, marginBottom: 2 },
  aide: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, marginBottom: 8 },
  aucun: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary, paddingVertical: 10 },
  chapitre: { flexDirection: "row", gap: 10, paddingVertical: 10, alignItems: "flex-start" },
  chapitreTitre: { fontFamily: fontFamily.body, fontSize: 14.5, color: colors.ink },
  objectif: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, marginTop: 1 },
});
