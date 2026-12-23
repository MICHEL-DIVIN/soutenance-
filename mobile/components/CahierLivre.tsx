import { useEffect, useRef, useState } from "react";
import { Animated, Easing, PanResponder, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMouvementReduit } from "@/components/Animations";
import { Fleche } from "@/components/Pagination";
import { Pastille } from "@/components/Ui";
import { contenusDeFiche, texteLibreDeFiche } from "@/lib/contenus";
import { formatCourt, formatJour } from "@/lib/dates";
import type { CahierEntree } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Couleurs propres au papier du cahier (pas des couleurs de l'interface) : feuille crème, lignes bleutées, marge rouge.
const PAPIER = "#FFFDF6";
const LIGNE = "#DDE7F3";
const MARGE = "#F2B8B2";
const INTERLIGNE = 28;
const MARGE_GAUCHE = 58;

/**
 * Vue livre du cahier de texte : une séance par page, sur une feuille de cahier à lignes (marge rouge, spirale à gauche)
 * posée sur une couverture verte. La feuille suit le doigt pendant le balayage, puis se pose ou revient avec une courbe
 * douce ; les flèches font le même mouvement, un peu plus lent. Elle pivote autour de la tranche et s'efface en fondu
 * à l'approche de la verticale, sans à-coup ni ombre dure. `key` côté parent remet le livre à la première page.
 */
export function CahierLivre({ entrees }: { entrees: CahierEntree[] }) {
  const { height: hauteurEcran, width: largeurEcran } = useWindowDimensions();
  const hauteur = Math.round(Math.min(Math.max(hauteurEcran * 0.56, 420), 540));
  const course = Math.max(1, (largeurEcran - 40) * 0.7); // distance de balayage qui tourne toute la page
  const reduit = useMouvementReduit();
  const [index, setIndex] = useState(0);
  const [sens, setSens] = useState<"suivant" | "precedent" | null>(null);
  // 0 = feuille à plat sur la page ; 1 = feuille complètement tournée. Le sens décide de quelle page il s'agit.
  const tournage = useRef(new Animated.Value(0)).current;
  const total = entrees.length;
  // Position de défilement de chaque feuille : la feuille qui tourne et celle du dessous montrent le même texte au même endroit.
  const memoire = useRef<Record<string, number>>({});

  // L'état lu par le geste (créé une seule fois) passe par des références, toujours à jour.
  const etat = useRef({ index: 0, total, enCours: null as null | 1 | -1, anime: false, reduit });
  etat.current.index = index;
  etat.current.total = total;
  etat.current.reduit = reduit;

  // Commence un tournage vers l'avant (1) ou l'arrière (-1) ; faux si la page n'existe pas ou qu'un tournage est en cours.
  const commencer = (delta: 1 | -1) => {
    const e = etat.current;
    const cible = e.index + delta;
    if (e.enCours || e.anime || cible < 0 || cible >= e.total) return false;
    e.enCours = delta;
    setSens(delta === 1 ? "suivant" : "precedent");
    tournage.setValue(delta === 1 ? 0 : 1);
    return true;
  };
  // Avancement du geste, de 0 (rien) à 1 (page entièrement tournée).
  const suivre = (progres: number) => {
    const delta = etat.current.enCours;
    if (!delta) return;
    tournage.setValue(delta === 1 ? progres : 1 - progres);
  };
  // Termine le mouvement : la page se pose (valider) ou retombe d'où elle venait.
  const terminer = (valider: boolean, progres: number) => {
    const e = etat.current;
    const delta = e.enCours;
    if (!delta) return;
    e.anime = true;
    const arrivee = delta === 1 ? (valider ? 1 : 0) : valider ? 0 : 1;
    const reste = valider ? 1 - progres : progres;
    Animated.timing(tournage, {
      toValue: arrivee,
      duration: Math.round(240 + 380 * Math.max(0.25, reste)),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      // Pas de `tournage.setValue(0)` ici : la feuille tournée est encore à l'écran jusqu'au rendu suivant, la remettre à plat
      // la ferait réapparaître une image par-dessus la nouvelle page. La remise à zéro se fait une fois la feuille retirée.
      if (valider) setIndex(e.index + delta);
      setSens(null);
      e.enCours = null;
      e.anime = false;
    });
  };
  const aller = (delta: 1 | -1) => {
    if (etat.current.reduit) {
      const cible = etat.current.index + delta;
      if (cible >= 0 && cible < etat.current.total) setIndex(cible);
      return;
    }
    if (commencer(delta)) terminer(true, 0);
  };

  const geste = useRef(
    PanResponder.create({
      // Balayage horizontal net : il laisse le défilement vertical de la feuille tranquille.
      onMoveShouldSetPanResponder: (_, g) => !etat.current.reduit && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        const e = etat.current;
        if (!e.enCours && !commencer(g.dx < 0 ? 1 : -1)) return;
        // Sens figé au premier mouvement ; un retour de doigt en arrière ramène la page vers sa position de départ.
        const dans = e.enCours === 1 ? -g.dx : g.dx;
        suivre(Math.min(Math.max(dans / course, 0), 1));
      },
      onPanResponderRelease: (_, g) => {
        const e = etat.current;
        if (!e.enCours) return;
        const dans = e.enCours === 1 ? -g.dx : g.dx;
        const vitesse = e.enCours === 1 ? -g.vx : g.vx;
        const progres = Math.min(Math.max(dans / course, 0), 1);
        terminer(progres > 0.33 || vitesse > 0.5, progres);
      },
      onPanResponderTerminate: () => {
        const e = etat.current;
        if (e.enCours) terminer(false, 0.2);
      },
    })
  ).current;

  // Remise à zéro de la rotation, une fois la feuille tournée retirée de l'écran.
  useEffect(() => {
    if (!sens) tournage.setValue(0);
  }, [sens, tournage]);

  // Progression du pied de livre : la barre glisse d'une page à l'autre au lieu de sauter.
  const barre = useRef(new Animated.Value(total ? (index + 1) / total : 0)).current;
  useEffect(() => {
    Animated.timing(barre, { toValue: total ? (index + 1) / total : 0, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [index, total, barre]);

  if (total === 0) return null;

  // Les feuilles affichées, dans un ordre fixe. Chacune garde la même clé et le même parent d'un bout à l'autre du tournage :
  // en changeant de rôle (dessous / qui tourne / courante) elle n'est jamais recréée, donc son texte ne saute pas à l'arrivée.
  const feuilles: { i: number; tourne: boolean }[] =
    sens === "suivant" ? [{ i: index, tourne: true }, { i: index + 1, tourne: false }] : sens === "precedent" ? [{ i: index - 1, tourne: true }, { i: index, tourne: false }] : [{ i: index, tourne: false }];
  const rotation = tournage.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-96deg"] });
  // Presque à la verticale la feuille est de chant : elle s'estompe progressivement plutôt que de disparaître d'un coup.
  const opaciteDessus = tournage.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.95, 0] });
  // Ombre portée très légère sur la page qui se découvre.
  const ombre = tournage.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.08, 0.05, 0] });

  return (
    <View>
      <View style={styles.couverture} {...geste.panHandlers}>
        <View style={{ height: hauteur }}>
          {feuilles.map(({ i, tourne }) => (
            <Animated.View
              key={entrees[i].seance.id}
              pointerEvents={tourne ? "none" : "auto"}
              style={[StyleSheet.absoluteFill, tourne ? [styles.feuilleQuiTourne, { zIndex: 2, opacity: opaciteDessus, transform: [{ perspective: 2200 }, { rotateY: rotation }] }] : { zIndex: 0 }]}
            >
              <Page entree={entrees[i]} numero={i + 1} total={total} hauteur={hauteur} memoire={memoire.current} />
            </Animated.View>
          ))}
          {sens && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ombre, { zIndex: 1, opacity: ombre }]} />}
        </View>
      </View>

      <View style={styles.pied}>
        <Fleche sens="precedent" desactive={index === 0 || !!sens} onPress={() => aller(-1)} />
        <View style={styles.progression}>
          <Text style={styles.numeroPage}>
            Page {index + 1} <Text style={styles.sur}>sur {total}</Text>
          </Text>
          <View style={styles.piste}>
            <Animated.View style={[styles.remplissage, { width: barre.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} />
          </View>
        </View>
        <Fleche sens="suivant" desactive={index === total - 1 || !!sens} onPress={() => aller(1)} />
      </View>
    </View>
  );
}

/** Une feuille : en-tête (date, matière, contenus notionnels), puis la zone à lignes où s'écrit le contenu traité. */
function Page({ entree, numero, total, hauteur, memoire }: { entree: CahierEntree; numero: number; total: number; hauteur: number; memoire: Record<string, number> }) {
  const { seance, fiche } = entree;
  const defilement = useRef<ScrollViewInstance>(null);
  const restaure = useRef(false);
  const trous = Math.floor(hauteur / 40);
  return (
    <View style={[styles.page, { height: hauteur }]}>
      <View style={styles.reliure} pointerEvents="none">
        {Array.from({ length: trous }, (_, i) => (
          <View key={i} style={styles.trou}>
            <View style={styles.anneau} />
          </View>
        ))}
      </View>
      <View style={styles.margeRouge} pointerEvents="none" />

      <View style={styles.entete}>
        <Text style={styles.date}>{formatJour(seance.date)}</Text>
        <Text style={styles.ue} numberOfLines={2}>
          {seance.ue.nom}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {seance.ue.code} · {seance.enseignant.nom} · {seance.heureDebut}–{seance.heureFin}
        </Text>
        {fiche && contenusDeFiche(fiche).length > 0 && (
          <View style={styles.contenus}>
            {contenusDeFiche(fiche).map((c) => (
              <Pastille key={c.id} texte={c.titre} ton="primary" icone="bookmark-outline" />
            ))}
          </View>
        )}
      </View>

      <View style={styles.zoneLignes}>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {Array.from({ length: 20 }, (_, i) => (
            <View key={i} style={styles.ligne} />
          ))}
        </View>
        <ScrollView
          ref={defilement}
          contentContainerStyle={styles.ecriture}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={32}
          contentOffset={{ x: 0, y: memoire[seance.id] ?? 0 }}
          onScroll={(e) => {
            memoire[seance.id] = e.nativeEvent.contentOffset.y;
          }}
          // Au premier affichage de la feuille, retour là où on l'avait laissée (0 si elle n'a jamais été lue).
          onContentSizeChange={() => {
            if (restaure.current) return;
            restaure.current = true;
            const y = memoire[seance.id] ?? 0;
            if (y > 0) defilement.current?.scrollTo({ y, animated: false });
          }}
        >
          {fiche ? (
            <>
              {texteLibreDeFiche(fiche) ? <Text style={styles.texte}>{texteLibreDeFiche(fiche)}</Text> : null}
              {fiche.remarques ? <Text style={[styles.texte, styles.remarque]}>Remarque : {fiche.remarques}</Text> : null}
              {fiche.dateSignature ? (
                <View style={styles.cachet}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.successInk} />
                  <Text style={styles.cachetTexte}>Validée par l&apos;enseignant le {formatCourt(fiche.dateSignature)}</Text>
                </View>
              ) : null}
            </>
          ) : (
            <Text style={[styles.texte, styles.nonDocumentee]}>Séance non documentée.</Text>
          )}
        </ScrollView>
      </View>

      <Text style={styles.numero}>
        {numero} / {total}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  couverture: { backgroundColor: colors.primaryDark, borderRadius: 22, padding: 8, paddingLeft: 4 },
  ombre: { backgroundColor: "#000", borderRadius: 14 },
  feuilleQuiTourne: { transformOrigin: "left center", backfaceVisibility: "hidden" },
  page: { backgroundColor: PAPIER, borderTopRightRadius: 14, borderBottomRightRadius: 14, borderTopLeftRadius: 6, borderBottomLeftRadius: 6, overflow: "hidden" },

  reliure: { position: "absolute", left: 0, top: 0, bottom: 0, width: 26, justifyContent: "space-evenly", alignItems: "center" },
  trou: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.primaryDark, alignItems: "center", justifyContent: "center" },
  anneau: { width: 8, height: 8, borderRadius: 4, backgroundColor: PAPIER },
  margeRouge: { position: "absolute", left: MARGE_GAUCHE - 8, top: 0, bottom: 0, width: 1.5, backgroundColor: MARGE },

  entete: { paddingLeft: MARGE_GAUCHE, paddingRight: 18, paddingTop: 18, paddingBottom: 12 },
  date: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", color: colors.primary },
  ue: { fontFamily: fontFamily.bodyBold, fontSize: 19, color: colors.ink, letterSpacing: -0.3, lineHeight: 24, marginTop: 4 },
  meta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 4 },
  contenus: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },

  zoneLignes: { flex: 1, overflow: "hidden", borderTopWidth: 1.5, borderTopColor: LIGNE },
  ligne: { height: INTERLIGNE, borderBottomWidth: 1, borderBottomColor: LIGNE },
  ecriture: { paddingLeft: MARGE_GAUCHE, paddingRight: 18, paddingBottom: 40 },
  // L'interligne du texte est celui des lignes du papier : chaque ligne d'écriture repose sur une ligne tracée.
  texte: { fontFamily: fontFamily.body, fontSize: 15, lineHeight: INTERLIGNE, color: colors.ink },
  remarque: { fontStyle: "italic", color: colors.warningInk },
  nonDocumentee: { fontStyle: "italic", color: colors.inkMuted },
  cachet: { flexDirection: "row", alignItems: "center", gap: 6, height: INTERLIGNE },
  cachetTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.successInk },
  numero: { position: "absolute", bottom: 10, alignSelf: "center", fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted, backgroundColor: PAPIER, paddingHorizontal: 8 },

  pied: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 16 },
  progression: { flex: 1, alignItems: "center", gap: 8 },
  numeroPage: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.ink },
  sur: { fontFamily: fontFamily.body, color: colors.inkMuted },
  piste: { alignSelf: "stretch", height: 4, borderRadius: 2, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  remplissage: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
});
