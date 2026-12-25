import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { EmptyState } from "@/components/EmptyState";
import { ErreurChargement } from "@/components/EtatErreur";
import { ScreenHeader } from "@/components/ScreenHeader";
import { couleurPresence, SeanceLigne } from "@/components/SeanceLigne";
import { SectionHeader } from "@/components/SectionHeader";
import { SubjectGrid, type UERate } from "@/components/SubjectGrid";
import { SqueletteLignes } from "@/components/Squelette";
import { TuilesChiffres } from "@/components/TuilesChiffres";
import { Bandeau, Carte, Chargement, Ecran, PastilleSignature } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { classesDe, HORIZON_JOURS, quand, SEUIL_ASSIDUITE } from "@/lib/classesEnseignant";
import { ajouterJours, dateISO, formatJour } from "@/lib/dates";
import { normaliserProgression } from "@/lib/contenus";
import { infosClasse } from "@/lib/lmd";
import { useDemarrerSeance } from "@/lib/seances";
import { useSession } from "@/lib/session";
import type { AssiduiteCours, MesUE, ProgressionUE, Referentiel, SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

type Etudiant = AssiduiteCours["etudiants"][number];
const absencesNonJustifiees = (e: Etudiant) => Object.values(e.cellules).filter((c) => c?.statut === "absent").length;

/**
 * CU4, CU8, CU15 - L'écran d'une classe (depuis l'accueil ou l'onglet Classes) : d'abord l'appel du jour, puis les UE
 * que l'enseignant y assure (taux de présence de chacune ; en toucher une restreint la suite à cette UE), puis le suivi
 * de la classe depuis le début du semestre (présence, étudiants à suivre, progression du programme, dernières séances).
 */
export default function ClasseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profil } = useSession();
  const aujourdhui = dateISO();
  const [ueId, setUeId] = useState("");
  const { donnees: ues, erreur: erreurUes, nature: natureUes, recharger: rechargerUes } = useApi<MesUE>("enseignant/ues");
  const classe = useMemo(() => classesDe(ues).find((c) => c.id === id), [ues, id]);

  const critere = `classeId=${id}${ueId ? `&ueId=${ueId}` : ""}`;
  const { donnees: aVenir, recharger: rechargerSeances } = useApi<SeanceVue[]>(`seances?du=${aujourdhui}&au=${ajouterJours(aujourdhui, HORIZON_JOURS)}&${critere}`, 30_000);
  // Sans borne de dates, l'API prend le semestre en cours : seules les séances que l'enseignant a assurées.
  const { donnees: assiduite, erreur, nature, recharger } = useApi<AssiduiteCours>(`assiduite-cours?${critere}`);
  // Taux de chaque UE dans la classe : toujours sur toutes les UE, même quand une UE est choisie.
  const { donnees: assiduiteClasse } = useApi<AssiduiteCours>(`assiduite-cours?classeId=${id}`);
  const { demarrer, enCours: demarrage, erreur: erreurAction } = useDemarrerSeance();
  // Niveau (« Licence 1 ») et filière (par le parcours) de la classe, lus dans le référentiel.
  const { donnees: referentiel } = useApi<Referentiel>("referentiel");
  const infos = referentiel ? infosClasse(referentiel, id) : null;
  const libelleClasse = [infos?.niveau, infos?.filiere ?? infos?.parcours].filter(Boolean).join(" · ");

  if (!profil) return null;
  if (erreurUes && !ues) {
    return (
      <Ecran>
        <ScreenHeader back title="Classe" />
        <ErreurChargement erreur={erreurUes} nature={natureUes} aDesDonnees={false} onReessayer={rechargerUes} />
      </Ecran>
    );
  }
  if (!ues) return <Chargement />;
  if (!classe) {
    return (
      <Ecran>
        <ScreenHeader back title="Classe" />
        <EmptyState icon="people-outline" title="Classe introuvable" text="Vous n'assurez plus de cours avec cette classe." />
      </Ecran>
    );
  }

  const valides = (aVenir ?? []).filter((s) => s.statut !== "annulee");
  const duJour = valides.filter((s) => s.date === aujourdhui).sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  const prochaine = valides.filter((s) => s.date > aujourdhui && s.statut === "prevue").sort((a, b) => a.date.localeCompare(b.date) || a.heureDebut.localeCompare(b.heureDebut))[0];
  const uesAffichees = ueId ? classe.ues.filter((u) => u.id === ueId) : classe.ues;
  const ueChoisie = classe.ues.find((u) => u.id === ueId);
  const tauxParUe: UERate[] = classe.ues.map((ue) => {
    const siennes = (assiduiteClasse?.seances ?? []).filter((s) => s.ue.id === ue.id);
    const inscrits = siennes.reduce((n, s) => n + s.nbInscrits, 0);
    return { ue, rate: inscrits ? Math.round((siennes.reduce((n, s) => n + s.nbPresents, 0) / inscrits) * 100) : null };
  });

  // Chiffres de la classe : moyenne des taux individuels, absences non justifiées comptées cellule par cellule.
  const etudiants = assiduite?.etudiants ?? [];
  const tauxMoyen = etudiants.length ? Math.round(etudiants.reduce((t, e) => t + e.taux, 0) / etudiants.length) : null;
  const aSuivre = [...etudiants].filter((e) => e.taux < SEUIL_ASSIDUITE).sort((a, b) => a.taux - b.taux);
  const dernieres = [...(assiduite?.seances ?? [])].sort((a, b) => (b.date + b.heureDebut).localeCompare(a.date + a.heureDebut)).slice(0, 5);
  const lienSuivi = { classeId: classe.id, ...(ueId ? { ueId } : {}) };

  return (
    <Ecran bas={40} onRefresh={() => Promise.all([rechargerSeances(), recharger()])}>
      <ScreenHeader back title={classe.nom} subtitle={libelleClasse ? `${libelleClasse} · l'appel du jour et le suivi de vos cours` : "L'appel du jour et le suivi de vos cours"} />
      {erreurAction && <Bandeau texte={erreurAction} />}

      <SectionHeader title="Aujourd'hui · appel" />
      {!aVenir ? (
        <SqueletteLignes lignes={1} />
      ) : duJour.length === 0 ? (
        <Carte style={styles.vide}>
          <View style={styles.videLigne}>
            <Ionicons name="calendar-clear-outline" size={18} color={colors.inkMuted} />
            <Text style={styles.videTexte}>Pas de séance avec cette classe aujourd&apos;hui.</Text>
          </View>
          {prochaine && (
            <Text style={styles.videProchaine}>
              Prochaine : <Text style={{ fontFamily: fontFamily.bodySemiBold }}>{quand(prochaine, aujourdhui)}</Text> · {prochaine.salle?.nom ?? "Salle à définir"}
            </Text>
          )}
        </Carte>
      ) : (
        <View style={{ gap: 12 }}>
          {duJour.map((s) => (
            <SeanceLigne key={s.id} seance={s} moi={profil.id} onOuvrir={(x) => router.push(`/seance/${x.id}`)} onDemarrer={demarrer} demarrageEnCours={demarrage === s.id} />
          ))}
        </View>
      )}

      <View style={styles.section}>
        <SectionHeader title="Mes ECUE dans cette classe" actionLabel={ueId ? "Toutes" : undefined} onAction={ueId ? () => setUeId("") : undefined} />
        <SubjectGrid
          items={tauxParUe}
          selection={ueChoisie?.code}
          onPress={(ue) => {
            const u = classe.ues.find((x) => x.code === ue.code);
            if (u) setUeId(ueId === u.id ? "" : u.id);
          }}
          legende={classe.ues.length > 1 ? "Pourcentage : présence ce semestre. Touchez un ECUE pour n'afficher que lui ci-dessous." : "Pourcentage : présence ce semestre."}
        />
      </View>

      <View style={styles.section}>
        {ueChoisie && <Text style={styles.periode}>{ueChoisie.nom}</Text>}
        <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!assiduite} onReessayer={recharger} />
        {!assiduite && !erreur && <SqueletteLignes lignes={2} />}
        {assiduite && (
          <>
            <Text style={styles.periode}>{ueChoisie ? "Cet ECUE, depuis le début du semestre" : "Depuis le début du semestre"}</Text>
            <TuilesChiffres
              tuiles={[
                { valeur: tauxMoyen === null ? "–" : `${tauxMoyen}%`, libelle: "présence", couleur: tauxMoyen === null ? undefined : couleurPresence(tauxMoyen) },
                { valeur: String(etudiants.length), libelle: "étudiants" },
                { valeur: String(assiduite.seances.length), libelle: assiduite.seances.length > 1 ? "séances" : "séance" },
                { valeur: String(aSuivre.length), libelle: `sous ${SEUIL_ASSIDUITE}%`, couleur: aSuivre.length ? colors.danger : undefined },
              ]}
            />

            <SectionHeader title="Étudiants à suivre" actionLabel="Détail" onAction={() => router.push({ pathname: "/assiduite", params: lienSuivi })} />
            <Carte style={styles.liste}>
              {aSuivre.length === 0 ? (
                <View style={styles.videLigne}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                  <Text style={styles.videTexte}>Tous les étudiants sont au-dessus de {SEUIL_ASSIDUITE} % de présence.</Text>
                </View>
              ) : (
                aSuivre.slice(0, 6).map((e, i) => {
                  const n = absencesNonJustifiees(e);
                  return (
                    <View key={e.id} style={[styles.etudiant, i > 0 && styles.separateur]}>
                      <View style={styles.initiales}>
                        <Text style={styles.initialesTexte}>{(e.prenom.charAt(0) + e.nom.charAt(0)).toUpperCase()}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.etudiantNom} numberOfLines={1}>
                          {e.prenom} {e.nom}
                        </Text>
                        <Text style={styles.etudiantDetail} numberOfLines={1}>
                          {e.matricule} · {n} absence{n > 1 ? "s" : ""} non justifiée{n > 1 ? "s" : ""}
                        </Text>
                      </View>
                      <Text style={styles.etudiantTaux}>{e.taux} %</Text>
                    </View>
                  );
                })
              )}
              {aSuivre.length > 6 && (
                <Text style={styles.plus}>
                  Et {aSuivre.length - 6} autre{aSuivre.length - 6 > 1 ? "s" : ""}, dans l&apos;assiduité détaillée.
                </Text>
              )}
            </Carte>

            <View style={styles.section}>
              <SectionHeader title="Progression du programme" />
              <Carte style={{ gap: 16 }}>
                {uesAffichees.map((ue) => (
                  <ProgressionUeClasse key={ue.id} ue={ue} classeId={classe.id} />
                ))}
              </Carte>
            </View>

            <View style={styles.section}>
              <SectionHeader title="Dernières séances" />
              <Carte style={styles.liste}>
                {dernieres.length === 0 ? (
                  <Text style={styles.videTexte}>Aucune séance assurée avec cette classe depuis le début du semestre.</Text>
                ) : (
                  dernieres.map((s, i) => {
                    const taux = s.nbInscrits ? Math.round((s.nbPresents / s.nbInscrits) * 100) : null;
                    return (
                      <Pressable key={s.id} onPress={() => router.push(`/seance/${s.id}`)} style={({ pressed }) => [styles.seance, i > 0 && styles.separateur, pressed && { opacity: 0.7 }]}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.etudiantNom}>{formatJour(s.date)}</Text>
                          <Text style={styles.etudiantDetail} numberOfLines={1}>
                            {s.ue.nom} · {s.heureDebut}-{s.heureFin}
                          </Text>
                          <Text style={styles.etudiantDetail}>
                            {s.nbPresents}/{s.nbInscrits} présents
                            {taux !== null && <Text style={{ color: taux < SEUIL_ASSIDUITE ? colors.danger : colors.inkMuted }}> ({taux} %)</Text>}
                          </Text>
                        </View>
                        {s.fiche ? <PastilleSignature statut={s.fiche.statut} /> : <Text style={styles.sansFiche}>Fiche non rédigée</Text>}
                        <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
                      </Pressable>
                    );
                  })
                )}
              </Carte>
            </View>
          </>
        )}
      </View>
    </Ecran>
  );
}

/** Avancement d'un ECUE pour cette classe : contenus notionnels traités, heures faites, fiches en attente. */
function ProgressionUeClasse({ ue, classeId }: { ue: { id: string; nom: string }; classeId: string }) {
  const { donnees: brute } = useApi<ProgressionUE>(`progression?ueId=${ue.id}&classeId=${classeId}`);
  const p = normaliserProgression(brute);
  // Contenus qui se cochent (sans sous-contenus), comme le taux du serveur.
  const aCocher = p?.contenus.filter((c) => !c.decoupe) ?? [];
  const traites = aCocher.filter((c) => c.traite).length;
  return (
    <Pressable onPress={() => router.push({ pathname: "/progression", params: { ueId: ue.id, classeId } })} style={({ pressed }) => pressed && { opacity: 0.7 }}>
      <View style={styles.progressionTete}>
        <Text style={styles.etudiantNom} numberOfLines={1}>
          {ue.nom}
        </Text>
        <Text style={styles.progressionTaux}>{p ? `${p.taux} %` : "…"}</Text>
      </View>
      <View style={styles.piste}>
        <View style={[styles.jauge, { width: `${p?.taux ?? 0}%` }]} />
      </View>
      {p && (
        <Text style={styles.etudiantDetail}>
          {traites}/{aCocher.length} contenus traités · {p.heuresEffectuees} h sur {p.ue.volumeHoraire} h
          {p.fichesEnAttente > 0 && <Text style={{ color: colors.warningInk }}> · {p.fichesEnAttente} fiche{p.fichesEnAttente > 1 ? "s" : ""} à signer</Text>}
          {p.seancesNonDocumentees > 0 && <Text style={{ color: colors.warningInk }}> · {p.seancesNonDocumentees} séance{p.seancesNonDocumentees > 1 ? "s" : ""} sans fiche</Text>}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  periode: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: colors.inkMuted, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 },
  vide: { gap: 8 },
  videLigne: { flexDirection: "row", alignItems: "center", gap: 8 },
  videTexte: { flex: 1, fontFamily: fontFamily.body, fontSize: 13.5, color: colors.inkSecondary },
  videProchaine: { fontFamily: fontFamily.body, fontSize: 13.5, color: colors.ink },
  liste: { paddingVertical: 6 },
  etudiant: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  separateur: { borderTopWidth: 1, borderTopColor: colors.line },
  initiales: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.dangerSoft, alignItems: "center", justifyContent: "center" },
  initialesTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: colors.dangerInk },
  etudiantNom: { flexShrink: 1, fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.ink },
  etudiantDetail: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted },
  etudiantTaux: { fontFamily: fontFamily.bodyBold, fontSize: 14, color: colors.danger, fontVariant: ["tabular-nums"] },
  plus: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, paddingVertical: 8 },
  seance: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  sansFiche: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: colors.warningInk },
  progressionTete: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 6 },
  progressionTaux: { fontFamily: fontFamily.bodyBold, fontSize: 14, color: colors.ink, fontVariant: ["tabular-nums"] },
  piste: { height: 8, borderRadius: radius.full, backgroundColor: colors.surfaceMuted, overflow: "hidden", marginBottom: 6 },
  jauge: { height: "100%", borderRadius: radius.full, backgroundColor: colors.primary },
});
