import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { AssistantAvancement } from "@/components/AssistantAvancement";
import { BoutonExport } from "@/components/BoutonExport";
import { AnneauProgression, CarteHero, ChiffreHero, heroStyles, RangeeChiffres } from "@/components/CarteHero";
import { Chips } from "@/components/Chips";
import { EmptyState } from "@/components/EmptyState";
import { FiltresEnseignement } from "@/components/FiltresEnseignement";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Bandeau, Chargement, Ecran, Pastille } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { useFiltresEnseignement } from "@/lib/filtresEnseignement";
import { formatCourt } from "@/lib/dates";
import type { ChapitreProgression, ProgressionUE, StatutProgression } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardRaised } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

const STATUT: Record<StatutProgression, { icone: "checkmark" | "play" | "ellipse-outline"; couleur: string; libelle: string; ton: "success" | "primary" | "neutre" }> = {
  termine: { icone: "checkmark", couleur: colors.success, libelle: "Terminé", ton: "success" },
  en_cours: { icone: "play", couleur: colors.primary, libelle: "En cours", ton: "primary" },
  non_commence: { icone: "ellipse-outline", couleur: colors.inkMuted, libelle: "À venir", ton: "neutre" },
};

type Filtre = "tous" | StatutProgression;

/** Feuilles de l'arbre : ce sont elles qui portent le statut réel, les chapitres parents en sont dérivés. */
function feuilles(liste: ChapitreProgression[]): ChapitreProgression[] {
  return liste.flatMap((c) => (c.sousChapitres.length ? feuilles(c.sousChapitres) : [c]));
}

/** Ne garde que les branches qui mènent à au moins une feuille du statut demandé. */
function filtrer(liste: ChapitreProgression[], statut: StatutProgression): ChapitreProgression[] {
  return liste.flatMap((c) => {
    if (c.sousChapitres.length === 0) return c.statut === statut ? [c] : [];
    const sous = filtrer(c.sousChapitres, statut);
    return sous.length ? [{ ...c, sousChapitres: sous }] : [];
  });
}

/** Fiches signées qui ont fait avancer un chapitre : une pastille par séance. */
function DatesFiches({ c }: { c: ChapitreProgression }) {
  if (c.fiches.length === 0) return null;
  return (
    <View style={styles.dates}>
      {c.fiches.map((f) => (
        <View key={f.id} style={styles.date}>
          <Ionicons name="document-text-outline" size={11} color={colors.inkSecondary} />
          <Text style={styles.dateTexte}>
            {formatCourt(f.date)} · {f.classe}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Sous-chapitre (ou niveau inférieur) à l'intérieur de la carte d'un chapitre. */
function SousChapitre({ c, niveau = 0 }: { c: ChapitreProgression; niveau?: number }) {
  const s = STATUT[c.statut];
  return (
    <View style={{ marginLeft: niveau * 14 }}>
      <View style={styles.sousLigne}>
        <View style={[styles.sousPuce, c.statut === "non_commence" ? styles.sousPuceVide : { backgroundColor: s.couleur }]}>
          {c.statut !== "non_commence" && <Ionicons name={s.icone} size={11} color={colors.white} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sousTitre}>{c.titre}</Text>
          {c.objectifPedagogique ? (
            <Text style={styles.objectif} numberOfLines={2}>
              {c.objectifPedagogique}
            </Text>
          ) : null}
          <DatesFiches c={c} />
        </View>
        {/* Une sous-partie terminée se lit à sa puce verte : le libellé ne sert qu'aux états à préciser. */}
        {c.statut !== "termine" && <Text style={[styles.sousStatut, { color: s.couleur }]}>{s.libelle}</Text>}
      </View>
      {c.sousChapitres.map((sc) => (
        <SousChapitre key={sc.id} c={sc} niveau={niveau + 1} />
      ))}
    </View>
  );
}

/** Chapitre de premier niveau : nœud de la timeline (comme l'emploi du temps) + carte avec avancement de ses sous-chapitres. */
function ChapitreLigne({ c, numero, dernier }: { c: ChapitreProgression; numero: number; dernier: boolean }) {
  const s = STATUT[c.statut];
  const enfants = feuilles(c.sousChapitres);
  const termines = enfants.filter((f) => f.statut === "termine").length;
  const avancement = enfants.length ? Math.round((termines / enfants.length) * 100) : c.statut === "termine" ? 100 : 0;

  return (
    <View style={styles.ligne}>
      <View style={styles.colNoeud}>
        <View style={[styles.noeud, c.statut === "non_commence" ? styles.noeudVide : { backgroundColor: s.couleur }]}>
          <Ionicons name={s.icone} size={c.statut === "non_commence" ? 14 : 13} color={c.statut === "non_commence" ? colors.inkMuted : colors.white} />
        </View>
        {!dernier && <View style={styles.connecteur} />}
      </View>
      <View style={styles.carte}>
        <View style={styles.carteHaut}>
          <Text style={styles.numero}>Chapitre {numero}</Text>
          <Pastille texte={s.libelle} ton={s.ton} />
        </View>
        <Text style={styles.titre}>{c.titre}</Text>
        {c.objectifPedagogique ? <Text style={styles.objectif}>{c.objectifPedagogique}</Text> : null}
        <DatesFiches c={c} />
        {enfants.length > 0 && (
          <View style={styles.avancement}>
            <View style={styles.piste}>
              <View style={[styles.jauge, { width: `${avancement}%`, backgroundColor: s.couleur }]} />
            </View>
            <Text style={styles.avancementTexte}>
              {termines}/{enfants.length}
            </Text>
          </View>
        )}
        {c.sousChapitres.length > 0 && (
          <View style={styles.sousListe}>
            {c.sousChapitres.map((sc) => (
              <SousChapitre key={sc.id} c={sc} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

/** CU21 - Progression des chapitres d'une UE assurée, dérivée des fiches signées ; exportable en CSV (CU24). */
export default function ProgressionScreen() {
  const { ueId: ueDemandee, classeId: classeDemandee } = useLocalSearchParams<{ ueId?: string; classeId?: string }>();
  // Le programme se lit UE par UE : l'UE est toujours choisie (la première par défaut), la classe est facultative.
  const filtres = useFiltresEnseignement({ ueObligatoire: true, ueInitiale: ueDemandee ?? "", classeInitiale: classeDemandee ?? "" });
  const { ueId, classeId: classeValide, ues } = filtres;
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [erreurExport, setErreurExport] = useState<string | null>(null);
  const { donnees: p, erreur, nature, recharger } = useApi<ProgressionUE>(ueId ? `progression?ueId=${ueId}${classeValide ? `&classeId=${classeValide}` : ""}` : null);

  const compte = useMemo(() => {
    const f = feuilles(p?.chapitres ?? []);
    return { tous: f.length, termine: f.filter((c) => c.statut === "termine").length, en_cours: f.filter((c) => c.statut === "en_cours").length, non_commence: f.filter((c) => c.statut === "non_commence").length };
  }, [p]);
  const visibles = useMemo(() => (p ? (filtre === "tous" ? p.chapitres : filtrer(p.chapitres, filtre)) : []), [p, filtre]);

  return (
    <Ecran bas={40}>
      <ScreenHeader
        back
        title="Progression"
        subtitle="Chapitres prévus / traités en séance"
        right={
          <View style={{ flexDirection: "row", gap: 8 }}>
            <AssistantAvancement />
            {p && <BoutonExport parametres={{ etat: "progression", ueId, classeId: classeValide }} onErreur={setErreurExport} />}
          </View>
        }
      />
      {ues && ues.length === 0 && <EmptyState icon="book-outline" title="Aucun ECUE assuré" />}
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!p} onReessayer={recharger} />
      {erreurExport && <Bandeau texte={erreurExport} ton="warning" />}
      {!!ueId && !p && !erreur && <Chargement />}
      {p && (
        <>
          <CarteHero>
            <View style={heroStyles.rangee}>
              <AnneauProgression valeur={p.taux} couleur="#334155" />
              <View style={{ flex: 1 }}>
                <Text style={heroStyles.surtitre}>Avancement · {p.ue.code}</Text>
                <Text style={heroStyles.titre} numberOfLines={2}>
                  {p.ue.nom}
                </Text>
                <Text style={heroStyles.note}>Calculé sur les seules fiches de cours signées</Text>
              </View>
            </View>
            <RangeeChiffres>
              <ChiffreHero valeur={String(p.seancesEffectuees)} libelle="séances" />
              <ChiffreHero valeur={`${p.heuresEffectuees}/${p.ue.volumeHoraire} h`} libelle="heures" />
              <ChiffreHero valeur={String(p.fichesSignees)} libelle="fiches signées" />
            </RangeeChiffres>
          </CarteHero>

          {(p.fichesEnAttente > 0 || p.fichesContestees > 0 || p.seancesNonDocumentees > 0) && (
            <View style={styles.alertes}>
              {p.fichesEnAttente > 0 && (
                <Pressable onPress={() => router.push("/(enseignant)/fiches")} accessibilityRole="button">
                  <Pastille texte={`${p.fichesEnAttente} fiche${p.fichesEnAttente > 1 ? "s" : ""} à signer`} ton="warning" icone="create-outline" />
                </Pressable>
              )}
              {p.fichesContestees > 0 && <Pastille texte={`${p.fichesContestees} contestée${p.fichesContestees > 1 ? "s" : ""}`} ton="danger" icone="alert-circle-outline" />}
              {p.seancesNonDocumentees > 0 && <Pastille texte={`${p.seancesNonDocumentees} séance${p.seancesNonDocumentees > 1 ? "s" : ""} sans fiche`} ton="neutre" icone="document-outline" />}
            </View>
          )}
        </>
      )}

      {/* Les filtres se lisent sous la carte qu'ils pilotent, et restent là même quand la liste est vide. */}
      <FiltresEnseignement filtres={filtres} />

      {p && (
        <>
          <View style={styles.sectionEntete}>
            <Text style={styles.section}>Programme</Text>
            <Text style={styles.sectionNb}>
              {compte.termine}/{compte.tous} terminés
            </Text>
          </View>
          <Text style={styles.aide}>Le statut de chaque chapitre est déduit des fiches signées qui le citent, jamais saisi à la main.</Text>
          {compte.tous > 0 && (
            <View style={{ marginBottom: 16 }}>
              <Chips pilule
                options={[
                  { value: "tous", label: `Tous (${compte.tous})` },
                  { value: "en_cours", label: `En cours (${compte.en_cours})` },
                  { value: "termine", label: `Terminés (${compte.termine})` },
                  { value: "non_commence", label: `À venir (${compte.non_commence})` },
                ]}
                selected={filtre}
                onSelect={setFiltre}
              />
            </View>
          )}
          {p.chapitres.length === 0 ? (
            <EmptyState icon="list-outline" title="Aucun chapitre au programme" text="La division des affaires pédagogiques n'a pas encore décrit le programme de cet ECUE." />
          ) : visibles.length === 0 ? (
            <EmptyState icon="funnel-outline" title="Aucun chapitre dans cette catégorie" />
          ) : (
            <View>
              {visibles.map((c, i) => (
                <ChapitreLigne key={c.id} c={c} numero={p.chapitres.findIndex((x) => x.id === c.id) + 1} dernier={i === visibles.length - 1} />
              ))}
            </View>
          )}
        </>
      )}
    </Ecran>
  );
}

const styles = StyleSheet.create({
  alertes: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  sectionEntete: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 8 },
  section: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3 },
  sectionNb: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkMuted },
  aide: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 2, marginBottom: 12, lineHeight: 18 },
  // Timeline : nœud coloré par statut, connecteur vertical, carte à droite.
  ligne: { flexDirection: "row" },
  colNoeud: { width: 40, alignItems: "center" },
  noeud: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: colors.paper },
  noeudVide: { backgroundColor: colors.surface, borderColor: colors.border },
  connecteur: { width: 2, flex: 1, backgroundColor: colors.border, marginTop: 2 },
  carte: { ...cardRaised, flex: 1, backgroundColor: colors.surface, borderRadius: 18, padding: 14, marginBottom: 14 },
  carteHaut: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  numero: { fontFamily: fontFamily.bodyBold, fontSize: 10.5, color: colors.inkMuted, textTransform: "uppercase", letterSpacing: 0.8 },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink, lineHeight: 21 },
  objectif: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 3, lineHeight: 17 },
  dates: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  date: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.surfaceMuted, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  dateTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 11, color: colors.inkSecondary },
  avancement: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  piste: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  jauge: { height: "100%", borderRadius: 3 },
  avancementTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: colors.inkSecondary },
  sousListe: { marginTop: 8, paddingTop: 4, borderTopWidth: 1, borderTopColor: colors.line },
  sousLigne: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 9 },
  sousPuce: { width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", marginTop: 1 },
  sousPuceVide: { borderWidth: 1.5, borderColor: colors.border },
  sousTitre: { fontFamily: fontFamily.bodyMedium, fontSize: 14, color: colors.ink, lineHeight: 19 },
  sousStatut: { fontFamily: fontFamily.bodySemiBold, fontSize: 11.5, marginTop: 1 },
});
