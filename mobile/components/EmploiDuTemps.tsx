import { useState } from "react";
import type { Anchor } from "@/components/PopupSheet";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { Apparition } from "@/components/Animations";
import { DetailSeance, GrilleSemaine, OPTIONS_MODE, SelecteurSemaine, type ModeEDT } from "@/components/EmploiDuTempsVues";
import { EmptyState } from "@/components/EmptyState";
import { FiltresEnseignement } from "@/components/FiltresEnseignement";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Segments } from "@/components/Segments";
import { Chargement, PastilleSeance } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { useFiltresEnseignement } from "@/lib/filtresEnseignement";
import { ajouterJours, dateISO, formatCourt, formatJour, libelleRelatif, lundiDe, parseDate } from "@/lib/dates";
import { cycleDuNiveau, libelleSemestreLmd, semestreCourantDuCycle } from "@/lib/lmd";
import { useSession } from "@/lib/session";
import { iconeUE, teinteUE } from "@/lib/subjectVisuals";
import type { Referentiel, SeanceVue } from "@/lib/types";
import { colors, tints } from "@/theme/colors";
import { radius, SCREEN_PADDING, shadowCard } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

/** Le week-end, on montre la semaine suivante (comme l'emploi du temps de l'étudiant). */
function semaineInitiale(aujourdhui: string) {
  const jour = parseDate(aujourdhui).getDay();
  const lundi = lundiDe(aujourdhui);
  return jour === 0 || jour === 6 ? ajouterJours(lundi, 7) : lundi;
}

function indexJourInitial(aujourdhui: string) {
  const index = (parseDate(aujourdhui).getDay() + 6) % 7; // lundi = 0 … dimanche = 6
  return index <= 4 ? index : 0;
}

/** CU2 - Consulter son emploi du temps (grille horaire hebdomadaire) : mise en page timeline de l'étudiant, sur les créneaux de l'enseignant. */
export function EmploiDuTemps() {
  const { profil } = useSession();
  const aujourdhui = dateISO();
  const [semaineDebut, setSemaineDebut] = useState(() => semaineInitiale(aujourdhui));
  const [jourIndex, setJourIndex] = useState(() => indexJourInitial(aujourdhui));
  const [mode, setMode] = useState<ModeEDT>("jour");
  const [detail, setDetail] = useState<{ seance: SeanceVue; ancre: Anchor | undefined } | null>(null);

  const filtres = useFiltresEnseignement();
  const critere = `${filtres.ueId ? `&ueId=${filtres.ueId}` : ""}${filtres.classeId ? `&classeId=${filtres.classeId}` : ""}`;
  const { donnees: seances, erreur, nature, recharger } = useApi<SeanceVue[]>(`seances?du=${semaineDebut}&au=${ajouterJours(semaineDebut, 5)}${critere}`, 20_000);
  const { donnees: referentiel } = useApi<Referentiel>("referentiel");

  if (!profil) return null;

  // CIRAS : le calendrier de semestre diffère entre licences et masters. Un enseignant peut voir des séances
  // des deux cycles à la fois (`semestreCourantId` seul serait donc ambigu, voire faux) - on ne calcule un
  // numéro LMD que lorsqu'une classe précise est filtrée ; sinon, pas de semestre affiché plutôt qu'un
  // numéro potentiellement erroné pour certaines des séances listées.
  const classeFiltree = filtres.classeId ? referentiel?.classes.find((c) => c.id === filtres.classeId) : undefined;
  const semestreDuCycle = classeFiltree && referentiel ? semestreCourantDuCycle(referentiel, cycleDuNiveau(classeFiltree.niveau)) : null;
  const semestre = classeFiltree && semestreDuCycle ? (libelleSemestreLmd(classeFiltree.niveau, semestreDuCycle.ordre) ?? semestreDuCycle.libelle) : undefined;
  const parJour = (iso: string) => (seances ?? []).filter((s) => s.date === iso && s.statut !== "annulee").sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  // Le samedi n'apparaît que s'il porte au moins une séance.
  const nbJours = (seances ?? []).some((s) => s.date === ajouterJours(semaineDebut, 5) && s.statut !== "annulee") ? 6 : 5;
  const jours = Array.from({ length: nbJours }, (_, i) => ajouterJours(semaineDebut, i));
  const jourActif = Math.min(jourIndex, nbJours - 1);
  const dateSelectionnee = jours[jourActif];
  const duJour = (seances ?? []).filter((s) => s.date === dateSelectionnee).sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  const totalSemaine = jours.reduce((n, j) => n + parJour(j).length, 0);
  const semaineCourante = semaineDebut === lundiDe(aujourdhui);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Emploi du temps" subtitle={`${semestre ? `${semestre} · ` : ""}${totalSemaine} séance${totalSemaine > 1 ? "s" : ""} / semaine`} />

        <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!seances} onReessayer={recharger} />

        <View style={styles.mode}>
          <Segments options={OPTIONS_MODE} selected={mode} onSelect={setMode} />
        </View>

        <SelecteurSemaine
          jours={jours}
          jourActif={jourActif}
          aujourdhui={aujourdhui}
          semaineCourante={semaineCourante}
          nbSeances={jours.map((j) => parJour(j).length)}
          afficherJours={mode === "jour"}
          onJour={setJourIndex}
          onSemaine={(delta) => setSemaineDebut(ajouterJours(semaineDebut, 7 * delta))}
          onAujourdhui={() => {
            setSemaineDebut(semaineInitiale(aujourdhui));
            setJourIndex(indexJourInitial(aujourdhui));
          }}
        />

        {/* Sous la carte de la semaine, dont la liste des séances dépend des filtres. */}
        <View style={styles.filtres}>
          <FiltresEnseignement filtres={filtres} remplir />
        </View>

        <Apparition key={mode} decalage={10} duree={360}>
          {mode === "semaine" ? (
            !seances && !erreur ? (
              <Chargement />
            ) : (
              <View style={{ marginTop: 16 }}>
                <GrilleSemaine
                  jours={jours}
                  seances={seances ?? []}
                  aujourdhui={aujourdhui}
                  jourActif={jourActif}
                  surJour={(i) => {
                    setJourIndex(i);
                    setMode("jour");
                  }}
                  surSeance={(seance, ancre) => setDetail({ seance, ancre })}
                />
              </View>
            )
          ) : (
            <>
              {duJour.length > 0 && (
                <View style={styles.titreJour}>
                  <Text style={styles.titreJourTexte}>{libelleRelatif(dateSelectionnee, aujourdhui)}</Text>
                  <Text style={styles.titreJourSous}>
                    {duJour.length} séance{duJour.length > 1 ? "s" : ""}
                    {dateSelectionnee === aujourdhui ? "" : ` · ${formatJour(dateSelectionnee)}`}
                  </Text>
                </View>
              )}
              {!seances && !erreur ? (
                <Chargement />
              ) : duJour.length === 0 ? (
                <View style={styles.empty}>
                  <EmptyState icon="cafe-outline" title="Journée libre" text="Aucune séance prévue ce jour-là." />
                </View>
              ) : (
                <View style={styles.timeline}>
                  {duJour.map((s, i) => {
                    const last = i === duJour.length - 1;
                    const tint = tints[teinteUE(s.ue.code)];
                    const enCours = s.statut === "en_cours";
                    const assureeParAutre = s.enseignant.id !== profil.id;
                    const ouvrable = !assureeParAutre && s.statut !== "annulee";
                    return (
                      <View key={s.id} style={styles.row}>
                        <TimeCol label={s.heureDebut} last={last} active={enCours} />
                        <Pressable
                          disabled={!ouvrable}
                          onPress={() => router.push(`/seance/${s.id}`)}
                          style={({ pressed }) => [styles.card, shadowCard, enCours && styles.cardOngoing, s.statut === "annulee" && { opacity: 0.6 }, pressed && { opacity: 0.94 }]}
                        >
                          <View style={styles.cardTop}>
                            <View style={[styles.subjectIcon, { backgroundColor: tint.bg }]}>
                              <Ionicons name={iconeUE(s.ue.code, s.ue.nom)} size={20} color={tint.fg} />
                            </View>
                            <View style={{ flex: 1 }} />
                            {enCours ? (
                              <View style={styles.livePill}>
                                <View style={styles.liveDot} />
                                <Text style={styles.liveText}>En cours</Text>
                              </View>
                            ) : s.statut !== "prevue" ? (
                              <PastilleSeance statut={s.statut} nonAssuree={s.nonAssuree} />
                            ) : null}
                          </View>
                          <Text style={[styles.cardTitle, s.statut === "annulee" && { textDecorationLine: "line-through" }]}>{s.ue.nom}</Text>
                          {(s.remplacant || s.reporteeVers) && (
                            <Text style={styles.warn}>
                              {s.reporteeVers
                                ? `Reportée au ${formatCourt(s.reporteeVers.date)} à ${s.reporteeVers.heureDebut}`
                                : assureeParAutre
                                  ? `Assurée par ${s.remplacant!.nom}`
                                  : `Vous remplacez ${s.titulaire.nom}`}
                            </Text>
                          )}
                          <View style={styles.metaRow}>
                            <Meta icon="time-outline" text={`${s.heureDebut} - ${s.heureFin}`} />
                            <Meta icon="location-outline" text={`${s.salle.nom}${s.salle.exceptionnelle ? " (exceptionnelle)" : ""}`} />
                          </View>
                          <Meta icon="people-outline" text={`${s.classe.nom} · ${s.nbInscrits} inscrits`} />
                          {enCours && !assureeParAutre && <Button label="Afficher le QR et l'appel" icon="qr-code-outline" onPress={() => router.push(`/seance/${s.id}`)} style={styles.action} />}
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </Apparition>

        <DetailSeance
          seance={detail?.seance ?? null}
          ancre={detail?.ancre}
          onClose={() => setDetail(null)}
          qui={(x) => ({ icone: "people-outline", texte: `${x.classe.nom} · ${x.nbInscrits} inscrits` })}
          action={(x) =>
            x.enseignant.id === profil.id && x.statut !== "annulee"
              ? {
                  libelle: x.statut === "en_cours" ? "Afficher le QR et l'appel" : "Ouvrir la séance",
                  icone: x.statut === "en_cours" ? "qr-code-outline" : "open-outline",
                  onPress: () => {
                    setDetail(null);
                    router.push(`/seance/${x.id}`);
                  },
                }
              : null
          }
        />

        {dateSelectionnee < aujourdhui && duJour.length > 0 && <Text style={styles.hint}>Touchez une séance effectuée pour revoir l&apos;appel.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

function TimeCol({ label, last, active }: { label: string; last: boolean; active?: boolean }) {
  return (
    <View style={styles.timeCol}>
      <Text style={[styles.time, active && { color: colors.primary, fontFamily: fontFamily.bodyBold }]}>{label}</Text>
      <View style={[styles.node, active && styles.nodeActive]} />
      {!last && <View style={styles.connector} />}
    </View>
  );
}

function Meta({ icon, text }: { icon: "time-outline" | "location-outline" | "people-outline"; text: string }) {
  return (
    <View style={styles.meta}>
      <Ionicons name={icon} size={14} color={colors.inkMuted} />
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 12, paddingBottom: 96 },
  mode: { marginBottom: 12 },
  // UE et classe sous la carte de la semaine : de l'air au-dessus, un peu moins en dessous (le titre du jour a le sien).
  filtres: { marginTop: 16, marginBottom: -8 },
  titreJour: { marginTop: 18, marginBottom: -6 },
  titreJourTexte: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3 },
  titreJourSous: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted, marginTop: 2 },
  empty: { marginTop: 20 },
  timeline: { marginTop: 20 },
  row: { flexDirection: "row" },
  timeCol: { width: 58, alignItems: "center" },
  time: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkSecondary, marginBottom: 6 },
  node: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.border, borderWidth: 2, borderColor: colors.paper },
  nodeActive: { backgroundColor: colors.primary, borderColor: colors.primarySoftStrong },
  connector: { width: 2, flex: 1, backgroundColor: colors.border, marginTop: 2 },
  card: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, marginBottom: 16, gap: 6 },
  cardOngoing: { borderWidth: 2, borderColor: colors.primary },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 },
  subjectIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  livePill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primarySoft, borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 5 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  liveText: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5, color: colors.primary },
  cardTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: 16, color: colors.ink },
  warn: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.warningInk },
  metaRow: { flexDirection: "row", gap: 14, flexWrap: "wrap" },
  meta: { flexDirection: "row", alignItems: "center", gap: 5 },
  metaText: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary },
  action: { marginTop: 8, height: 46 },
  hint: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, textAlign: "center", marginTop: 4 },
});
