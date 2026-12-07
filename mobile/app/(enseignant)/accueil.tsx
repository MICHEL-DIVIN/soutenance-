import { useMemo, useState } from "react";
import { NativeScrollEvent, NativeSyntheticEvent, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Apparition, PAS_CASCADE } from "@/components/Animations";
import { EmptyState } from "@/components/EmptyState";
import { HeroCarousel, HERO_ACCENTS, HERO_GRADIENTS, type HeroSlide } from "@/components/HeroCarousel";
import { AssiduiteCoursCard, FichesASignerCard } from "@/components/HomeCardsEnseignant";
import { HomeHeader } from "@/components/HomeHeader";
import { GroupCard, MenuRow } from "@/components/ProfilParts";
import { SeanceLigne } from "@/components/SeanceLigne";
import { SectionHeader } from "@/components/SectionHeader";
import { ClassesGrid, type ClasseResume } from "@/components/ClassesGrid";
import { SqueletteGrille, SqueletteLignes } from "@/components/Squelette";
import { Bandeau } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { classesDe } from "@/lib/classesEnseignant";
import { useAvatar } from "@/lib/avatar";
import { dateHeure, dateISO, formatCourt, libelleRelatif, peutDemarrer } from "@/lib/dates";
import { debutPeriodeTousCycles } from "@/lib/lmd";
import { useDemarrerSeance } from "@/lib/seances";
import { useSession } from "@/lib/session";
import type { FicheVue, MesUE, Notification, Referentiel, SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { ErreurChargement } from "@/components/EtatErreur";

// Illustration détourée (agenda, livres, horloge) : mêmes règles de placement que celles de l'accueil étudiant (bas droite, débordante).
const IMG_AGENDA = require("../../assets/images/hero_enseignant_agenda.png");
const IMG_AGENDA_RATIO = 900 / 530;

const pourcentage = (presents: number, inscrits: number) => (inscrits ? Math.round((presents / inscrits) * 100) : null);

/** Accueil enseignant : la séance du moment (CU23), les fiches à signer (CU7), l'assiduité (CU27), puis les séances du jour (CU20), ses classes (chacune ouvre l'appel du jour et ses UE) et les raccourcis (CU8, CU27). */
export default function AccueilEnseignant() {
  const { profil } = useSession();
  const { uri: photoUri } = useAvatar(profil?.matricule ?? null);
  const aujourdhui = dateISO();
  const [scrolled, setScrolled] = useState(false);
  const [rafraichissement, setRafraichissement] = useState(false);
  const { demarrer, enCours: demarrage, erreur: erreurDemarrage } = useDemarrerSeance();

  const { donnees: seancesDuJour, erreur, nature, recharger: rechargerJour } = useApi<SeanceVue[]>(`seances?du=${aujourdhui}&au=${aujourdhui}`, 20_000);
  const { donnees: fiches, recharger: rechargerFiches } = useApi<FicheVue[]>("fiches?statut=toutes");
  const { donnees: referentiel } = useApi<Referentiel>("referentiel");
  const { donnees: ues, erreur: erreurUes } = useApi<MesUE>("enseignant/ues");
  const { donnees: notifications } = useApi<Notification[]>("notifications");

  // Un enseignant peut assurer des UE de licence ET de master, deux calendriers distincts (voir lib/lmd.ts) :
  // la période « ce semestre » démarre donc au plus tôt des deux, jamais au début d'un seul cycle choisi
  // arbitrairement (qui exclurait à tort les séances de l'autre).
  const debutPeriode = referentiel ? debutPeriodeTousCycles(referentiel) : undefined;
  const { donnees: effectuees, recharger: rechargerEffectuees } = useApi<SeanceVue[]>(debutPeriode ? `seances?du=${debutPeriode}&au=${aujourdhui}&statut=effectuee` : null);

  // Séances réellement animées par l'enseignant (un remplaçant peut avoir pris la place du titulaire).
  const miennes = useMemo(
    () => (effectuees ?? []).filter((s) => s.enseignant.id === profil?.id && s.nbInscrits > 0).sort((a, b) => a.date.localeCompare(b.date) || a.heureDebut.localeCompare(b.heureDebut)),
    [effectuees, profil?.id]
  );
  const taux = pourcentage(
    miennes.reduce((n, s) => n + s.nbPresents, 0),
    miennes.reduce((n, s) => n + s.nbInscrits, 0)
  );
  const recentes = miennes.slice(-8).map((s) => pourcentage(s.nbPresents, s.nbInscrits) ?? 0);

  // Une carte par classe : présence du semestre sur les séances assurées par l'enseignant, séances du jour.
  const mesClasses: ClasseResume[] = useMemo(
    () =>
      classesDe(ues).map((c) => {
        const ici = miennes.filter((s) => s.classe.id === c.id);
        const duJourIci = (seancesDuJour ?? []).filter((s) => s.classe.id === c.id && s.enseignant.id === profil?.id && s.statut !== "annulee" && s.statut !== "reportee");
        return {
          ...c,
          taux: pourcentage(
            ici.reduce((n, s) => n + s.nbPresents, 0),
            ici.reduce((n, s) => n + s.nbInscrits, 0)
          ),
          aujourdhui: duJourIci.length,
          appelEnCours: duJourIci.some((s) => s.statut === "en_cours"),
        };
      }),
    [ues, miennes, seancesDuJour, profil?.id]
  );

  const nonLues = (notifications ?? []).filter((n) => !n.lue).length;
  const aSigner = (fiches ?? []).filter((f) => f.statutSignature === "en_attente");
  const maintenant = new Date();
  const duJour = [...(seancesDuJour ?? [])].sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  const mesSeancesDuJour = duJour.filter((s) => s.enseignant.id === profil?.id);
  const enCours = mesSeancesDuJour.find((s) => s.statut === "en_cours");
  const prochaine = mesSeancesDuJour.find((s) => s.statut === "prevue" && dateHeure(s.date, s.heureFin) > maintenant);
  const cible = enCours ?? prochaine;

  if (!profil) return null;

  const rafraichir = async () => {
    setRafraichissement(true);
    await Promise.all([rechargerJour(), rechargerFiches(), rechargerEffectuees()]);
    setRafraichissement(false);
  };

  const heroSlides: HeroSlide[] = [];
  if (cible) {
    const ongoing = cible.statut === "en_cours";
    const demarrable = peutDemarrer(cible, maintenant);
    heroSlides.push({
      id: "seance",
      // La salle passe dans le surtitre (pleine largeur) : le sous-titre, borné par l'illustration, n'a plus à la porter.
      kicker: ongoing ? `En cours · ${cible.heureDebut}–${cible.heureFin} · ${cible.salle.nom}` : `Aujourd'hui · ${cible.heureDebut} · ${cible.salle.nom}`,
      title: cible.ue.nom,
      subtitle: cible.classe.nom,
      live: ongoing,
      ctaLabel: ongoing ? "QR et appel" : demarrable ? "Lancer l'appel" : "Emploi du temps",
      onPress: ongoing || demarrable ? () => router.push(`/seance/${cible.id}`) : () => router.push("/(enseignant)/emploi-du-temps"),
      image: IMG_AGENDA,
      imageRatio: IMG_AGENDA_RATIO,
      imageWidth: 0.52,
      imageChevauchement: 0.08,
      imageDebord: 8,
      gradient: HERO_GRADIENTS.brand,
      accent: HERO_ACCENTS.brand,
    });
  } else {
    heroSlides.push({
      id: "seance",
      kicker: "Aujourd'hui",
      title: mesSeancesDuJour.length > 0 ? "Plus de séance à venir aujourd'hui" : "Aucun cours aujourd'hui",
      subtitle: "Consultez votre emploi du temps",
      ctaLabel: "Emploi du temps",
      onPress: () => router.push("/(enseignant)/emploi-du-temps"),
      image: IMG_AGENDA,
      imageRatio: IMG_AGENDA_RATIO,
      imageWidth: 0.52,
      imageChevauchement: 0.08,
      imageDebord: 8,
      gradient: HERO_GRADIENTS.brand,
      accent: HERO_ACCENTS.brand,
    });
  }
  heroSlides.push({
    id: "fiches",
    accent: colors.primary,
    content: (
      <FichesASignerCard
        nombre={aSigner.length}
        items={aSigner.slice(0, 1).map((f) => ({ ue: f.seance.ue.code, quand: libelleRelatif(f.seance.date, aujourdhui) }))}
        onPress={() => router.push("/(enseignant)/fiches")}
      />
    ),
  });
  heroSlides.push({
    id: "assiduite",
    accent: colors.success,
    content: <AssiduiteCoursCard semestre="ce semestre" taux={taux} seances={miennes.length} recentes={recentes} onPress={() => router.push("/assiduite")} />,
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <HomeHeader
        nom={profil.nom}
        prenom={profil.prenom}
        classe="Enseignant"
        photoUri={photoUri}
        unreadCount={nonLues}
        scrolled={scrolled}
        onPressAvatar={() => router.push("/(enseignant)/profil")}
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
        <ErreurChargement compact erreur={erreur} nature={nature} aDesDonnees={!!seancesDuJour} onReessayer={rechargerJour} />
        {erreurDemarrage && <Bandeau texte={erreurDemarrage} />}
        <Apparition>
          <View style={styles.hero}>
            <HeroCarousel slides={heroSlides} />
          </View>
        </Apparition>

        <Apparition delai={PAS_CASCADE * 2} style={styles.section}>
          <SectionHeader title={`Séances du jour · ${formatCourt(aujourdhui)}`} onAction={() => router.push("/(enseignant)/seances")} />
          {seancesDuJour === null && !erreur ? (
            <SqueletteLignes lignes={2} />
          ) : duJour.length === 0 ? (
            <EmptyState icon="cafe-outline" title="Journée libre" text="Aucune séance prévue aujourd'hui." />
          ) : (
            <View style={{ gap: 12 }}>
              {duJour.map((s) => (
                <SeanceLigne key={s.id} seance={s} moi={profil.id} onOuvrir={(x) => router.push(`/seance/${x.id}`)} onDemarrer={demarrer} demarrageEnCours={demarrage === s.id} />
              ))}
            </View>
          )}
        </Apparition>

        <Apparition delai={PAS_CASCADE * 3} style={styles.section}>
          <SectionHeader title="Mes classes" onAction={mesClasses.length > 0 ? () => router.push("/(enseignant)/seances") : undefined} />
          {ues === null && !erreurUes ? (
            <SqueletteGrille cellules={2} />
          ) : mesClasses.length === 0 ? (
            <EmptyState icon="people-outline" title="Aucune classe pour l'instant" text="Vos classes apparaissent ici dès qu'un créneau publié vous est affecté." />
          ) : (
            <ClassesGrid classes={mesClasses} onPress={(c) => router.push({ pathname: "/classe/[id]", params: { id: c.id } })} />
          )}
        </Apparition>

        <Apparition delai={PAS_CASCADE * 4} style={styles.section}>
          <SectionHeader title="Mon suivi" />
          <GroupCard>
            <MenuRow icon="trending-up-outline" label="Progression des programmes" onPress={() => router.push("/progression")} />
            <MenuRow icon="clipboard-outline" label="Assiduité de mes cours" onPress={() => router.push("/assiduite")} />
            <MenuRow icon="create-outline" label="Fiches de cours" badge={aSigner.length > 0 ? String(aSigner.length) : undefined} onPress={() => router.push("/(enseignant)/fiches")} last />
          </GroupCard>
        </Apparition>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 4, paddingBottom: 96 },
  hero: { marginTop: 8 },
  section: { marginTop: 24 },
});
