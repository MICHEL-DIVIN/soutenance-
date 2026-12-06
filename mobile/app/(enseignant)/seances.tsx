import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Chips } from "@/components/Chips";
import { EmptyState } from "@/components/EmptyState";
import { FiltresEnseignement } from "@/components/FiltresEnseignement";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SeanceLigne } from "@/components/SeanceLigne";
import { TuilesChiffres, type Tuile } from "@/components/TuilesChiffres";
import { Bandeau, Chargement, Ecran } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { useFiltresEnseignement } from "@/lib/filtresEnseignement";
import { ajouterJours, dateISO, formatCourt, libelleRelatif, nomJour } from "@/lib/dates";
import { useDemarrerSeance } from "@/lib/seances";
import { useSession } from "@/lib/session";
import type { SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

type Periode = "aujourdhui" | "a_venir" | "passees";

const minutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));

/** Couleur d'un taux de présence : elle n'apparaît que si le chiffre appelle une réaction. */
const couleurPresence = (taux: number) => (taux >= 90 ? colors.success : taux >= 75 ? colors.warning : colors.danger);

/** CU20 - Consulter ses séances de cours (par UE, par classe, par période), point d'entrée vers CU23 (démarrer) et CU19 (clôturer). */
export default function SeancesScreen() {
  const { profil } = useSession();
  const aujourdhui = dateISO();
  const [periode, setPeriode] = useState<Periode>("aujourdhui");
  const filtres = useFiltresEnseignement();
  const { ueId, classeId } = filtres;
  const { demarrer, enCours: demarrage, erreur: erreurAction } = useDemarrerSeance();

  const [du, au] = { aujourdhui: [aujourdhui, aujourdhui], a_venir: [ajouterJours(aujourdhui, 1), ajouterJours(aujourdhui, 14)], passees: [ajouterJours(aujourdhui, -14), ajouterJours(aujourdhui, -1)] }[periode];
  const critere = `${ueId ? `&ueId=${ueId}` : ""}${classeId ? `&classeId=${classeId}` : ""}`;
  const { donnees, erreur, chargement, recharger } = useApi<SeanceVue[]>(`seances?du=${du}&au=${au}${critere}`, periode === "aujourdhui" ? 20_000 : undefined);

  const parJour = useMemo(() => {
    const liste = [...(donnees ?? [])].sort((a, b) => a.date.localeCompare(b.date) || a.heureDebut.localeCompare(b.heureDebut));
    if (periode === "passees") liste.reverse();
    const m = new Map<string, SeanceVue[]>();
    for (const s of liste) m.set(s.date, [...(m.get(s.date) ?? []), s]);
    return [...m.entries()];
  }, [donnees, periode]);

  if (!profil) return null;
  const filtre = ueId || classeId;

  // Trois chiffres qui suivent la période choisie : ce qu'il reste à faire, ce qui vient, ce qui s'est passé.
  const actives = (donnees ?? []).filter((s) => s.statut !== "annulee");
  const effectuees = actives.filter((s) => s.statut === "effectuee");
  const inscrits = effectuees.reduce((n, s) => n + s.nbInscrits, 0);
  const tauxMoyen = inscrits ? Math.round((effectuees.reduce((n, s) => n + s.nbPresents, 0) / inscrits) * 100) : null;
  const sansFiche = effectuees.filter((s) => !s.fiche).length;
  const totalMin = actives.reduce((n, s) => n + Math.max(0, minutes(s.heureFin) - minutes(s.heureDebut)), 0);
  const heures = `${(totalMin / 60).toFixed(totalMin % 60 ? 1 : 0).replace(".", ",")} h`;
  const tuiles: Tuile[] =
    periode === "aujourdhui"
      ? [
          { valeur: String(actives.length), libelle: actives.length > 1 ? "séances" : "séance" },
          { valeur: String(actives.filter((s) => s.statut === "prevue" || s.statut === "en_cours").length), libelle: "à faire" },
          { valeur: String(effectuees.length), libelle: "terminées" },
        ]
      : periode === "a_venir"
        ? [
            { valeur: String(actives.length), libelle: actives.length > 1 ? "séances" : "séance" },
            { valeur: String(new Set(actives.map((s) => s.date)).size), libelle: "jours" },
            { valeur: heures, libelle: "d'enseignement" },
          ]
        : [
            { valeur: String(actives.length), libelle: actives.length > 1 ? "séances" : "séance" },
            { valeur: tauxMoyen === null ? "-" : `${tauxMoyen}%`, libelle: "présence", couleur: tauxMoyen === null ? colors.inkMuted : couleurPresence(tauxMoyen) },
            { valeur: String(sansFiche), libelle: "sans fiche", couleur: sansFiche > 0 ? colors.warning : undefined },
          ];

  return (
    <Ecran onRefresh={recharger} refreshing={chargement && donnees !== null}>
      <ScreenHeader title="Mes séances" subtitle="Titulaire ou remplaçant désigné" />
      {erreur && <Bandeau texte={erreur} />}
      {erreurAction && <Bandeau texte={erreurAction} />}
      {!donnees && !erreur && <Chargement />}
      {actives.length > 0 && <TuilesChiffres tuiles={tuiles} />}

      {/* Sous les tuiles qu'ils pilotent : la période, puis la barre UE / classe. */}
      <View style={styles.filtres}>
        <Chips
          options={[
            { value: "aujourdhui", label: "Aujourd'hui" },
            { value: "a_venir", label: "À venir" },
            { value: "passees", label: "Passées" },
          ]}
          selected={periode}
          onSelect={setPeriode}
        />
      </View>
      <FiltresEnseignement filtres={filtres} />

      {donnees && donnees.length === 0 && (
        <EmptyState icon="albums-outline" title="Aucune séance sur cette période" text={filtre ? "Essayez de retirer un filtre UE ou classe." : undefined} />
      )}

      {parJour.map(([date, liste]) => (
        <View key={date} style={styles.jour}>
          <View style={styles.jourEntete}>
            <Text style={[styles.jourTitre, date === aujourdhui && { color: colors.primary }]}>{libelleRelatif(date, aujourdhui)}</Text>
            {(date === aujourdhui || date === ajouterJours(aujourdhui, 1) || date === ajouterJours(aujourdhui, -1)) && (
              <Text style={styles.jourDate}>
                {nomJour(date).toLowerCase()} {formatCourt(date)}
              </Text>
            )}
            <View style={styles.jourFilet} />
            <Text style={styles.jourNb}>
              {liste.length} séance{liste.length > 1 ? "s" : ""}
            </Text>
          </View>
          <View style={{ gap: 12 }}>
            {liste.map((s) => (
              <SeanceLigne key={s.id} seance={s} moi={profil.id} onOuvrir={(x) => router.push(`/seance/${x.id}`)} onDemarrer={demarrer} demarrageEnCours={demarrage === s.id} />
            ))}
          </View>
        </View>
      ))}
    </Ecran>
  );
}

const styles = StyleSheet.create({
  filtres: { gap: 8 },
  jour: { marginBottom: 20 },
  jourEntete: { flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 10 },
  jourTitre: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink },
  jourDate: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  jourFilet: { flex: 1, height: 1, backgroundColor: colors.border, alignSelf: "center", marginHorizontal: 4 },
  jourNb: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted },
});
