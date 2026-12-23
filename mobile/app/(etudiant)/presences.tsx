import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Circle } from "react-native-svg";
import { Apparition } from "@/components/Animations";
import { Button } from "@/components/Button";
import { ChevronDepliant } from "@/components/ChevronDepliant";
import { EmptyState } from "@/components/EmptyState";
import { Segments } from "@/components/Segments";
import { rateTone } from "@/components/SubjectGrid";
import { SqueletteLignes } from "@/components/Squelette";
import { PastilleJustificatif, PastillePresence, Titre } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { animerDepliage } from "@/lib/depliage";
import { useRafraichissementManuel } from "@/lib/rafraichissement";
import { formatJour, libelleRelatif } from "@/lib/dates";
import type { PresenceEtudiantVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

type Filtre = "toutes" | "absences" | "a_justifier";
const justifiable = (p: PresenceEtudiantVue) => p.statut === "absent" && (p.statutValidationJustificatif === null || p.statutValidationJustificatif === "refuse") && (p.depotsRestants ?? 1) > 0 && (!p.justifiableJusquau || new Date(p.justifiableJusquau).getTime() > Date.now());
const taux = (presents: number, total: number) => (total ? Math.round((presents / total) * 100) : null);

const MESSAGES_VIDES: Record<Filtre, { titre: string; texte: string }> = {
  toutes: { titre: "Aucune séance enregistrée", texte: "Vos présences apparaîtront ici au fil des séances." },
  absences: { titre: "Aucune absence", texte: "Continuez comme ça : toutes vos séances sont pointées." },
  a_justifier: { titre: "Rien à justifier", texte: "Toutes vos absences sont couvertes ou en cours de traitement." },
};

/** CU14 - Consulter ses présences ; point d'extension vers CU17 sur une absence non justifiée. */
export default function PresencesScreen() {
  const { donnees: toutes, erreur, nature, recharger } = useApi<PresenceEtudiantVue[]>("presences/moi");
  const manuel = useRafraichissementManuel(recharger);
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  // Matière choisie depuis l'accueil (« Mes matières ») ou ici même : l'écran ne montre alors que ses séances, synthèse comprise.
  const { ue: ueDemandee } = useLocalSearchParams<{ ue?: string }>();
  const [ueCode, setUeCode] = useState(ueDemandee ?? "");
  useEffect(() => setUeCode(ueDemandee ?? ""), [ueDemandee]);

  const donnees = useMemo(() => (ueCode && toutes ? toutes.filter((p) => p.seance.ue.code === ueCode) : toutes), [toutes, ueCode]);

  const stats = useMemo(() => {
    const liste = donnees ?? [];
    const presents = liste.filter((p) => p.statut === "present").length;
    // Série en cours : séances présentes d'affilée en partant de la plus récente (les présences arrivent de la plus récente à la plus ancienne).
    let serie = 0;
    for (const p of liste) {
      if (p.statut !== "present") break;
      serie++;
    }
    return {
      total: liste.length,
      // Sans séance, pas de taux : afficher 100 % laisserait croire que tout est parfait.
      taux: taux(presents, liste.length),
      presents,
      absences: liste.filter((p) => p.statut === "absent").length,
      justifiees: liste.filter((p) => p.statut === "absent_justifie").length,
      aJustifier: liste.filter(justifiable).length,
      serie,
    };
  }, [donnees]);

  const liste = (donnees ?? []).filter((p) => (filtre === "absences" ? p.statut !== "present" : filtre === "a_justifier" ? justifiable(p) : true));

  // Regroupées par jour, dans l'ordre reçu : « Aujourd'hui », « Hier », puis la date.
  const jours = useMemo(() => {
    const groupes: { date: string; data: PresenceEtudiantVue[] }[] = [];
    for (const p of liste) {
      const dernier = groupes[groupes.length - 1];
      if (dernier && dernier.date === p.seance.date) dernier.data.push(p);
      else groupes.push({ date: p.seance.date, data: [p] });
    }
    return groupes;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [donnees, filtre]);

  const ton = rateTone(stats.taux);
  const verdict = stats.taux === null ? "Pas encore de séance" : stats.taux >= 95 ? "Excellent" : stats.taux >= 80 ? "Bon rythme" : "À surveiller";
  const vide = MESSAGES_VIDES[filtre];

  const entete = (
    <View>
      <Titre sous="Historique de vos présences, séance par séance">Mes présences</Titre>

      <Apparition style={styles.resume}>
        <View style={styles.resumeHaut}>
          <Anneau valeur={stats.taux} />
          <View style={styles.resumeDroite}>
            <Text style={styles.resumeEtiquette} numberOfLines={1}>
              Assiduité{ueCode ? ` · ${ueCode}` : ""}
            </Text>
            <View style={[styles.verdict, { backgroundColor: ton.bg }]}>
              <Text style={[styles.verdictTexte, { color: ton.fg }]} numberOfLines={1}>
                {verdict}
              </Text>
            </View>
            {stats.serie >= 2 && (
              <View style={styles.serie}>
                <Ionicons name="flame" size={15} color={colors.white} />
                <Text style={styles.serieTexte}>{stats.serie} présences d&apos;affilée</Text>
              </View>
            )}
          </View>
        </View>
        <View style={styles.resumeBas}>
          <Mini valeur={stats.presents} libelle="présent" pluriel="présents" />
          <Mini valeur={stats.absences} libelle="absence" pluriel="absences" />
          <Mini valeur={stats.justifiees} libelle="justifiée" pluriel="justifiées" />
        </View>
        {stats.aJustifier > 0 && (
          <Pressable onPress={() => setFiltre("a_justifier")} accessibilityRole="button" style={({ pressed }) => [styles.alerte, pressed && { opacity: 0.85 }]}>
            <Ionicons name="alert-circle" size={16} color={colors.warningInk} />
            <Text style={styles.alerteTexte}>
              {stats.aJustifier} absence{stats.aJustifier > 1 ? "s" : ""} à justifier
            </Text>
            <Ionicons name="chevron-forward" size={14} color={colors.warningInk} />
          </Pressable>
        )}
      </Apparition>

      {ueCode ? (
        <Pressable onPress={() => setUeCode("")} style={styles.filtreUe} accessibilityRole="button" accessibilityLabel="Retirer le filtre de matière">
          <Ionicons name="book-outline" size={16} color={colors.primary} />
          <Text style={styles.filtreUeTexte} numberOfLines={1}>
            {ueCode}
          </Text>
          <Ionicons name="close-circle" size={18} color={colors.primary} />
        </Pressable>
      ) : null}

      <Segments
        options={[
          { value: "toutes", label: `Toutes (${stats.total})` },
          { value: "absences", label: `Absences (${stats.absences + stats.justifiees})` },
          { value: "a_justifier", label: `À justifier (${stats.aJustifier})` },
        ]}
        selected={filtre}
        onSelect={setFiltre}
      />
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!toutes} onReessayer={recharger} />
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <SectionList
        sections={jours}
        keyExtractor={(p) => p.id}
        stickySectionHeadersEnabled
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        windowSize={7}
        contentContainerStyle={styles.contenuListe}
        refreshControl={<RefreshControl refreshing={manuel.refreshing} onRefresh={manuel.onRefresh} tintColor={colors.primary} />}
        ListHeaderComponent={entete}
        ListEmptyComponent={
          !donnees && !erreur ? (
            <SqueletteLignes lignes={4} />
          ) : !donnees ? (
            <View />
          ) : (
            <EmptyState icon="checkmark-done-outline" title={vide.titre} text={vide.texte} />
          )
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.jourTete}>
            <Text style={styles.jourTitre}>{libelleRelatif(section.date)}</Text>
            <Text style={styles.jourNombre}>
              {section.data.length} séance{section.data.length > 1 ? "s" : ""}
            </Text>
          </View>
        )}
        renderItem={({ item, index, section }) => <LignePresence p={item} premiere={index === 0} derniere={index === section.data.length - 1} />}
        renderSectionFooter={() => <View style={{ height: 16 }} />}
      />
    </SafeAreaView>
  );
}

const ANNEAU = 104;
const TRAIT = 11;
const RAYON = (ANNEAU - TRAIT) / 2;
const CIRCONFERENCE = 2 * Math.PI * RAYON;
const CercleAnime = Animated.createAnimatedComponent(Circle);

/** Jauge circulaire du taux : l'arc se remplit à l'ouverture de l'écran et à chaque changement de matière. */
function Anneau({ valeur }: { valeur: number | null }) {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(p, { toValue: valeur ?? 0, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [valeur, p]);
  const decalage = p.interpolate({ inputRange: [0, 100], outputRange: [CIRCONFERENCE, 0] });
  return (
    <View style={styles.anneau} accessible accessibilityLabel={valeur === null ? "Aucune séance" : `${valeur} % de présence`}>
      <Svg width={ANNEAU} height={ANNEAU} style={{ transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={ANNEAU / 2} cy={ANNEAU / 2} r={RAYON} stroke="rgba(255,255,255,0.28)" strokeWidth={TRAIT} fill="none" />
        <CercleAnime
          cx={ANNEAU / 2}
          cy={ANNEAU / 2}
          r={RAYON}
          stroke={colors.white}
          strokeWidth={TRAIT}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={CIRCONFERENCE}
          strokeDashoffset={decalage}
        />
      </Svg>
      <Text style={styles.anneauTaux}>{valeur === null ? "-" : `${valeur}%`}</Text>
    </View>
  );
}

function Mini({ valeur, libelle, pluriel }: { valeur: number; libelle: string; pluriel: string }) {
  return (
    <View style={styles.mini}>
      <Text style={styles.miniValeur}>{valeur}</Text>
      <Text style={styles.miniLibelle}>{valeur > 1 ? pluriel : libelle}</Text>
    </View>
  );
}

/**
 * Une séance dans la liste du jour : toutes celles d'un même jour forment un seul bloc arrondi, séparées par un filet.
 * Horaire à gauche, matière et statut ; la salle, l'enseignant et le mode de pointage se déplient au toucher.
 */
function LignePresence({ p, premiere, derniere }: { p: PresenceEtudiantVue; premiere: boolean; derniere: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const pointage = p.modeValidation === "manuel" ? `Saisie par l'enseignant à ${p.heureValidation}` : p.modeValidation === "automatique_differe" ? `Scan hors ligne à ${p.heureValidation}` : p.statut === "present" ? `Scan à ${p.heureValidation}` : "Non pointé à la clôture";
  return (
    <View style={[styles.groupe, premiere && styles.blocHaut, derniere && styles.blocBas]}>
      <View style={[styles.ligneContenu, !premiere && styles.separateur]}>
        <Pressable
          onPress={() => {
            animerDepliage();
            setOuvert(!ouvert);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: ouvert }}
          accessibilityLabel={`${p.seance.ue.nom}, ${p.seance.heureDebut}`}
          style={({ pressed }) => [styles.ligne, pressed && { opacity: 0.7 }]}
        >
          <View style={styles.heures}>
            <Text style={styles.heureDebut}>{p.seance.heureDebut}</Text>
            <Text style={styles.heureFin}>{p.seance.heureFin}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.ue} numberOfLines={ouvert ? 2 : 1}>
              {p.seance.ue.nom}
            </Text>
            <Text style={styles.meta}>{p.seance.ue.code}</Text>
          </View>
          <PastillePresence statut={p.statut} />
          <ChevronDepliant ouvert={ouvert} size={16} color={colors.inkMuted} />
        </Pressable>

        {ouvert && (
          <View style={styles.detail}>
            <Ligne icone="location-outline" texte={p.seance.salle?.nom ?? "Salle à définir"} />
            <Ligne icone="person-outline" texte={p.seance.enseignant.nom} />
            <Ligne icone={p.modeValidation === "manuel" ? "create-outline" : "qr-code-outline"} texte={pointage} />
          </View>
        )}

        {p.statut === "absent" && p.statutValidationJustificatif !== "en_attente" && p.statutValidationJustificatif !== "valide" && !justifiable(p) && (
          <Text style={styles.motifRefus}>{(p.depotsRestants ?? 1) === 0 ? "Limite de 3 justificatifs atteinte." : "Délai de 7 jours dépassé pour justifier."}</Text>
        )}

        {(p.statutValidationJustificatif || justifiable(p)) && (
          <View style={styles.bas}>
            {p.statutValidationJustificatif && <PastilleJustificatif statut={p.statutValidationJustificatif} />}
            {p.statutValidationJustificatif === "refuse" && p.motifRefus ? (
              <Text style={styles.motifRefus} numberOfLines={4}>
                <Text style={{ fontFamily: fontFamily.bodySemiBold }}>Motif du refus : </Text>
                {p.motifRefus}
              </Text>
            ) : null}
            {justifiable(p) && (
              <Button
                label={p.statutValidationJustificatif === "refuse" ? "Nouveau justificatif" : "Justifier"}
                variant="soft"
                icon="document-attach-outline"
                style={styles.bouton}
                onPress={() =>
                  router.push({
                    pathname: "/justifier",
                    params: { presenceId: p.id, libelle: `${p.seance.ue.nom} - ${formatJour(p.seance.date)}, ${p.seance.heureDebut}` },
                  })
                }
              />
            )}
            {justifiable(p) && p.justifiableJusquau ? (
              <Text style={styles.motifRefus}>
                {`${p.depotsRestants ?? 3} dépôt${(p.depotsRestants ?? 3) > 1 ? "s" : ""} possible${(p.depotsRestants ?? 3) > 1 ? "s" : ""}, jusqu'au ${new Date(p.justifiableJusquau).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`}
              </Text>
            ) : null}
          </View>
        )}
      </View>
    </View>
  );
}

function Ligne({ icone, texte }: { icone: "location-outline" | "person-outline" | "create-outline" | "qr-code-outline"; texte: string }) {
  return (
    <View style={styles.detailLigne}>
      <Ionicons name={icone} size={15} color={colors.inkMuted} />
      <Text style={styles.detailTexte}>{texte}</Text>
    </View>
  );
}

const BLANC_DOUX = "rgba(255,255,255,0.85)";

const styles = StyleSheet.create({
  // Carte de synthèse : même vert que les bannières de l'accueil.
  resume: { backgroundColor: colors.primary, borderRadius: 20, padding: 18, marginBottom: 16 },
  resumeHaut: { flexDirection: "row", alignItems: "center", gap: 18 },
  anneau: { width: ANNEAU, height: ANNEAU, alignItems: "center", justifyContent: "center" },
  anneauTaux: { position: "absolute", fontFamily: fontFamily.display, fontSize: 26, color: colors.white, letterSpacing: -0.8 },
  resumeDroite: { flex: 1, alignItems: "flex-start", gap: 8 },
  resumeEtiquette: { fontFamily: fontFamily.bodyBold, fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase", color: BLANC_DOUX },
  verdict: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  verdictTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12 },
  serie: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.18)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  serieTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: colors.white },
  resumeBas: { flexDirection: "row", marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.22)" },
  mini: { flex: 1 },
  miniValeur: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.white },
  miniLibelle: { fontFamily: fontFamily.body, fontSize: 12, color: BLANC_DOUX, marginTop: 1 },
  alerte: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, backgroundColor: colors.warningSoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  alerteTexte: { flex: 1, fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: colors.warningInk },

  filtreUe: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 8, maxWidth: "100%", backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 12 },
  filtreUeTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.primaryDark, flexShrink: 1 },

  safe: { flex: 1, backgroundColor: colors.paper },
  contenuListe: { paddingHorizontal: SCREEN_PADDING, paddingTop: 8, paddingBottom: 96 },
  // En-tête de jour collant : il garde le fond de la page pour que les lignes passent proprement dessous.
  jourTete: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", backgroundColor: colors.paper, paddingTop: 14, paddingBottom: 8 },
  jourTitre: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink, letterSpacing: -0.2 },
  jourNombre: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkMuted },

  groupe: { backgroundColor: colors.surface, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.border },
  // Bloc du jour : les lignes se touchent, seuls le haut et le bas sont arrondis.
  blocHaut: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderTopWidth: 1 },
  blocBas: { borderBottomLeftRadius: 18, borderBottomRightRadius: 18, borderBottomWidth: 1 },
  ligneContenu: { paddingHorizontal: 16, paddingVertical: 14 },
  separateur: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  ligne: { flexDirection: "row", gap: 12, alignItems: "center" },
  heures: { width: 46 },
  heureDebut: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink, fontVariant: ["tabular-nums"] },
  heureFin: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 2, fontVariant: ["tabular-nums"] },
  ue: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink, letterSpacing: -0.2 },
  meta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 2 },
  detail: { gap: 8, marginTop: 12, marginLeft: 58 },
  detailLigne: { flexDirection: "row", alignItems: "center", gap: 8 },
  detailTexte: { flex: 1, fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary },
  bas: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12, marginLeft: 58 },
  bouton: { height: 40, paddingHorizontal: 14 },
  motifRefus: { width: "100%", fontFamily: fontFamily.body, fontSize: 12.5, lineHeight: 18, color: colors.dangerInk, backgroundColor: colors.dangerSoft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
});
