import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Apparition } from "@/components/Animations";
import { CarteAppel } from "@/components/CarteAppel";
import { EmptyState } from "@/components/EmptyState";
import { ErreurChargement } from "@/components/EtatErreur";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SqueletteLignes } from "@/components/Squelette";
import { Bandeau, Ecran } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { classesDe, estAFaire, HORIZON_JOURS, quand } from "@/lib/classesEnseignant";
import { ajouterJours, dateISO, peutDemarrer } from "@/lib/dates";
import { useDemarrerSeance } from "@/lib/seances";
import { useSession } from "@/lib/session";
import type { MesUE, SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardRaised, radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

/**
 * CU4, CU8 - Premier niveau, comme la page web « Mes classes » : l'enseignant voit d'abord ses classes, avec la séance
 * à lancer maintenant mise en avant. Une classe ouvre son écran (`/classe/[id]`) : l'appel du jour et le suivi de la
 * classe. L'emploi du temps reste sur son onglet.
 */
export default function MesClassesScreen() {
  const { profil } = useSession();
  const aujourdhui = dateISO();
  const { donnees: ues, erreur: erreurUes, nature: natureUes, recharger: rechargerUes } = useApi<MesUE>("enseignant/ues");
  const { donnees: seances, erreur, nature, recharger } = useApi<SeanceVue[]>(`seances?du=${aujourdhui}&au=${ajouterJours(aujourdhui, HORIZON_JOURS)}`, 30_000);
  const { demarrer, enCours: demarrage, erreur: erreurAction } = useDemarrerSeance();
  const classes = useMemo(() => classesDe(ues), [ues]);

  if (!profil) return null;

  // Séances que l'enseignant assure lui-même (pas celles confiées à un remplaçant), encore à faire.
  const aFaire = (seances ?? [])
    .filter((s) => s.enseignant.id === profil.id && estAFaire(s))
    .sort((a, b) => a.date.localeCompare(b.date) || a.heureDebut.localeCompare(b.heureDebut));
  const maintenant = aFaire.find((s) => s.statut === "en_cours") ?? aFaire.find((s) => peutDemarrer(s));
  const duJour = (seances ?? []).filter((s) => s.date === aujourdhui && s.statut !== "annulee" && s.statut !== "reportee").length;

  return (
    <Ecran onRefresh={() => Promise.all([rechargerUes(), recharger()])}>
      <ScreenHeader
        title="Mes classes"
        subtitle={seances ? (duJour === 0 ? "Aucune séance aujourd'hui" : `${duJour} séance${duJour > 1 ? "s" : ""} aujourd'hui`) : "Choisissez une classe pour lancer l'appel"}
      />
      <ErreurChargement erreur={erreurUes ?? erreur} nature={erreurUes ? natureUes : nature} aDesDonnees={!!ues} onReessayer={erreurUes ? rechargerUes : recharger} />
      {erreurAction && <Bandeau texte={erreurAction} />}

      {maintenant && (
        <View style={styles.maintenant}>
          <CarteAppel seance={maintenant} onOuvrir={(s) => router.push(`/seance/${s.id}`)} onDemarrer={demarrer} demarrageEnCours={demarrage === maintenant.id} />
        </View>
      )}

      {!ues && !erreurUes && <SqueletteLignes lignes={3} />}
      {ues && classes.length === 0 && (
        <EmptyState icon="people-outline" title="Aucune classe pour l'instant" text="Vos classes apparaissent ici dès qu'un créneau publié vous est affecté." />
      )}

      <Apparition decalage={10} duree={360}>
        <View style={{ gap: 12 }}>
          {classes.map((c) => {
            const siennes = aFaire.filter((s) => s.classe.id === c.id);
            const enCoursIci = siennes.find((s) => s.statut === "en_cours");
            const prochaine = enCoursIci ?? siennes[0];
            const aujourdhuiIci = siennes.filter((s) => s.date === aujourdhui).length;
            return (
              <Pressable
                key={c.id}
                onPress={() => router.push({ pathname: "/classe/[id]", params: { id: c.id } })}
                accessibilityRole="button"
                accessibilityLabel={`Classe ${c.nom}`}
                style={({ pressed }) => [styles.carte, cardRaised, enCoursIci && styles.carteEnCours, pressed && styles.appui]}
              >
                <View style={styles.entete}>
                  <View style={styles.icone}>
                    <Ionicons name="people" size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nom} numberOfLines={1}>
                      {c.nom}
                    </Text>
                    <Text style={styles.sous}>
                      {c.ues.length} ECUE · {aujourdhuiIci === 0 ? "pas de cours aujourd'hui" : `${aujourdhuiIci} séance${aujourdhuiIci > 1 ? "s" : ""} aujourd'hui`}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
                </View>

                <Text style={styles.ues} numberOfLines={2}>
                  {c.ues.map((u) => u.nom).join(" · ")}
                </Text>

                <View style={styles.prochaine}>
                  {prochaine ? (
                    <>
                      <Text style={[styles.prochaineTitre, enCoursIci && { color: colors.primary }]}>{enCoursIci ? "Appel en cours" : "Prochaine séance"}</Text>
                      <Text style={styles.prochaineQuand}>{quand(prochaine, aujourdhui)}</Text>
                      <Text style={styles.prochaineLieu} numberOfLines={1}>
                        {prochaine.salle.nom} · {prochaine.ue.nom}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.prochaineLieu}>{seances ? `Aucune séance prévue dans les ${HORIZON_JOURS} prochains jours.` : "Chargement des séances…"}</Text>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Apparition>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  maintenant: { marginBottom: 20 },
  carte: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, gap: 12 },
  carteEnCours: { borderWidth: 2, borderColor: colors.primary },
  appui: { opacity: 0.94, transform: [{ scale: 0.99 }] },
  entete: { flexDirection: "row", alignItems: "center", gap: 12 },
  icone: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  nom: { fontFamily: fontFamily.bodyBold, fontSize: 16.5, color: colors.ink },
  sous: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 1 },
  ues: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary },
  prochaine: { backgroundColor: colors.paper, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 },
  prochaineTitre: { fontFamily: fontFamily.bodySemiBold, fontSize: 11.5, color: colors.inkMuted },
  prochaineQuand: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.ink, marginTop: 2 },
  prochaineLieu: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 1 },
});
