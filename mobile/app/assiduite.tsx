import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Avatar } from "@/components/Avatar";
import { ChevronDepliant } from "@/components/ChevronDepliant";
import { BoutonExport } from "@/components/BoutonExport";
import { AnneauProgression, CarteHero, ChiffreHero, heroStyles, RangeeChiffres, VerdictHero } from "@/components/CarteHero";
import { EmptyState } from "@/components/EmptyState";
import { FiltresEnseignement } from "@/components/FiltresEnseignement";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SearchBar } from "@/components/SearchBar";
import { Segments } from "@/components/Segments";
import { Bandeau, Chargement, Ecran, PastilleJustificatif, PastillePresence } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { animerDepliage } from "@/lib/depliage";
import { useFiltresEnseignement } from "@/lib/filtresEnseignement";
import { ajouterJours, dateISO, formatCourt, formatJour } from "@/lib/dates";
import type { AssiduiteCours } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardRaised } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

/** Sous ce taux, un étudiant est signalé comme à surveiller (décrochage). */
const SEUIL_DECROCHAGE = 75;

type Vue = "etudiants" | "seances";
type Periode = "semestre" | "30j" | "7j";
type Etudiant = AssiduiteCours["etudiants"][number];

// Court : le surtitre de la carte d'en-tête tient sur une seule ligne à côté de l'anneau.
const LIBELLE_PERIODE: Record<Periode, string> = { semestre: "Ce semestre", "30j": "30 jours", "7j": "7 jours" };

const sansAccent = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

function couleurTaux(taux: number) {
  if (taux < SEUIL_DECROCHAGE) return colors.danger;
  if (taux < 90) return colors.warning;
  return colors.success;
}

/** Le pourcentage reste en encre tant que tout va bien : la couleur ne signale que le décrochage (attention par exception). */
const couleurNombre = (taux: number) => (taux < SEUIL_DECROCHAGE ? colors.danger : colors.ink);

/** Jauge horizontale : remplissage proportionnel, couleur selon le seuil. */
function Jauge({ valeur, couleur }: { valeur: number; couleur: string }) {
  return (
    <View style={styles.piste}>
      <View style={[styles.jauge, { width: `${Math.max(0, Math.min(valeur, 100))}%`, backgroundColor: couleur }]} />
    </View>
  );
}

const POINT_RAIL = { present: colors.success, absent: colors.danger, absent_justifie: colors.violet } as const;

/** Rail des dernières séances d'un étudiant : un point par séance (présent, absent, justifié), comme sur l'accueil étudiant. */
function Rail({ e, seances }: { e: Etudiant; seances: AssiduiteCours["seances"] }) {
  return (
    <View style={styles.rail}>
      {seances.slice(-8).map((s) => {
        const c = e.cellules[s.id];
        return <View key={s.id} style={[styles.railPoint, c ? { backgroundColor: POINT_RAIL[c.statut] } : styles.railVide]} />;
      })}
    </View>
  );
}

const HAUTEUR_BARRES = 56;

/** Mini-graphique de la carte d'en-tête : une pilule par séance sur sa piste (le taux est la part remplie), une touche ouvre l'appel. */
function BarresSeances({ seances }: { seances: AssiduiteCours["seances"] }) {
  const liste = seances.slice(-10);
  return (
    <View style={styles.barres}>
      {liste.map((s) => {
        const taux = s.nbInscrits ? Math.round((s.nbPresents / s.nbInscrits) * 100) : 100;
        // Ardoise tant que la séance est bonne ; la couleur n'apparaît que pour une séance en dessous de 80 %.
        const couleur = taux >= 80 ? "#334155" : taux >= 60 ? colors.warning : colors.danger;
        return (
          <Pressable key={s.id} onPress={() => router.push(`/seance/${s.id}`)} accessibilityRole="button" accessibilityLabel={`${formatCourt(s.date)}, ${taux} % de présence`} style={styles.barreCol}>
            <View style={styles.barrePiste}>
              <View style={[styles.barre, { height: Math.max(6, (taux / 100) * HAUTEUR_BARRES), backgroundColor: couleur }]} />
            </View>
            <Text style={styles.barreValeur}>{taux}</Text>
            <Text style={styles.barreDate} numberOfLines={1}>
              {liste.length > 6 ? formatCourt(s.date).split(" ")[0] : formatCourt(s.date)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function LigneEtudiant({ e, seances }: { e: Etudiant; seances: AssiduiteCours["seances"] }) {
  const [ouvert, setOuvert] = useState(false);
  const cellules = seances.map((s) => ({ s, c: e.cellules[s.id] })).filter((x) => x.c);
  const absences = cellules.filter((x) => x.c!.statut === "absent").length;
  const justifiees = cellules.filter((x) => x.c!.statut === "absent_justifie").length;
  const couleur = couleurTaux(e.taux);

  return (
    <View style={styles.etudiant}>
      <Pressable onPress={() => {
          animerDepliage();
          setOuvert(!ouvert);
        }}
        accessibilityRole="button" accessibilityState={{ expanded: ouvert }} style={({ pressed }) => pressed && { opacity: 0.85 }}>
        <View style={styles.etudiantHaut}>
          <Avatar name={`${e.prenom} ${e.nom}`} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={styles.nom} numberOfLines={1}>
              {e.nom} {e.prenom}
            </Text>
            <Text style={styles.matricule}>{e.matricule}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[styles.taux, { color: couleurNombre(e.taux) }]}>{e.taux}%</Text>
            <ChevronDepliant ouvert={ouvert} size={16} color={colors.inkMuted} />
          </View>
        </View>
        <Jauge valeur={e.taux} couleur={couleur} />
        <View style={styles.pied}>
          <Text style={[styles.compteurs, { marginTop: 0 }]}>
            {absences === 0 && justifiees === 0 ? "Aucune absence" : [absences > 0 && `${absences} absence${absences > 1 ? "s" : ""}`, justifiees > 0 && `${justifiees} justifiée${justifiees > 1 ? "s" : ""}`].filter(Boolean).join(" · ")}
          </Text>
          <Rail e={e} seances={seances} />
        </View>
      </Pressable>

      {ouvert && (
        <View style={styles.detail}>
          {[...seances].reverse().map((s) => {
            const c = e.cellules[s.id];
            return (
              <View key={s.id} style={styles.detailLigne}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailDate}>{formatJour(s.date)}</Text>
                  <Text style={styles.detailMeta}>
                    {s.ue.code} · {s.heureDebut}
                    {c?.mode === "manuel" ? ` · saisie manuelle${c.sansTelephone ? " · sans téléphone" : ""}` : ""}
                  </Text>
                  {c?.justificatif && (
                    <View style={{ marginTop: 4 }}>
                      <PastilleJustificatif statut={c.justificatif} />
                    </View>
                  )}
                </View>
                {c ? <PastillePresence statut={c.statut} /> : <Text style={styles.detailMeta}>Non concerné</Text>}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** CU27 - Assiduité nominative des séances assurées, en lecture seule ; exportable en CSV (CU29). */
export default function AssiduiteScreen() {
  const { ueId: ueDemandee, classeId: classeDemandee } = useLocalSearchParams<{ ueId?: string; classeId?: string }>();
  const filtres = useFiltresEnseignement({ ueInitiale: ueDemandee ?? "", classeInitiale: classeDemandee ?? "" });
  const { ueId, classeId } = filtres;
  const [periode, setPeriode] = useState<Periode>("semestre");
  const [vue, setVue] = useState<Vue>("etudiants");
  const [recherche, setRecherche] = useState("");
  const [erreurExport, setErreurExport] = useState<string | null>(null);

  // Le semestre courant est la période par défaut de l'API ; les deux autres bornent explicitement.
  const aujourdhui = dateISO();
  const du = periode === "30j" ? ajouterJours(aujourdhui, -30) : periode === "7j" ? ajouterJours(aujourdhui, -7) : "";
  const parametres = { ueId, classeId, du, au: du ? aujourdhui : "" };
  const requete = Object.entries(parametres)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const { donnees, erreur, nature, recharger } = useApi<AssiduiteCours>(`assiduite-cours${requete ? `?${requete}` : ""}`);

  const seances = donnees?.seances ?? [];
  const etudiants = donnees?.etudiants ?? [];
  const presents = seances.reduce((n, s) => n + s.nbPresents, 0);
  const inscrits = seances.reduce((n, s) => n + s.nbInscrits, 0);
  const tauxMoyen = inscrits ? Math.round((presents / inscrits) * 100) : null;
  const aSurveiller = etudiants.filter((e) => e.taux < SEUIL_DECROCHAGE);
  const cellulesTotales = etudiants.flatMap((e) => Object.values(e.cellules)).filter((c) => c !== null);
  const totaux = { presences: cellulesTotales.filter((c) => c!.statut === "present").length, absences: cellulesTotales.filter((c) => c!.statut !== "present").length };

  const q = sansAccent(recherche.trim());
  const trouves = etudiants
    .filter((e) => !q || sansAccent(`${e.nom} ${e.prenom} ${e.matricule}`).includes(q))
    .sort((a, b) => a.taux - b.taux || `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`));
  const surveillesTrouves = trouves.filter((e) => e.taux < SEUIL_DECROCHAGE);
  const autresTrouves = trouves.filter((e) => e.taux >= SEUIL_DECROCHAGE);

  return (
    <Ecran bas={40}>
      <ScreenHeader
        back
        title="Assiduité"
        subtitle="De mes cours · lecture seule"
        right={seances.length > 0 ? <BoutonExport parametres={parametres} onErreur={setErreurExport} /> : undefined}
      />
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!donnees} onReessayer={recharger} />
      {erreurExport && <Bandeau texte={erreurExport} ton="warning" />}

      {/* La période pilote la carte de synthèse, les filtres et les listes : elle est donc en tête. */}
      <View style={styles.periode}>
        <Segments
          options={[
            { value: "semestre", label: LIBELLE_PERIODE.semestre },
            { value: "30j", label: LIBELLE_PERIODE["30j"] },
            { value: "7j", label: LIBELLE_PERIODE["7j"] },
          ]}
          selected={periode}
          onSelect={setPeriode}
        />
      </View>

      {!donnees && !erreur && <Chargement />}
      {donnees && seances.length > 0 && (
          <CarteHero>
            <View style={heroStyles.rangee}>
              <AnneauProgression valeur={tauxMoyen} couleur={tauxMoyen === null ? colors.inkMuted : couleurTaux(tauxMoyen)} />
              <View style={{ flex: 1 }}>
                <Text style={heroStyles.surtitre}>Assiduité · {LIBELLE_PERIODE[periode]}</Text>
                <VerdictHero texte={tauxMoyen === null ? "Pas encore de séance" : tauxMoyen >= 95 ? "Excellent" : tauxMoyen >= 80 ? "Bon rythme" : "À surveiller"} couleur={tauxMoyen === null ? colors.inkMuted : couleurTaux(tauxMoyen)} />
                <Text style={heroStyles.note}>
                  {seances.length} séance{seances.length > 1 ? "s" : ""} · {etudiants.length} étudiant{etudiants.length > 1 ? "s" : ""}
                </Text>
              </View>
            </View>
            <Text style={[heroStyles.surtitre, { marginTop: 22 }]}>Présence par séance</Text>
            <BarresSeances seances={seances} />
            <RangeeChiffres>
              <ChiffreHero valeur={String(totaux.presences)} libelle="présences" />
              <ChiffreHero valeur={String(totaux.absences)} libelle="absences" />
              <ChiffreHero valeur={String(aSurveiller.length)} libelle={`sous ${SEUIL_DECROCHAGE} %`} />
            </RangeeChiffres>
          </CarteHero>
      )}

      {/* UE et classe : deux champs de même largeur sur toute la rangée. Ils restent là même quand aucune séance ne
          correspond, pour pouvoir les défaire. */}
      <View style={styles.sousCarte}>
        <FiltresEnseignement filtres={filtres} remplir />
      </View>

      {donnees && seances.length === 0 && (
        <EmptyState icon="clipboard-outline" title="Aucune séance effectuée" text={periode === "semestre" ? "L'historique apparaît dès qu'une séance est clôturée." : "Essayez une période plus large."} />
      )}

      {donnees && seances.length > 0 && (
        <>
          <View style={{ marginBottom: 14 }}>
            <Segments
              options={[
                { value: "etudiants", label: `Par étudiant (${etudiants.length})` },
                { value: "seances", label: `Par séance (${seances.length})` },
              ]}
              selected={vue}
              onSelect={setVue}
            />
          </View>

          {vue === "etudiants" ? (
            <>
              <SearchBar value={recherche} onChangeText={setRecherche} placeholder="Nom ou matricule…" />
              {trouves.length === 0 && (
                <View style={{ marginTop: 14 }}>
                  <EmptyState icon="search-outline" title="Aucun étudiant trouvé" />
                </View>
              )}
              {surveillesTrouves.length > 0 && (
                <>
                  <Text style={styles.groupe}>À surveiller · moins de {SEUIL_DECROCHAGE} %</Text>
                  <View style={{ gap: 10 }}>
                    {surveillesTrouves.map((e) => (
                      <LigneEtudiant key={e.id} e={e} seances={seances} />
                    ))}
                  </View>
                </>
              )}
              {autresTrouves.length > 0 && (
                <>
                  <Text style={styles.groupe}>{surveillesTrouves.length > 0 ? "Autres étudiants" : "Étudiants"}</Text>
                  <View style={{ gap: 10 }}>
                    {autresTrouves.map((e) => (
                      <LigneEtudiant key={e.id} e={e} seances={seances} />
                    ))}
                  </View>
                </>
              )}
              <Text style={styles.legende}>Touchez un étudiant pour voir sa présence séance par séance.</Text>
            </>
          ) : (
            <View style={{ gap: 10 }}>
              {[...seances].reverse().map((s) => {
                const taux = s.nbInscrits ? Math.round((s.nbPresents / s.nbInscrits) * 100) : 100;
                return (
                  <Pressable key={s.id} onPress={() => router.push(`/seance/${s.id}`)} accessibilityRole="button" style={({ pressed }) => [styles.seance, pressed && { opacity: 0.9 }]}>
                    <View style={styles.seanceHaut}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.nom} numberOfLines={1}>
                          {s.ue.nom}
                        </Text>
                        <Text style={styles.matricule}>
                          {formatCourt(s.date)} · {s.heureDebut}–{s.heureFin} · {s.classe.nom}
                        </Text>
                      </View>
                      <Text style={[styles.taux, { color: couleurNombre(taux) }]}>{taux}%</Text>
                    </View>
                    <Jauge valeur={taux} couleur={couleurTaux(taux)} />
                    <View style={styles.seanceBas}>
                      <Text style={styles.compteurs}>
                        {s.nbPresents}/{s.nbInscrits} présents{s.nbAbsents > 0 ? ` · ${s.nbAbsents} absent${s.nbAbsents > 1 ? "s" : ""}` : ""}
                      </Text>
                      <Text style={styles.lien}>Voir l&apos;appel</Text>
                    </View>
                  </Pressable>
                );
              })}
              <Text style={styles.legende}>La séance ouvre la feuille d&apos;appel, avec les étudiants restés non pointés.</Text>
            </View>
          )}
        </>
      )}
    </Ecran>
  );
}

const styles = StyleSheet.create({
  periode: { marginBottom: 14 },
  // Respiration sous la carte de synthèse (elle n'a pas de marge basse) ; la marge basse vient de FiltresEnseignement.
  sousCarte: { marginTop: 18 },
  filtres: { gap: 8, marginBottom: 16 },
  barres: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 6, marginTop: 12 },
  barreCol: { flex: 1, alignItems: "center", gap: 6 },
  // La piste est visible en permanence : on lit la part manquante, pas seulement la barre.
  barrePiste: { height: HAUTEUR_BARRES, width: 14, maxWidth: "100%", borderRadius: 7, backgroundColor: colors.surfaceMuted, justifyContent: "flex-end", overflow: "hidden" },
  barre: { width: "100%", borderRadius: 7 },
  barreValeur: { fontFamily: fontFamily.bodySemiBold, fontSize: 11, color: colors.ink },
  barreDate: { fontFamily: fontFamily.body, fontSize: 10, color: colors.inkMuted, marginTop: -2 },
  pied: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 },
  rail: { flexDirection: "row", alignItems: "center", gap: 4 },
  railPoint: { width: 9, height: 9, borderRadius: 5 },
  railVide: { borderWidth: 1.5, borderColor: colors.border },
  groupe: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink, marginTop: 20, marginBottom: 10 },
  etudiant: { overflow: "hidden", ...cardRaised, backgroundColor: colors.surface, borderRadius: 18, padding: 14 },
  etudiantHaut: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  nom: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink },
  matricule: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 1 },
  taux: { fontFamily: fontFamily.display, fontSize: 20, letterSpacing: -0.5 },
  piste: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  jauge: { height: "100%", borderRadius: 4 },
  compteurs: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkSecondary, marginTop: 8 },
  detail: { marginTop: 12, paddingTop: 4, borderTopWidth: 1, borderTopColor: colors.line },
  detailLigne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
  detailDate: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.ink },
  detailMeta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 1 },
  seance: { ...cardRaised, backgroundColor: colors.surface, borderRadius: 18, padding: 14 },
  seanceHaut: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  seanceBas: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  lien: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: colors.primary, marginTop: 8 },
  legende: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, textAlign: "center", marginTop: 14 },
});
