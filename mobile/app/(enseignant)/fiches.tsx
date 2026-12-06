import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BlocSignature } from "@/components/BlocSignature";
import { FeuilleSignature } from "@/components/FeuilleSignature";
import { Button } from "@/components/Button";
import { CarteHero, heroStyles } from "@/components/CarteHero";
import { Chips } from "@/components/Chips";
import { EmptyState } from "@/components/EmptyState";
import { FiltresEnseignement } from "@/components/FiltresEnseignement";
import { Input } from "@/components/Input";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Bandeau, Carte, Chargement, Ecran, Pastille } from "@/components/Ui";
import { api, messageErreur, useApi } from "@/lib/api";
import { useFiltresEnseignement } from "@/lib/filtresEnseignement";
import { formatCourt, formatJour } from "@/lib/dates";
import { iconeUE, teinteUE } from "@/lib/subjectVisuals";
import type { FicheVue, StatutSignature } from "@/lib/types";
import { colors, tints } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const VIDE: Record<StatutSignature, { titre: string; texte: string }> = {
  en_attente: { titre: "Aucune fiche à signer", texte: "Les fiches rédigées par les délégués apparaissent ici." },
  conteste: { titre: "Aucune fiche contestée", texte: "Une fiche contestée revient au délégué pour correction." },
  signe: { titre: "Aucune fiche signée", texte: "Les fiches que vous signez sont archivées ici." },
};

/** Au-delà, le contenu est replié derrière « Voir plus » pour garder une liste lisible. */
const SEUIL_REPLI = 130;

function FicheCarte({ f, enCours, onSigner, onContester }: { f: FicheVue; enCours: string | null; onSigner: (f: FicheVue) => void; onContester: (f: FicheVue) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const tint = tints[teinteUE(f.seance.ue.code)];
  const long = f.contenuTraite.length > SEUIL_REPLI || f.chapitres.length > 2 || !!f.remarques;
  const chapitres = ouvert ? f.chapitres : f.chapitres.slice(0, 2);

  return (
    <Carte>
      <View style={styles.entete}>
        <View style={[styles.icone, { backgroundColor: tint.bg }]}>
          <Ionicons name={iconeUE(f.seance.ue.code)} size={20} color={tint.fg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.ue}>{f.seance.ue.nom}</Text>
          <Text style={styles.meta}>
            {formatJour(f.seance.date)} · {f.seance.heureDebut}
          </Text>
          <Text style={styles.meta}>{f.seance.classe.nom}</Text>
        </View>
      </View>

      {/* Ni pastille de statut ni intitulés de rubrique : l'onglet actif dit déjà « à signer / contestées / signées », et le
          contenu se reconnaît sans étiquette répétée sur chaque carte. */}
      <View style={styles.corps}>
        <Text style={styles.contenu} numberOfLines={ouvert ? undefined : 3}>
          {f.contenuTraite}
        </Text>

        {chapitres.length > 0 && (
          <>
            <View style={[styles.chapitres, { marginTop: 12 }]}>
              {chapitres.map((c) => (
                <Pastille key={c.id} texte={c.titre} ton="neutre" icone="bookmark-outline" />
              ))}
              {!ouvert && f.chapitres.length > chapitres.length && <Pastille texte={`+${f.chapitres.length - chapitres.length}`} ton="neutre" />}
            </View>
          </>
        )}

        {ouvert && f.remarques ? (
          <>
            <Text style={[styles.etiquette, { marginTop: 12 }]}>Remarques du délégué</Text>
            <Text style={styles.contenu}>{f.remarques}</Text>
          </>
        ) : null}

        {long && (
          <Pressable onPress={() => setOuvert(!ouvert)} hitSlop={8} accessibilityRole="button" style={styles.plus}>
            <Text style={styles.plusTexte}>{ouvert ? "Voir moins" : "Voir plus"}</Text>
            <Ionicons name={ouvert ? "chevron-up" : "chevron-down"} size={14} color={colors.primary} />
          </Pressable>
        )}
      </View>

      <Text style={styles.pied}>
        Rédigée par {f.redacteur.nom} · {formatCourt(f.dateSaisie)}
        {f.statutSignature === "signe" && f.dateSignature ? ` · signée le ${formatCourt(f.dateSignature)}` : ""}
      </Text>

      {f.statutSignature === "signe" && f.signature && <BlocSignature signature={f.signature} nom={f.signataire.nom} date={f.dateSignature} reference={f.referenceSignature} />}

      {f.statutSignature === "conteste" && f.motifContestation && (
        <View style={styles.motif}>
          <Ionicons name="alert-circle" size={16} color={colors.dangerInk} />
          <Text style={styles.motifTexte}>Contestée : {f.motifContestation}</Text>
        </View>
      )}

      {f.statutSignature === "en_attente" && (
        <View style={styles.actions}>
          <Button label="Signer" icon="pencil" loading={enCours === f.id + "signer"} onPress={() => onSigner(f)} style={{ flex: 1, height: 46 }} />
          <Button label="Contester" variant="outline" tone="danger" onPress={() => onContester(f)} style={{ flex: 1, height: 46 }} />
        </View>
      )}
    </Carte>
  );
}

/** CU7 - Signer ou contester les fiches de cours rédigées par les délégués. */
export default function FichesScreen() {
  const { donnees, erreur, chargement, recharger } = useApi<FicheVue[]>("fiches?statut=toutes");
  const [onglet, setOnglet] = useState<StatutSignature>("en_attente");
  // Un enseignant signe les fiches de plusieurs UE et classes : les mêmes filtres que partout ailleurs.
  const filtres = useFiltresEnseignement();
  const [contestation, setContestation] = useState<FicheVue | null>(null);
  // CU7 : on signe comme sur papier, en traçant sa signature du doigt avant de valider.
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
    <Ecran onRefresh={recharger} refreshing={chargement && donnees !== null}>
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

      <View style={styles.filtres}>
        <Chips
          options={[
            { value: "en_attente", label: `À signer (${compte("en_attente")})` },
            { value: "conteste", label: `Contestées (${compte("conteste")})` },
            { value: "signe", label: `Signées (${compte("signe")})` },
          ]}
          selected={onglet}
          onSelect={setOnglet}
        />
      </View>
      <FiltresEnseignement filtres={filtres} />
      {message && <Bandeau texte={message.texte} ton={message.ton} />}
      {erreur && <Bandeau texte={erreur} />}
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

      <Modal visible={contestation !== null} transparent animationType="slide" onRequestClose={() => setContestation(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.fond}>
          <View style={styles.feuille}>
            <View style={styles.poignee} />
            <Text style={styles.feuilleTitre}>Contester la fiche</Text>
            {contestation && (
              <Text style={styles.feuilleSous}>
                {contestation.seance.ue.nom} · {formatCourt(contestation.seance.date)} · rédigée par {contestation.redacteur.nom}
              </Text>
            )}
            <Input label="Ce qui est inexact (transmis au délégué)" multiline value={motif} onChangeText={setMotif} />
            <View style={styles.actions}>
              <Button label="Annuler" variant="soft" onPress={() => setContestation(null)} style={{ flex: 1 }} />
              <Button label="Contester" tone="danger" disabled={!motif.trim()} loading={action === `${contestation?.id}contester`} onPress={() => contestation && decider(contestation, "contester")} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  filtres: { gap: 8 },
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
  icone: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  ue: { fontFamily: fontFamily.bodyBold, fontSize: 15.5, color: colors.ink },
  meta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 2 },
  corps: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  etiquette: { fontFamily: fontFamily.bodyBold, fontSize: 10.5, color: colors.inkMuted, textTransform: "uppercase", letterSpacing: 0.7, marginBottom: 4 },
  contenu: { fontFamily: fontFamily.body, fontSize: 14, color: colors.ink, lineHeight: 20 },
  chapitres: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  plus: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 10 },
  plusTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: colors.primary },
  pied: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted, marginTop: 12 },
  motif: { flexDirection: "row", gap: 8, alignItems: "flex-start", backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 10, marginTop: 10 },
  motifTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.dangerInk, lineHeight: 18 },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  fond: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  feuille: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 20, paddingBottom: 36 },
  poignee: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 14 },
  feuilleTitre: { fontFamily: fontFamily.bodyBold, fontSize: 19, color: colors.ink },
  feuilleSous: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary, marginTop: 3, marginBottom: 14 },
});
