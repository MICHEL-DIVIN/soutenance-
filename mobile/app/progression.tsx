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
import { normaliserProgression, sousContenusTraites } from "@/lib/contenus";
import type { ContenuProgression, ProgressionUE } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardRaised } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

const STATUT = {
  traite: { icone: "checkmark" as const, couleur: colors.success, libelle: "Traité", ton: "success" as const },
  non_traite: { icone: "ellipse-outline" as const, couleur: colors.inkMuted, libelle: "À traiter", ton: "neutre" as const },
};

type Filtre = "tous" | "traite" | "non_traite";

/** Fiches signées qui ont cité un contenu notionnel : une pastille par séance. */
function DatesFiches({ c }: { c: ContenuProgression }) {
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

/** Contenu notionnel : nœud de la timeline (comme l'emploi du temps) et carte avec son objectif et ses fiches. */
function ContenuLigne({ c, numero, dernier, sous }: { c: ContenuProgression; numero: string; dernier: boolean; sous?: { traites: number; total: number } }) {
  const s = c.traite ? STATUT.traite : STATUT.non_traite;
  return (
    <View style={[styles.ligne, { marginLeft: (c.niveau ?? 0) * 18 }]}>
      <View style={styles.colNoeud}>
        <View style={[styles.noeud, c.traite ? { backgroundColor: s.couleur } : styles.noeudVide]}>
          <Ionicons name={s.icone} size={c.traite ? 13 : 14} color={c.traite ? colors.white : colors.inkMuted} />
        </View>
        {!dernier && <View style={styles.connecteur} />}
      </View>
      <View style={styles.carte}>
        <View style={styles.carteHaut}>
          <Text style={styles.numero}>Contenu {numero}</Text>
          <Pastille texte={s.libelle} ton={s.ton} />
        </View>
        <Text style={styles.titre}>{c.titre}</Text>
        {c.objectifPedagogique ? <Text style={styles.objectif}>{c.objectifPedagogique}</Text> : null}
        {c.decoupe && sous ? (
          <Text style={styles.objectif}>
            {sous.traites}/{sous.total} sous-contenus traités
          </Text>
        ) : (
          <DatesFiches c={c} />
        )}
      </View>
    </View>
  );
}

/**
 * CU21 - Progression d'un ECUE assuré, dérivée des fiches signées (calcul du serveur) : avancement horaire (heures des
 * séances dont la fiche est signée sur le volume horaire) et contenus notionnels traités ; exportable en CSV (CU24).
 */
export default function ProgressionScreen() {
  const { ueId: ueDemandee, classeId: classeDemandee } = useLocalSearchParams<{ ueId?: string; classeId?: string }>();
  // Le programme se lit ECUE par ECUE : l'ECUE est toujours choisi (la première par défaut), la classe est facultative.
  const filtres = useFiltresEnseignement({ ueObligatoire: true, ueInitiale: ueDemandee ?? "", classeInitiale: classeDemandee ?? "" });
  const { ueId, classeId: classeValide, ues } = filtres;
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [erreurExport, setErreurExport] = useState<string | null>(null);
  const { donnees: brute, erreur, nature, recharger } = useApi<ProgressionUE>(ueId ? `progression?ueId=${ueId}${classeValide ? `&classeId=${classeValide}` : ""}` : null);

  const p = useMemo(() => normaliserProgression(brute), [brute]);

  // Le décompte porte sur les contenus qui se cochent (sans sous-contenus), comme le taux calculé par le serveur.
  const compte = useMemo(() => {
    const liste = (p?.contenus ?? []).filter((c) => !c.decoupe);
    const traites = liste.filter((c) => c.traite).length;
    return { tous: liste.length, traite: traites, non_traite: liste.length - traites };
  }, [p]);
  // Numéro dans le programme : « 2 » au premier niveau, « 2.1 » pour son premier sous-contenu.
  const numeros = useMemo(() => {
    const m = new Map<string, string>();
    const rang = new Map<string, number>();
    for (const c of p?.contenus ?? []) {
      const parent = c.contenuParentId && m.has(c.contenuParentId) ? c.contenuParentId : "";
      const n = (rang.get(parent) ?? 0) + 1;
      rang.set(parent, n);
      m.set(c.id, parent ? `${m.get(parent)}.${n}` : String(n));
    }
    return m;
  }, [p]);
  const visibles = useMemo(() => (p ? p.contenus.filter((c) => filtre === "tous" || (filtre === "traite") === c.traite) : []), [p, filtre]);

  return (
    <Ecran bas={40}>
      <ScreenHeader
        back
        title="Progression"
        subtitle="Contenus notionnels prévus et traités en séance"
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
              {compte.traite}/{compte.tous} traités
            </Text>
          </View>
          <Text style={styles.aide}>Un contenu notionnel est traité dès qu'une fiche signée le cite : rien n'est saisi à la main.</Text>
          {compte.tous > 0 && (
            <View style={{ marginBottom: 16 }}>
              <Chips pilule
                options={[
                  { value: "tous", label: `Tous (${compte.tous})` },
                  { value: "traite", label: `Traités (${compte.traite})` },
                  { value: "non_traite", label: `À traiter (${compte.non_traite})` },
                ]}
                selected={filtre}
                onSelect={setFiltre}
              />
            </View>
          )}
          {p.contenus.length === 0 ? (
            <EmptyState icon="list-outline" title="Aucun contenu notionnel au programme" text="La division des affaires pédagogiques n'a pas encore décrit le programme de cet ECUE." />
          ) : visibles.length === 0 ? (
            <EmptyState icon="funnel-outline" title="Aucun contenu dans cette catégorie" />
          ) : (
            <View>
              {visibles.map((c, i) => (
                <ContenuLigne
                  key={c.id}
                  c={c}
                  numero={numeros.get(c.id) ?? String(i + 1)}
                  dernier={i === visibles.length - 1}
                  sous={c.decoupe ? sousContenusTraites(p.contenus, c.id) : undefined}
                />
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
});
