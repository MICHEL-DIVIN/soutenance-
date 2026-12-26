import { useMemo, useState } from "react";
import { NativeScrollEvent, NativeSyntheticEvent, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Apparition, PAS_CASCADE } from "@/components/Animations";
import { ProgrammeDuJour } from "@/components/ProgrammeDuJour";
import { HeroCarousel, HERO_ACCENTS, HERO_GRADIENTS, type HeroSlide } from "@/components/HeroCarousel";
import { AttendanceRailCard, JustifyFrameCard, type RailStatus } from "@/components/HomeCards";
import { HomeHeader } from "@/components/HomeHeader";
import { AttendanceList, libelleStatut } from "@/components/AttendanceRow";
import { SubjectGrid, type UERate } from "@/components/SubjectGrid";
import { EmptyState } from "@/components/EmptyState";
import { Segments } from "@/components/Segments";
import { SearchBar } from "@/components/SearchBar";
import { SectionHeader } from "@/components/SectionHeader";
import { SqueletteGrille, SqueletteLignes } from "@/components/Squelette";
import { Carte } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { useAvatar } from "@/lib/avatar";
import { dateHeure, dateISO, formatCourt, libelleRelatif, nomJour } from "@/lib/dates";
import { libelleSemestre, semestreCourantDeClasse, semestresDeClasse } from "@/lib/lmd";
import { useSession } from "@/lib/session";
import type { Notification, PresenceEtudiantVue, Referentiel, SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

const IMG_BOOKS = require("../../assets/images/hero_student_laptop.png");
const IMG_BOOKS_RATIO = 900 / 627;

const RAIL_MAP: Record<PresenceEtudiantVue["statut"], RailStatus> = { present: "present", absent: "absent", absent_justifie: "justifie" };
const justifiable = (p: PresenceEtudiantVue) => p.statut === "absent" && (p.statutValidationJustificatif === null || p.statutValidationJustificatif === "refuse") && (p.depotsRestants ?? 1) > 0 && (!p.justifiableJusquau || new Date(p.justifiableJusquau).getTime() > Date.now());

function normaliser(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export default function AccueilEtudiant() {
  const { profil } = useSession();
  // La photo choisie dans Profil (locale à l'appareil) s'affiche aussi dans l'en-tête de l'accueil.
  const { uri: photoUri } = useAvatar(profil?.matricule ?? null);
  const aujourdhui = dateISO();
  const [scrolled, setScrolled] = useState(false);
  const [rafraichissement, setRafraichissement] = useState(false);
  const [query, setQuery] = useState("");
  // Semestre choisi dans « Mes matières » ; sans choix, le semestre en cours.
  const [semestreChoisi, setSemestreChoisi] = useState<string | null>(null);
  const [heroIndex, setHeroIndex] = useState(0);

  const { donnees: seances, erreur, nature, recharger: rechargerSeances } = useApi<SeanceVue[]>(`seances?du=${aujourdhui}&au=${aujourdhui}`, 20_000);
  const { donnees: presences, erreur: erreurPresences, nature: naturePresences, recharger: rechargerPresences } = useApi<PresenceEtudiantVue[]>("presences/moi");
  const { donnees: notifications } = useApi<Notification[]>("notifications");
  const { donnees: referentiel } = useApi<Referentiel>("referentiel");
  const { donnees: aRediger } = useApi<SeanceVue[]>(profil?.estDelegue ? "delegue/seances" : null);

  // Tant que les présences n'ont pas répondu (et sans erreur), on affiche des emplacements, pas « Aucune séance ».
  const chargementPresences = presences === null && !erreurPresences;

  const classeInfo = referentiel?.classes.find((c) => c.id === profil?.classeId);
  const classe = classeInfo?.nom;
  // Semestre en cours du niveau de la classe (S1 à S10), daté dans l'année courante : voir lib/lmd.ts.
  const semestreActuel = referentiel ? semestreCourantDeClasse(referentiel, profil?.classeId) : null;
  const semestreLibelle = semestreActuel ? libelleSemestre(semestreActuel) : "ce semestre";

  const semestres = referentiel ? semestresDeClasse(referentiel, profil?.classeId) : [];
  const semestreMatieres = semestres.find((s) => s.id === semestreChoisi) ?? semestreActuel;

  // La carte d'assiduité et « Dernières séances » portent sur le semestre en cours, « Mes matières » sur le semestre choisi ;
  // la recherche, elle, porte sur tout l'historique (comme sur l'ancien accueil).
  const presencesPeriode = useMemo(
    () => (semestreActuel ? (presences ?? []).filter((p) => p.seance.date >= semestreActuel.dateDebut && p.seance.date <= semestreActuel.dateFin) : presences ?? []),
    [presences, semestreActuel]
  );

  const subjectRates: UERate[] = useMemo(() => {
    const parUE = new Map<string, { ue: { code: string; nom: string }; presents: number; total: number }>();
    // Toutes les matières du semestre, même sans séance (taux « - ») : l'ECUE se déroule dans le semestre de son UE (RG3).
    const unites = new Set((referentiel?.unites ?? []).filter((u) => u.semestreId === semestreMatieres?.semestreId).map((u) => u.id));
    for (const e of referentiel?.ues ?? []) if (unites.has(e.uniteId)) parUE.set(e.code, { ue: { code: e.code, nom: e.nom }, presents: 0, total: 0 });
    const duSemestre = (presences ?? []).filter((p) => !semestreMatieres || (p.seance.date >= semestreMatieres.dateDebut && p.seance.date <= semestreMatieres.dateFin));
    for (const p of duSemestre) {
      const cle = p.seance.ue.code;
      const cur = parUE.get(cle) ?? { ue: p.seance.ue, presents: 0, total: 0 };
      cur.total++;
      if (p.statut === "present") cur.presents++;
      parUE.set(cle, cur);
    }
    return [...parUE.values()].map((v) => ({ ue: v.ue, rate: v.total ? Math.round((v.presents / v.total) * 100) : null }));
  }, [presences, referentiel, semestreMatieres]);

  const total = presencesPeriode.length;
  const presents = presencesPeriode.filter((p) => p.statut === "present").length;
  const taux = total ? Math.round((presents / total) * 100) : null;
  const recentStatuses = presencesPeriode.slice(0, 8).reverse().map((p) => RAIL_MAP[p.statut]);
  const nonLues = (notifications ?? []).filter((n) => !n.lue).length;
  const aJustifierListe = (presences ?? []).filter(justifiable);
  const fichesAFaire = (aRediger ?? []).filter((s) => !s.fiche || s.fiche.statut === "conteste").length;

  const maintenant = new Date();
  const enCours = seances?.find((s) => s.statut === "en_cours");
  const prochaine = seances?.find((s) => s.statut === "prevue" && dateHeure(s.date, s.heureFin) > maintenant);
  const cible = enCours ?? prochaine;
  const dejaScanne = cible ? (presences ?? []).some((p) => p.seance.id === cible.id && p.statut === "present") : false;

  const q = normaliser(query.trim());
  const searching = q.length > 0;
  const resultats = searching
    ? (presences ?? []).filter((p) =>
        [p.seance.ue.nom, p.seance.ue.code, p.seance.enseignant.nom, p.seance.salle?.nom ?? "Salle à définir", formatCourt(p.seance.date), libelleRelatif(p.seance.date, aujourdhui), nomJour(p.seance.date), libelleStatut(p)].some(
          (champ) => normaliser(champ).includes(q)
        )
      )
    : [];
  const recentes = presencesPeriode.slice(0, 5);

  if (!profil) return null;

  const rafraichir = async () => {
    setRafraichissement(true);
    await Promise.all([rechargerSeances(), rechargerPresences()]);
    setRafraichissement(false);
  };

  const heroSlides: HeroSlide[] = [];
  if (cible) {
    const ongoing = cible.statut === "en_cours";
    heroSlides.push({
      id: "seance",
      kicker: ongoing ? `Séance en cours · ${cible.heureDebut}–${cible.heureFin}` : `Aujourd'hui · ${cible.heureDebut}`,
      title: cible.ue.nom,
      subtitle: `${cible.salle?.nom ?? "Salle à définir"} - ${cible.enseignant.nom}`,
      live: ongoing,
      ctaLabel: ongoing ? (dejaScanne ? "Présence envoyée" : "Scanner mon code") : "Emploi du temps",
      ctaIcon: ongoing && dejaScanne ? "checkmark-circle" : undefined,
      onPress: ongoing ? () => router.push(dejaScanne ? "/(etudiant)/presences" : "/(etudiant)/scanner") : () => router.push("/(etudiant)/emploi-du-temps"),
      image: IMG_BOOKS,
      imageRatio: IMG_BOOKS_RATIO,
      gradient: HERO_GRADIENTS.brand,
      accent: HERO_ACCENTS.brand,
    });
  } else {
    heroSlides.push({
      id: "seance",
      kicker: "Aujourd'hui",
      title: "Aucun cours aujourd'hui",
      subtitle: "Consultez votre emploi du temps",
      ctaLabel: "Emploi du temps",
      onPress: () => router.push("/(etudiant)/emploi-du-temps"),
      image: IMG_BOOKS,
      imageRatio: IMG_BOOKS_RATIO,
      gradient: HERO_GRADIENTS.brand,
      accent: HERO_ACCENTS.brand,
    });
  }
  heroSlides.push({
    id: "assiduite",
    accent: colors.success,
    content: (
      <AttendanceRailCard semester={semestreLibelle} rate={taux} sessions={total} recent={recentStatuses} onPress={() => router.push("/(etudiant)/presences")} />
    ),
  });
  heroSlides.push({
    id: "justifier",
    accent: colors.primary,
    content: (
      <JustifyFrameCard
        count={aJustifierListe.length}
        items={aJustifierListe.slice(0, 1).map((p) => ({ subject: p.seance.ue.nom, when: libelleRelatif(p.seance.date, aujourdhui) }))}
        onPress={() => router.push("/(etudiant)/presences")}
      />
    ),
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <HomeHeader
        nom={profil.nom}
        prenom={profil.prenom}
        classe={classe}
        photoUri={photoUri}
        unreadCount={nonLues}
        scrolled={scrolled}
        onPressAvatar={() => router.push("/(etudiant)/profil")}
        onPressNotif={() => router.push("/notifications")}
      />
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
          const y = e.nativeEvent.contentOffset.y > 0;
          if (y !== scrolled) setScrolled(y);
        }}
        refreshControl={<RefreshControl refreshing={rafraichissement} onRefresh={rafraichir} tintColor={colors.primary} />}
      >
        {erreur ? (
          <ErreurChargement compact erreur={erreur} nature={nature} aDesDonnees={!!seances} onReessayer={rechargerSeances} />
        ) : (
          <ErreurChargement compact erreur={erreurPresences} nature={naturePresences} aDesDonnees={!!presences} onReessayer={rechargerPresences} />
        )}
        <Apparition>
          <View style={styles.hero}>
            <HeroCarousel slides={heroSlides} onActiveChange={setHeroIndex} />
          </View>
        </Apparition>

        <Apparition delai={PAS_CASCADE * 2} style={styles.section}>
          <SearchBar value={query} onChangeText={setQuery} accent={heroIndex === 1 ? colors.success : colors.primary} />
        </Apparition>

        {searching ? (
          <View style={styles.section}>
            <SectionHeader title="Résultats" />
            {resultats.length === 0 ? (
              <EmptyState icon="search-outline" title="Aucun résultat" text="Essayez un nom de matière, d'enseignant, une salle ou une date (ex. « 12 sept. »)." />
            ) : (
              <>
                <Text style={styles.resultCount}>
                  {resultats.length} séance{resultats.length > 1 ? "s" : ""} dans votre historique
                </Text>
                <AttendanceList entries={resultats.slice(0, 20)} aujourdhui={aujourdhui} onPressEntry={() => router.push("/(etudiant)/presences")} />
              </>
            )}
          </View>
        ) : (
          <>
            {(seances === null ? !erreur : seances.length > 0) && (
              <Apparition delai={PAS_CASCADE * 3} style={styles.section}>
                <SectionHeader title="Aujourd'hui" actionLabel="Emploi du temps" onAction={() => router.push("/(etudiant)/emploi-du-temps")} />
                {seances === null ? <SqueletteLignes lignes={2} /> : <ProgrammeDuJour seances={seances} />}
              </Apparition>
            )}

            <Apparition delai={PAS_CASCADE * 4} style={styles.section}>
              <SectionHeader title="Mes matières" onAction={subjectRates.length > 0 ? () => router.push("/(etudiant)/presences") : undefined} />
              {semestres.length > 1 && semestreMatieres && (
                <View style={styles.semestres}>
                  <Segments
                    options={semestres.map((s) => ({ value: s.id, label: s.dateDebut <= aujourdhui && aujourdhui <= s.dateFin ? `${libelleSemestre(s)} · en cours` : libelleSemestre(s) }))}
                    selected={semestreMatieres.id}
                    onSelect={setSemestreChoisi}
                  />
                </View>
              )}
              {chargementPresences ? (
                <SqueletteGrille />
              ) : subjectRates.length === 0 ? (
                <EmptyState
                  icon="book-outline"
                  title={semestreMatieres ? `Aucune matière au ${libelleSemestre(semestreMatieres)}` : "Aucune séance sur ce semestre"}
                  text={semestreMatieres && semestreMatieres.dateDebut > aujourdhui ? `Ce semestre commence le ${formatCourt(semestreMatieres.dateDebut)}` : undefined}
                />
              ) : (
                <SubjectGrid items={subjectRates} legende="Pourcentage : taux de présence du semestre choisi. Touchez une matière pour le détail." onPress={(ue) => router.push({ pathname: "/(etudiant)/presences", params: { ue: ue.code } })} />
              )}
            </Apparition>

            <Apparition delai={PAS_CASCADE * 5} style={styles.section}>
              <SectionHeader title="Dernières séances" onAction={recentes.length > 0 ? () => router.push("/(etudiant)/presences") : undefined} />
              {chargementPresences ? (
                <SqueletteLignes />
              ) : recentes.length === 0 ? (
                <EmptyState icon="time-outline" title="Aucune séance passée sur cette période" text="Vos présences apparaîtront ici au fil des séances." />
              ) : (
                <AttendanceList entries={recentes} aujourdhui={aujourdhui} onPressEntry={() => router.push("/(etudiant)/presences")} />
              )}
            </Apparition>
          </>
        )}

        {profil.estDelegue && (
          <Apparition delai={PAS_CASCADE * 6} style={styles.section}>
            <SectionHeader title="Délégué de classe" />
            <Carte onPress={() => router.push("/fiches-de-cours")} style={styles.delegue}>
              <View style={[styles.delegueIcone, fichesAFaire > 0 && { backgroundColor: colors.warningSoft }]}>
                <Ionicons name="create-outline" size={22} color={fichesAFaire > 0 ? colors.warningInk : colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.delegueTitre}>Fiches de cours</Text>
                <Text style={styles.delegueTexte}>{fichesAFaire > 0 ? `${fichesAFaire} fiche${fichesAFaire > 1 ? "s" : ""} à rédiger ou corriger` : "Aucune fiche en attente"}</Text>
              </View>
              {fichesAFaire > 0 && (
                <View style={styles.delegueBadge}>
                  <Text style={styles.delegueBadgeTexte}>{fichesAFaire}</Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
            </Carte>
          </Apparition>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 4, paddingBottom: 96 },
  hero: { marginTop: 8 },
  section: { marginTop: 24 },
  semestres: { marginBottom: 14 },
  resultCount: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted, marginBottom: 10 },
  delegue: { flexDirection: "row", alignItems: "center", gap: 14 },
  delegueIcone: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  delegueTitre: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink },
  delegueTexte: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted, marginTop: 2 },
  delegueBadge: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: colors.warning, alignItems: "center", justifyContent: "center" },
  delegueBadgeTexte: { fontFamily: fontFamily.bodyBold, fontSize: 12, color: colors.white },
});
