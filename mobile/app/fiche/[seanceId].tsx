import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Bandeau, Carte, Chargement, Ecran } from "@/components/Ui";
import { api, messageErreur, useApi } from "@/lib/api";
import { contenusDecoupes, contenusDeEcue, selectionDeFiche, texteLibreDeFiche } from "@/lib/contenus";
import { formatJour } from "@/lib/dates";
import type { ContenuNotionnel, FicheVue, Referentiel, SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

/**
 * CU2 - Rédiger (ou corriger après contestation) la fiche de cours d'une séance effectuée. Le délégué coche les
 * contenus notionnels de l'ECUE traités pendant la séance et complète par un texte libre ; le serveur enregistre une
 * ligne « • <titre> » par contenu coché, suivie du texte. La fiche part à la signature de l'enseignant qui a fait la
 * séance, celui du créneau.
 */
export default function FicheScreen() {
  const { seanceId } = useLocalSearchParams<{ seanceId: string }>();
  const { donnees: seance } = useApi<SeanceVue>(`seances/${seanceId}`);
  const { donnees: fiche } = useApi<FicheVue | null>(`seances/${seanceId}/fiche`);
  const { donnees: referentiel } = useApi<Referentiel>("referentiel");
  const [texte, setTexte] = useState("");
  const [remarques, setRemarques] = useState("");
  const [selection, setSelection] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [proposition, setProposition] = useState<{ enCours: boolean; message: string | null }>({ enCours: false, message: null });

  const contenus = useMemo(() => contenusDeEcue(referentiel?.contenus, seance?.ue.id), [referentiel, seance]);
  // Un contenu découpé en sous-contenus ne se coche pas : il est traité quand tous ses sous-contenus le sont.
  const decoupes = useMemo(() => contenusDecoupes(contenus), [contenus]);

  useEffect(() => {
    if (!fiche) return;
    // Le texte libre seul revient dans la zone de saisie : les lignes « • » sont reconstituées par les cases cochées.
    setTexte(texteLibreDeFiche(fiche));
    setRemarques(fiche.remarques);
    setSelection(selectionDeFiche(fiche, contenus).filter((id) => !decoupes.has(id)));
  }, [fiche, contenus, decoupes]);

  const basculer = (c: ContenuNotionnel) => setSelection((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : [...s, c.id]));

  // L'IA pré-coche les contenus que le texte décrit ; le délégué vérifie, puis l'enseignant valide en signant.
  const proposer = async () => {
    setErreur(null);
    setProposition({ enCours: true, message: null });
    try {
      const { contenuIds } = await api<{ contenuIds: string[] }>(`seances/${seanceId}/fiche/suggestion`, { methode: "POST", corps: { texte } });
      const nouveaux = contenuIds.filter((id) => !selection.includes(id) && !decoupes.has(id));
      setSelection((s) => [...s, ...nouveaux.filter((id) => !s.includes(id))]);
      setProposition({
        enCours: false,
        message: nouveaux.length
          ? `${nouveaux.length} contenu${nouveaux.length > 1 ? "s" : ""} coché${nouveaux.length > 1 ? "s" : ""} d'après votre texte : vérifiez la liste avant d'envoyer.`
          : "Aucun autre contenu du programme ne correspond à votre texte.",
      });
    } catch (e) {
      setProposition({ enCours: false, message: null });
      setErreur(messageErreur(e));
    }
  };

  const soumettre = async () => {
    setErreur(null);
    setEnCours(true);
    try {
      // Les contenus suivent l'ordre du programme, quel que soit l'ordre dans lequel ils ont été cochés.
      const contenuIds = contenus.filter((c) => selection.includes(c.id) && !decoupes.has(c.id)).map((c) => c.id);
      await api(`seances/${seanceId}/fiche`, { methode: "POST", corps: { contenuIds, contenuTraite: texte.trim(), remarques } });
      router.back();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  if (!seance || !referentiel) return <Ecran><Chargement /></Ecran>;

  const signataire = seance.enseignant;

  return (
    <Ecran bas={40}>
      <ScreenHeader back title={fiche ? "Corriger la fiche" : "Fiche de cours"} subtitle={`${seance.ue.nom} · ${formatJour(seance.date)}, ${seance.heureDebut}`} />
      {erreur && <Bandeau texte={erreur} />}
      {fiche?.motifContestation && <Bandeau ton="warning" texte={`Contestée par l'enseignant : ${fiche.motifContestation}`} />}

      <Text style={styles.label}>Contenus notionnels traités</Text>
      <Text style={styles.aide}>Cochez ce qui a été vu pendant la séance : les contenus cochés comptent dans l&apos;avancement de l&apos;ECUE une fois la fiche signée.</Text>
      <Carte style={{ paddingVertical: 6, marginBottom: 16 }}>
        {contenus.length === 0 && <Text style={styles.aucun}>Aucun contenu notionnel n&apos;est encore défini pour cet ECUE : décrivez simplement la séance ci-dessous.</Text>}
        {contenus.map((c) => {
          const retrait = { paddingLeft: c.niveau * 22 };
          if (decoupes.has(c.id)) {
            // Intitulé de groupe : ses sous-contenus, en retrait juste en dessous, se cochent un par un.
            return (
              <View key={c.id} style={[styles.contenu, retrait]} accessibilityRole="header">
                <Ionicons name="folder-open-outline" size={20} color={colors.inkMuted} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.groupeTitre}>{c.titre}</Text>
                  {c.objectifPedagogique ? <Text style={styles.objectif}>{c.objectifPedagogique}</Text> : null}
                </View>
              </View>
            );
          }
          const coche = selection.includes(c.id);
          return (
            <Pressable key={c.id} onPress={() => basculer(c)} style={[styles.contenu, retrait]} accessibilityRole="checkbox" accessibilityState={{ checked: coche }}>
              <Ionicons name={coche ? "checkbox" : "square-outline"} size={22} color={coche ? colors.primary : colors.inkMuted} />
              <View style={{ flex: 1 }}>
                <Text style={styles.contenuTitre}>{c.titre}</Text>
                {c.objectifPedagogique ? <Text style={styles.objectif}>{c.objectifPedagogique}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </Carte>

      <Input label="Précisions sur la séance" multiline maxLength={4000} value={texte} onChangeText={setTexte} placeholder="Exercices, travaux demandés, points restés en suspens…" />
      {contenus.length > 0 && (
        <View style={{ marginBottom: 14 }}>
          <Button label="Cocher les contenus d'après mon texte" icon="sparkles-outline" variant="soft" loading={proposition.enCours} disabled={!texte.trim()} onPress={proposer} />
          {proposition.message && <Text style={[styles.aide, { marginTop: 6 }]}>{proposition.message}</Text>}
        </View>
      )}
      <Input label="Remarques (facultatif)" value={remarques} onChangeText={setRemarques} placeholder="Ex. vidéoprojecteur en panne" />
      <Text style={styles.aide}>La fiche sera signée par {signataire.nom}, qui a fait la séance.</Text>
      <Button label="Soumettre à la signature" icon="send-outline" loading={enCours} disabled={!texte.trim() && selection.filter((id) => !decoupes.has(id)).length === 0} onPress={soumettre} />
    </Ecran>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.inkSecondary, marginBottom: 2 },
  aide: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, marginBottom: 8 },
  aucun: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary, paddingVertical: 10 },
  contenu: { flexDirection: "row", gap: 10, paddingVertical: 10, alignItems: "flex-start" },
  contenuTitre: { fontFamily: fontFamily.bodySemiBold, fontSize: 14.5, color: colors.ink },
  groupeTitre: { fontFamily: fontFamily.bodySemiBold, fontSize: 14.5, color: colors.inkSecondary },
  objectif: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, marginTop: 1 },
});
