import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Apparition } from "@/components/Animations";
import { ChevronDepliant } from "@/components/ChevronDepliant";
import { Pagination } from "@/components/Pagination";
import { Pastille } from "@/components/Ui";
import { formatCourt, formatJour } from "@/lib/dates";
import { contenusDeFiche, texteLibreDeFiche } from "@/lib/contenus";
import { animerDepliage } from "@/lib/depliage";
import type { CahierEntree } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardRaised, radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const PAR_PAGE = 5;
/** Au-delà, le contenu est replié derrière « Voir plus ». */
const SEUIL_TEXTE = 170;

/**
 * Vue liste du cahier de texte : cinq séances par page, une carte par séance (pastille de date, matière, contenus notionnels,
 * contenu traité, remarques, validation), et une pagination en pied de liste plutôt qu'un défilement sans fin.
 * `surChangementPage` laisse l'écran remonter en haut de la liste quand on change de page.
 */
export function CahierListe({ entrees, surChangementPage }: { entrees: CahierEntree[]; surChangementPage?: () => void }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(entrees.length / PAR_PAGE));
  const courante = Math.min(page, pages - 1);
  const visibles = entrees.slice(courante * PAR_PAGE, courante * PAR_PAGE + PAR_PAGE);
  const aller = (n: number) => {
    setPage(n);
    surChangementPage?.();
  };

  return (
    <View>
      <Text style={styles.compteur}>
        {entrees.length} séance{entrees.length > 1 ? "s" : ""}
        {pages > 1 ? ` · page ${courante + 1} sur ${pages}` : ""}
      </Text>
      {/* La clé relance l'apparition à chaque page : la liste glisse en fondu au lieu de changer d'un coup. */}
      <Apparition key={courante} decalage={12} duree={360} style={{ gap: 12 }}>
        {visibles.map((e) => (
          <Entree key={e.seance.id} e={e} />
        ))}
      </Apparition>
      <View style={{ marginTop: 18 }}>
        <Pagination page={courante} total={pages} onChange={aller} />
      </View>
    </View>
  );
}

function Entree({ e }: { e: CahierEntree }) {
  const { seance, fiche } = e;
  const [ouvert, setOuvert] = useState(false);
  // Les contenus notionnels cochés s'affichent en pastilles ; le texte libre de la fiche vient dessous.
  const contenus = fiche ? contenusDeFiche(fiche) : [];
  const texteLibre = fiche ? texteLibreDeFiche(fiche) : "";
  const long = texteLibre.length > SEUIL_TEXTE;
  const [, mois] = formatCourt(seance.date).split(" ");
  const jourSemaine = formatJour(seance.date).split(" ")[0].slice(0, 3).toUpperCase();

  return (
    <View style={styles.carte}>
      <View style={styles.haut}>
        <View style={styles.date} accessible accessibilityLabel={formatJour(seance.date)}>
          <Text style={styles.dateSemaine}>{jourSemaine}</Text>
          <Text style={styles.dateJour}>{formatCourt(seance.date).split(" ")[0]}</Text>
          <Text style={styles.dateMois}>{mois}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.ue} numberOfLines={2}>
            {seance.ue.nom}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {seance.ue.code} · {seance.enseignant.nom}
          </Text>
          <View style={styles.horaire}>
            <Ionicons name="time-outline" size={13} color={colors.inkMuted} />
            <Text style={styles.metaFine}>
              {seance.heureDebut}–{seance.heureFin}
            </Text>
          </View>
        </View>
      </View>

      {fiche ? (
        <View style={styles.corps}>
          {contenus.length > 0 && (
            <View style={styles.contenus}>
              {contenus.map((c) => (
                <Pastille key={c.id} texte={c.titre} ton="primary" icone="bookmark-outline" />
              ))}
            </View>
          )}
          {texteLibre ? (
            <Text style={styles.contenu} numberOfLines={ouvert || !long ? undefined : 4}>
              {texteLibre}
            </Text>
          ) : null}
          {long && (
            <Pressable
              onPress={() => {
                animerDepliage();
                setOuvert(!ouvert);
              }}
              hitSlop={8}
              accessibilityRole="button"
              style={styles.plus}
            >
              <Text style={styles.plusTexte}>{ouvert ? "Voir moins" : "Voir plus"}</Text>
              <ChevronDepliant ouvert={ouvert} size={14} color={colors.primary} />
            </Pressable>
          )}
          {fiche.remarques ? (
            <View style={styles.remarque}>
              <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.warningInk} />
              <Text style={styles.remarqueTexte}>{fiche.remarques}</Text>
            </View>
          ) : null}
          {fiche.dateSignature ? (
            <View style={styles.validation}>
              <Ionicons name="checkmark-circle" size={16} color={colors.successInk} />
              <Text style={styles.validationTexte}>Validée par l&apos;enseignant le {formatCourt(fiche.dateSignature)}</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.vide}>
          <Ionicons name="document-outline" size={16} color={colors.inkMuted} />
          <Text style={styles.videTexte}>Séance non documentée</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  compteur: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkMuted, marginBottom: 12 },
  carte: { ...cardRaised, backgroundColor: colors.surface, borderRadius: 20, padding: 16 },
  haut: { flexDirection: "row", gap: 14 },
  date: { width: 58, paddingVertical: 8, borderRadius: radius.lg, backgroundColor: colors.primarySoft, alignItems: "center" },
  dateSemaine: { fontFamily: fontFamily.bodySemiBold, fontSize: 10.5, letterSpacing: 0.8, color: colors.primaryDark },
  dateJour: { fontFamily: fontFamily.display, fontSize: 24, color: colors.primary, lineHeight: 28, letterSpacing: -0.5 },
  dateMois: { fontFamily: fontFamily.bodyMedium, fontSize: 11.5, color: colors.primaryDark },
  ue: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink, letterSpacing: -0.2, lineHeight: 21 },
  meta: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary, marginTop: 3 },
  horaire: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  metaFine: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted },
  corps: { marginTop: 14, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, gap: 10 },
  contenus: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  contenu: { fontFamily: fontFamily.body, fontSize: 14.5, color: colors.ink, lineHeight: 22 },
  plus: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" },
  plusTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.primary },
  remarque: { flexDirection: "row", gap: 8, alignItems: "flex-start", backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: 10 },
  remarqueTexte: { flex: 1, fontFamily: fontFamily.body, fontSize: 13, lineHeight: 19, color: colors.warningInk },
  validation: { flexDirection: "row", alignItems: "center", gap: 6 },
  validationTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.successInk },
  vide: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  videTexte: { fontFamily: fontFamily.body, fontStyle: "italic", fontSize: 13.5, color: colors.inkMuted },
});
