import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ChevronDepliant } from "@/components/ChevronDepliant";
import { BlocSignature } from "@/components/BlocSignature";
import { FeuilleSignature } from "@/components/FeuilleSignature";
import { PopupSheet } from "@/components/PopupSheet";
import { Button } from "@/components/Button";
import { CarteHero, heroStyles } from "@/components/CarteHero";
import { EmptyState } from "@/components/EmptyState";
import { FiltresEnseignement } from "@/components/FiltresEnseignement";
import { Input } from "@/components/Input";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Segments } from "@/components/Segments";
import { Bandeau, Carte, Chargement, Ecran, Pastille } from "@/components/Ui";
import { api, messageErreur, useApi } from "@/lib/api";
import { animerDepliage } from "@/lib/depliage";
import { contenusDeFiche, signataireDe, texteLibreDeFiche } from "@/lib/contenus";
import { useFiltresEnseignement } from "@/lib/filtresEnseignement";
import { formatCourt, formatJour } from "@/lib/dates";
import type { IoniconName } from "@/lib/icons";
import { iconeUE } from "@/lib/subjectVisuals";
import type { FicheVue, StatutSignature } from "@/lib/types";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

const VIDE: Record<StatutSignature, { titre: string; texte: string }> = {
  en_attente: { titre: "Aucune fiche à signer", texte: "Les fiches rédigées par les délégués apparaissent ici." },
  conteste: { titre: "Aucune fiche contestée", texte: "Une fiche contestée revient au délégué pour correction." },
  signe: { titre: "Aucune fiche signée", texte: "Les fiches que vous signez sont archivées ici." },
};

/** Au-delà, le contenu est replié derrière « Voir plus » pour garder une liste lisible. */
const SEUIL_REPLI = 130;

function Meta({ icone, texte }: { icone: IoniconName; texte: string }) {
  return (
    <View style={styles.meta}>
      <Ionicons name={icone} size={13} color={colors.inkMuted} />
      <Text style={styles.metaTexte} numberOfLines={1}>
        {texte}
      </Text>
    </View>
  );
}

function FicheCarte({ f, enCours, onSigner, onContester }: { f: FicheVue; enCours: string | null; onSigner: (f: FicheVue) => void; onContester: (f: FicheVue) => void }) {
  const [ouvert, setOuvert] = useState(false);
  // Contenus notionnels cochés par le délégué (en pastilles), puis son texte libre.
  const cites = contenusDeFiche(f);
  const texteLibre = texteLibreDeFiche(f);
  const long = texteLibre.length > SEUIL_REPLI || cites.length > 2 || !!f.remarques;
  const contenus = ouvert ? cites : cites.slice(0, 2);

  return (
    <Carte style={{ padding: 14 }}>
      {/* En-tête : disque vert uniforme (comme « Mes matières »), matière, puis date, heure et classe en une ligne d'icônes. */}
      <View style={styles.entete}>
        <View style={styles.icone}>
          <Ionicons name={iconeUE(f.seance.ue.code, f.seance.ue.nom)} size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.ue} numberOfLines={2}>
            {f.seance.ue.nom}
          </Text>
          <View style={styles.metas}>
            <Meta icone="calendar-outline" texte={formatJour(f.seance.date)} />
            <Meta icone="time-outline" texte={f.seance.heureDebut} />
            <Meta icone="people-outline" texte={f.seance.classe.nom} />
          </View>
        </View>
      </View>

      {/* Ni pastille de statut ni intitulés de rubrique : l'onglet actif dit déjà « à signer / contestées / signées ». Le
          contenu traité est posé sur un fond doux, comme une note, pour se distinguer de l'en-tête. */}
      <View style={styles.corps}>
        {contenus.length > 0 && (
          <View style={styles.contenus}>
            {contenus.map((c) => (
              <Pastille key={c.id} texte={c.titre} ton="neutre" icone="bookmark-outline" />
            ))}
            {!ouvert && cites.length > contenus.length && <Pastille texte={`+${cites.length - contenus.length}`} ton="neutre" />}
          </View>
        )}

        {texteLibre ? (
          <View style={[styles.note, contenus.length > 0 && { marginTop: 10 }]}>
            <Text style={styles.contenu} numberOfLines={ouvert ? undefined : 3}>
              {texteLibre}
            </Text>
          </View>
        ) : null}

        {ouvert && f.remarques ? (
          <>
            <View style={styles.remarques}>
              <Text style={styles.etiquette}>Remarques du délégué</Text>
              <Text style={styles.contenu}>{f.remarques}</Text>
            </View>
          </>
        ) : null}

        {long && (
          <Pressable onPress={() => {
              animerDepliage();
              setOuvert(!ouvert);
            }}
            hitSlop={8} accessibilityRole="button" style={styles.plus}>
            <Text style={styles.plusTexte}>{ouvert ? "Voir moins" : "Voir plus"}</Text>
            <ChevronDepliant ouvert={ouvert} size={14} color={colors.primary} />
          </Pressable>
        )}
      </View>

      <View style={styles.pied}>
        <Ionicons name="person-circle-outline" size={16} color={colors.inkMuted} />
        <Text style={styles.piedTexte} numberOfLines={2}>
          Rédigée par {f.redacteur.nom} · {formatCourt(f.dateSaisie)}
          {f.statutSignature === "signe" && f.dateSignature ? ` · signée le ${formatCourt(f.dateSignature)}` : ""}
        </Text>
      </View>

      {f.statutSignature === "signe" && f.signature && <BlocSignature signature={f.signature} nom={signataireDe(f).nom} date={f.dateSignature} reference={f.referenceSignature} />}

      {f.statutSignature === "conteste" && f.motifContestation && (
        <View style={styles.motif}>
          <Ionicons name="alert-circle" size={16} color={colors.dangerInk} />
          <Text style={styles.motifTexte}>Contestée : {f.motifContestation}</Text>
        </View>
      )}

      {f.statutSignature === "en_attente" && (
        <View style={styles.actions}>
          <Button label="Signer" icon="pencil" loading={enCours === f.id + "signer"} onPress={() => onSigner(f)} style={{ flex: 1, height: 46 }} />
          {(f.soumissionsRestantes ?? 1) > 0 && <Button label="Contester" variant="outline" tone="danger" onPress={() => onContester(f)} style={{ flex: 1, height: 46 }} />}
        </View>
      )}
    </Carte>
  );
}

/** CU3 - Signer ou contester les fiches de cours rédigées par les délégués. */
export default function FichesScreen() {
  const { donnees, erreur, nature, recharger } = useApi<FicheVue[]>("fiches?statut=toutes");
  const [onglet, setOnglet] = useState<StatutSignature>("en_attente");
  // Un enseignant signe les fiches de plusieurs UE et classes : les mêmes filtres que partout ailleurs.
  const filtres = useFiltresEnseignement();
  const [contestation, setContestation] = useState<FicheVue | null>(null);
  // CU3 : on signe comme sur papier, en traçant sa signature du doigt avant de valider.
  const [aSigner, setASigner] = useState<FicheVue | null>(null);
  const [motif, setMotif] = useState("");
  const [action, setAction] = useState<string | null>(null);
  const [message, setMessage] = useState<{ texte: string; ton: "danger" | "success" } | null>(null);

  const decider = async (f: FicheVue, decision: "signer" | "contester", signature?: { traits: number[][] }) => {
    setMessage(null);
    setAction(f.id + decision);
    try {
      if (decision === "signer") {
        await api(`fiches/${f.id}/signature`, { methode: "POST", corps: signature });
      } else {
        await api(`fiches/${f.id}/contestation`, { methode: "POST", corps: { motif } });
      }
      setMessage({ texte: decision === "signer" ? "Fiche signée." : "Fiche contestée : le délégué va la corriger.", ton: "success" });
      setContestation(null);
      setASigner(null);
      setMotif("");
      await recharger();
    } catch (e) {
      setMessage({ texte: messageErreur(e), ton: "danger" });
    } finally {
      setAction(null);
    }
  };

  const duFiltre = (donnees ?? []).filter((f) => (!filtres.ueId || f.seance.ue.id === filtres.ueId) && (!filtres.classeId || f.seance.classe.id === filtres.classeId));
  const compte = (s: StatutSignature) => duFiltre.filter((f) => f.statutSignature === s).length;
  const liste = duFiltre.filter((f) => f.statutSignature === onglet);
  // La couleur de l'en-tête dit l'état, pas la marque : orange tant qu'il reste des fiches à signer, vert quand tout est signé.
  const accent = compte("en_attente") === 0 ? colors.success : colors.warning;

  return (
    <Ecran onRefresh={recharger}>
      <ScreenHeader title="Fiches de cours" subtitle="Le délégué déclare le contenu traité, vous le validez" />
      <CarteHero style={{ marginBottom: 16 }}>
        <View style={heroStyles.rangee}>
          <View style={styles.cadre}>
            <View style={[styles.coin, styles.coinHG, { borderColor: accent }]} />
            <View style={[styles.coin, styles.coinHD, { borderColor: accent }]} />
            <View style={[styles.coin, styles.coinBD, { borderColor: accent }]} />
            <View style={[styles.coin, styles.coinBG, { borderColor: accent }]} />
            {compte("en_attente") === 0 ? <Ionicons name="checkmark" size={30} color={accent} /> : <Text style={styles.cadreNombre}>{compte("en_attente")}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={heroStyles.surtitre}>Signature des fiches</Text>
            <Text style={heroStyles.titre}>{compte("en_attente") === 0 ? "Rien à signer" : `fiche${compte("en_attente") > 1 ? "s" : ""} à signer`}</Text>
            <Text style={heroStyles.note}>
              {compte("conteste") > 0 ? `${compte("conteste")} contestée${compte("conteste") > 1 ? "s" : ""} en cours de correction` : "Le délégué rédige, vous validez"}
            </Text>
          </View>
        </View>
        <View style={styles.avancement}>
          <View style={styles.avancementPiste}>
            <View style={[styles.avancementJauge, { width: `${duFiltre.length ? Math.round((compte("signe") / duFiltre.length) * 100) : 0}%`, backgroundColor: colors.success }]} />
          </View>
          <Text style={styles.avancementTexte}>
            {compte("signe")}/{duFiltre.length} signées
          </Text>
        </View>
      </CarteHero>

      <View style={styles.onglets}>
        <Segments
          options={[
            { value: "en_attente", label: `À signer (${compte("en_attente")})` },
            { value: "conteste", label: `Contestées (${compte("conteste")})` },
            { value: "signe", label: `Signées (${compte("signe")})` },
          ]}
          selected={onglet}
          onSelect={setOnglet}
        />
      </View>
      {/* UE et classe : deux champs de même largeur sur toute la rangée. */}
      <FiltresEnseignement filtres={filtres} remplir />
      {message && <Bandeau texte={message.texte} ton={message.ton} />}
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!donnees} onReessayer={recharger} />
      {!donnees && !erreur && <Chargement />}
      {donnees && liste.length === 0 && <EmptyState icon="create-outline" title={VIDE[onglet].titre} text={VIDE[onglet].texte} />}
      <View style={{ gap: 12 }}>
        {liste.map((f) => (
          <FicheCarte
            key={f.id}
            f={f}
            enCours={action}
            onSigner={setASigner}
            onContester={(x) => {
              setMotif("");
              setContestation(x);
            }}
          />
        ))}
      </View>

      <FeuilleSignature fiche={aSigner} enCours={action === `${aSigner?.id}signer`} erreur={message?.ton === "danger" ? message.texte : null} onFermer={() => setASigner(null)} onSigner={(signature) => aSigner && decider(aSigner, "signer", signature)} />

      <PopupSheet visible={contestation !== null} title="Contester la fiche" onClose={() => setContestation(null)} maxWidth={380}>
        {contestation && (
          <Text style={styles.feuilleSous}>
            {contestation.seance.ue.nom} · {formatCourt(contestation.seance.date)} · rédigée par {contestation.redacteur.nom}
          </Text>
        )}
        <Input label="Ce qui est inexact (transmis au délégué)" multiline value={motif} onChangeText={setMotif} />
        <View style={[styles.actions, { paddingBottom: 8 }]}>
          <Button label="Annuler" variant="soft" onPress={() => setContestation(null)} style={{ flex: 1 }} />
          <Button label="Contester" tone="danger" disabled={!motif.trim()} loading={action === `${contestation?.id}contester`} onPress={() => contestation && decider(contestation, "contester")} style={{ flex: 1 }} />
        </View>
      </PopupSheet>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  onglets: { marginBottom: 14 },
  // Cadre à quatre coins : le motif « scan » de l'accueil étudiant, ici autour du nombre de fiches à signer.
  cadre: { width: 64, height: 64, alignItems: "center", justifyContent: "center" },
  cadreNombre: { fontFamily: fontFamily.display, fontSize: 30, color: colors.ink, letterSpacing: -1 },
  coin: { position: "absolute", width: 18, height: 18 },
  coinHG: { top: 0, left: 0, borderTopWidth: 3.5, borderLeftWidth: 3.5, borderTopLeftRadius: 12 },
  coinHD: { top: 0, right: 0, borderTopWidth: 3.5, borderRightWidth: 3.5, borderTopRightRadius: 12 },
  coinBD: { bottom: 0, right: 0, borderBottomWidth: 3.5, borderRightWidth: 3.5, borderBottomRightRadius: 12 },
  coinBG: { bottom: 0, left: 0, borderBottomWidth: 3.5, borderLeftWidth: 3.5, borderBottomLeftRadius: 12 },
  avancement: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
  avancementPiste: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  avancementJauge: { height: "100%", borderRadius: 3 },
  avancementTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkSecondary },
  entete: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  icone: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  ue: { fontFamily: fontFamily.bodyBold, fontSize: 15.5, color: colors.ink, letterSpacing: -0.2, lineHeight: 21 },
  metas: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 3 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  metaTexte: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, flexShrink: 1 },
  corps: { overflow: "hidden", marginTop: 12 },
  note: { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 12 },
  remarques: { backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: 12, marginTop: 10, gap: 4 },
  etiquette: { fontFamily: fontFamily.bodyBold, fontSize: 10.5, color: colors.warningInk, textTransform: "uppercase", letterSpacing: 0.7 },
  contenu: { fontFamily: fontFamily.body, fontSize: 14, color: colors.ink, lineHeight: 20 },
  contenus: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  plus: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 10 },
  plusTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: colors.primary },
  pied: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  piedTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted },
  motif: { flexDirection: "row", gap: 8, alignItems: "flex-start", backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 10, marginTop: 10 },
  motifTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.dangerInk, lineHeight: 18 },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  feuilleSous: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary, marginBottom: 14 },
});
