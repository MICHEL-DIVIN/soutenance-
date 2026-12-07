import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EduArrow } from "@/components/EduIcons";
import { anchorOf, PopupSheet, SheetRow, type Anchor } from "@/components/PopupSheet";
import { PastilleSeance } from "@/components/Ui";
import { formatCourt, formatJour, libelleMois, parseDate } from "@/lib/dates";
import type { IoniconName } from "@/lib/icons";
import { teinteUE } from "@/lib/subjectVisuals";
import type { SeanceVue } from "@/lib/types";
import { colors, tints } from "@/theme/colors";
import { radius, shadowCard, shadowSoft } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export type ModeEDT = "jour" | "semaine";
export const OPTIONS_MODE: { value: ModeEDT; label: string }[] = [
  { value: "jour", label: "Jour" },
  { value: "semaine", label: "Semaine" },
];

const JOURS_COURTS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

/** « 08:30 » → 8,5 */
const enHeures = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h + m / 60;
};

/**
 * Carte de la semaine : flèches de navigation, période affichée et, en mode « Jour », la rangée des jours.
 * En mode « Semaine » la grille a déjà ses propres en-têtes de jours : on ne garde que la navigation.
 */
export function SelecteurSemaine({
  jours,
  jourActif,
  aujourdhui,
  semaineCourante,
  nbSeances,
  afficherJours,
  onJour,
  onSemaine,
  onAujourdhui,
}: {
  jours: string[];
  jourActif: number;
  aujourdhui: string;
  semaineCourante: boolean;
  /** Nombre de séances (non annulées) de chaque jour : sert aux points sous la date. */
  nbSeances: number[];
  afficherJours: boolean;
  onJour: (i: number) => void;
  onSemaine: (delta: -1 | 1) => void;
  onAujourdhui: () => void;
}) {
  return (
    <View style={[styles.carte, shadowCard]}>
      <View style={[styles.nav, afficherJours && { marginBottom: 12 }]}>
        <Pressable onPress={() => onSemaine(-1)} hitSlop={8} style={styles.navBtn} accessibilityLabel="Semaine précédente">
          <EduArrow direction="left" size={18} color={colors.ink} />
        </Pressable>
        <Pressable onPress={onAujourdhui} accessibilityLabel="Revenir à aujourd'hui">
          <Text style={styles.periode}>
            {formatCourt(jours[0])} – {formatCourt(jours[jours.length - 1])}
          </Text>
          <Text style={styles.periodeSous}>{semaineCourante ? "Cette semaine" : libelleMois(jours[0])}</Text>
        </Pressable>
        <Pressable onPress={() => onSemaine(1)} hitSlop={8} style={styles.navBtn} accessibilityLabel="Semaine suivante">
          <EduArrow size={18} color={colors.ink} />
        </Pressable>
      </View>

      {afficherJours && (
        <View style={styles.jours}>
          {jours.map((d, i) => {
            const actif = i === jourActif;
            return (
              <Pressable key={d} onPress={() => onJour(i)} style={({ pressed }) => [styles.jour, actif && styles.jourActif, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityState={{ selected: actif }}>
                <Text style={[styles.jourNom, actif && styles.jourTexteActif]}>{JOURS_COURTS[i]}</Text>
                <Text style={[styles.jourNum, actif && styles.jourTexteActif]}>{parseDate(d).getDate()}</Text>
                <View style={styles.points}>
                  {Array.from({ length: Math.min(nbSeances[i] ?? 0, 3) }).map((_, k) => (
                    <View key={k} style={[styles.point, actif ? { backgroundColor: colors.white } : d === aujourdhui && { backgroundColor: colors.primary }]} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const HEURE = 62; // hauteur d'une heure dans la grille
const AXE = 38; // largeur de la colonne des heures

/**
 * Grille de la semaine : les heures en ordonnée, un jour par colonne, chaque séance posée à sa vraie place et à sa vraie
 * durée. Une pastille colorée par matière ; un trait vert marque l'heure actuelle dans la colonne du jour.
 */
export function GrilleSemaine({
  jours,
  seances,
  aujourdhui,
  jourActif,
  surJour,
  surSeance,
}: {
  jours: string[];
  seances: SeanceVue[];
  aujourdhui: string;
  jourActif: number;
  /** Touche d'un en-tête de jour. */
  surJour: (i: number) => void;
  surSeance: (s: SeanceVue, ancre: Anchor | undefined) => void;
}) {
  // La plage horaire s'adapte aux séances de la semaine, avec au moins 8 h - 17 h.
  const visibles = seances.filter((s) => jours.includes(s.date));
  const debut = Math.min(8, ...visibles.map((s) => Math.floor(enHeures(s.heureDebut))));
  const fin = Math.max(17, ...visibles.map((s) => Math.ceil(enHeures(s.heureFin))));
  const heures = Array.from({ length: fin - debut + 1 }, (_, i) => debut + i);
  const hauteur = (fin - debut) * HEURE;

  // Trait « maintenant » : recalculé chaque minute.
  const [maintenant, setMaintenant] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setMaintenant(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const hMaintenant = maintenant.getHours() + maintenant.getMinutes() / 60;
  const afficherMaintenant = hMaintenant >= debut && hMaintenant <= fin;

  return (
    <View style={[styles.carte, shadowCard, { padding: 10, paddingTop: 12 }]}>
      <View style={styles.enteteGrille}>
        <View style={{ width: AXE }} />
        {jours.map((d, i) => {
          const estAujourdhui = d === aujourdhui;
          return (
            <Pressable key={d} onPress={() => surJour(i)} style={styles.colonneTete} accessibilityRole="button" accessibilityLabel={`Voir ${formatJour(d)}`}>
              <Text style={[styles.teteNom, estAujourdhui && { color: colors.primary }]}>{JOURS_COURTS[i]}</Text>
              <View style={[styles.teteNumero, estAujourdhui && styles.teteNumeroAujourdhui, i === jourActif && !estAujourdhui && styles.teteNumeroChoisi]}>
                <Text style={[styles.teteNum, estAujourdhui && { color: colors.white }]}>{parseDate(d).getDate()}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.corps, { height: hauteur + 8 }]}>
        {/* Lignes et heures */}
        {heures.map((h) => (
          <View key={h} style={[styles.ligneHeure, { top: (h - debut) * HEURE + 4 }]} pointerEvents="none">
            <Text style={styles.libelleHeure}>{String(h).padStart(2, "0")}h</Text>
            <View style={styles.filet} />
          </View>
        ))}

        {/* Colonnes des jours */}
        <View style={[styles.colonnes, { left: AXE }]}>
          {jours.map((d) => {
            const estAujourdhui = d === aujourdhui;
            return (
              <View key={d} style={[styles.colonne, estAujourdhui && styles.colonneAujourdhui]}>
                {estAujourdhui && afficherMaintenant && (
                  <View style={[styles.maintenant, { top: (hMaintenant - debut) * HEURE + 4 }]} pointerEvents="none">
                    <View style={styles.maintenantPoint} />
                  </View>
                )}
                {seances
                  .filter((s) => s.date === d)
                  .map((s) => {
                    const haut = (enHeures(s.heureDebut) - debut) * HEURE + 4;
                    const bas = (enHeures(s.heureFin) - debut) * HEURE + 4;
                    const h = Math.max(bas - haut - 2, 26);
                    const tint = tints[teinteUE(s.ue.code)];
                    const annulee = s.statut === "annulee";
                    const enCours = s.statut === "en_cours";
                    return (
                      <Pressable
                        key={s.id}
                        onPress={(e) => surSeance(s, anchorOf(e))}
                        accessibilityRole="button"
                        accessibilityLabel={`${s.ue.nom}, ${s.heureDebut} à ${s.heureFin}, ${s.salle.nom}`}
                        style={({ pressed }) => [
                          styles.bloc,
                          { top: haut, height: h, backgroundColor: tint.bg },
                          enCours && { borderWidth: 2, borderColor: colors.primary },
                          annulee && { opacity: 0.5 },
                          pressed && { opacity: 0.8 },
                        ]}
                      >
                        <Text style={[styles.blocCode, { color: tint.fg }, annulee && { textDecorationLine: "line-through" }]} numberOfLines={1}>
                          {s.ue.code}
                        </Text>
                        {h >= 40 && (
                          <Text style={[styles.blocSalle, { color: tint.fg }]} numberOfLines={1}>
                            {s.salle.nom}
                          </Text>
                        )}
                        {h >= 62 && (
                          <Text style={[styles.blocHeure, { color: tint.fg }]} numberOfLines={1}>
                            {s.heureDebut}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** Détail d'une séance touchée dans la grille, dans une fenêtre flottante ; `action` ajoute un bouton (scanner, ouvrir l'appel…). */
export function DetailSeance({
  seance,
  ancre,
  onClose,
  qui,
  action,
}: {
  seance: SeanceVue | null;
  ancre: Anchor | undefined;
  onClose: () => void;
  /** Ligne « personne » : l'enseignant pour l'étudiant, la classe pour l'enseignant. */
  qui: (s: SeanceVue) => { icone: IoniconName; texte: string };
  action?: (s: SeanceVue) => { libelle: string; icone: IoniconName; onPress: () => void } | null;
}) {
  // À la fermeture, l'écran remet séance et ancrage à `null` alors que la fenêtre joue encore son animation de sortie :
  // on garde donc les derniers pour qu'elle se referme là où elle s'est ouverte, avec son contenu, sans se recentrer.
  const dernier = useRef<{ seance: SeanceVue; ancre: Anchor | undefined } | null>(null);
  if (seance) dernier.current = { seance, ancre };
  const courant = seance ? { seance, ancre } : dernier.current;
  if (!courant) return null;
  const s = courant.seance;
  const personne = qui(s);
  const act = action?.(s) ?? null;
  const lignes: { icone: IoniconName; texte: string }[] = [
    { icone: "calendar-outline", texte: formatJour(s.date) },
    { icone: "time-outline", texte: `${s.heureDebut} - ${s.heureFin}` },
    { icone: "location-outline", texte: `${s.salle.nom}${s.salle.exceptionnelle ? " (exceptionnelle)" : ""}` },
    personne,
  ];
  return (
    <PopupSheet visible={!!seance} onClose={onClose} anchor={courant.ancre} title={s.ue.nom} maxWidth={340}>
      <View style={{ gap: 10, paddingBottom: 8 }}>
        <View style={styles.detailTete}>
          <Text style={styles.detailCode}>{s.ue.code}</Text>
          {(s.statut !== "prevue" || s.nonAssuree) && <PastilleSeance statut={s.statut} nonAssuree={s.nonAssuree} />}
        </View>
        {lignes.map((l) => (
          <View key={l.icone + l.texte} style={styles.detailLigne}>
            <Ionicons name={l.icone} size={16} color={colors.inkMuted} />
            <Text style={styles.detailTexte}>{l.texte}</Text>
          </View>
        ))}
        {s.remplacant && <Text style={styles.detailAlerte}>Remplacement : {s.remplacant.nom}</Text>}
        {s.reporteeVers && (
          <Text style={styles.detailAlerte}>
            Reportée au {formatCourt(s.reporteeVers.date)} à {s.reporteeVers.heureDebut}
          </Text>
        )}
        {act && <SheetRow icon={act.icone} label={act.libelle} onPress={act.onPress} />}
      </View>
    </PopupSheet>
  );
}

const styles = StyleSheet.create({
  carte: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 14 },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center" },
  periode: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink, textAlign: "center" },
  periodeSous: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, textAlign: "center", marginTop: 1 },
  jours: { flexDirection: "row", gap: 8 },
  jour: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted },
  jourActif: { backgroundColor: colors.primary, ...shadowSoft },
  jourNom: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkSecondary },
  jourNum: { fontFamily: fontFamily.bodyBold, fontSize: 19, color: colors.ink, marginTop: 2 },
  jourTexteActif: { color: colors.white },
  points: { flexDirection: "row", gap: 3, height: 6, marginTop: 4 },
  point: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.inkMuted },

  enteteGrille: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  colonneTete: { flex: 1, alignItems: "center", gap: 2 },
  teteNom: { fontFamily: fontFamily.bodyMedium, fontSize: 11.5, color: colors.inkSecondary },
  teteNumero: { minWidth: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  teteNumeroAujourdhui: { backgroundColor: colors.primary },
  teteNumeroChoisi: { backgroundColor: colors.surfaceMuted },
  teteNum: { fontFamily: fontFamily.bodyBold, fontSize: 14, color: colors.ink },

  corps: { position: "relative" },
  ligneHeure: { position: "absolute", left: 0, right: 0, flexDirection: "row", alignItems: "center", height: 0 },
  libelleHeure: { width: AXE, fontFamily: fontFamily.bodyMedium, fontSize: 10.5, color: colors.inkMuted },
  filet: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  colonnes: { position: "absolute", top: 0, right: 0, bottom: 0, flexDirection: "row" },
  colonne: { flex: 1, position: "relative", borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  colonneAujourdhui: { backgroundColor: colors.primarySoft },
  maintenant: { position: "absolute", left: 0, right: 0, height: 2, backgroundColor: colors.primary, zIndex: 3, justifyContent: "center" },
  maintenantPoint: { position: "absolute", left: -4, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  bloc: { position: "absolute", left: 2, right: 2, borderRadius: 9, paddingHorizontal: 5, paddingVertical: 4, overflow: "hidden", gap: 1 },
  blocCode: { fontFamily: fontFamily.bodyBold, fontSize: 11.5 },
  blocSalle: { fontFamily: fontFamily.bodyMedium, fontSize: 10.5, opacity: 0.9 },
  blocHeure: { fontFamily: fontFamily.body, fontSize: 10, opacity: 0.8 },

  detailTete: { flexDirection: "row", alignItems: "center", gap: 8 },
  detailCode: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: colors.primary },
  detailLigne: { flexDirection: "row", alignItems: "center", gap: 10 },
  detailTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 14, color: colors.ink },
  detailAlerte: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.warningInk },
});
