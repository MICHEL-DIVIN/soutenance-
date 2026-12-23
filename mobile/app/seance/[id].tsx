import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams } from "expo-router";
import QRCode from "react-native-qrcode-svg";
import { Ionicons } from "@expo/vector-icons";
import { Avatar } from "@/components/Avatar";
import { BlocSignature } from "@/components/BlocSignature";
import { Button } from "@/components/Button";
import { Chips } from "@/components/Chips";
import { EmptyState } from "@/components/EmptyState";
import { FeuilleSignature } from "@/components/FeuilleSignature";
import { ScreenHeader } from "@/components/ScreenHeader";
import { TuilesChiffres } from "@/components/TuilesChiffres";
import { Bandeau, Carte, Chargement, Ecran, Pastille, PastilleJustificatif, PastillePresence, PastilleSeance, PastilleSignature } from "@/components/Ui";
import { api, messageErreur, useApi } from "@/lib/api";
import { contenusDeFiche, signataireDe, texteLibreDeFiche } from "@/lib/contenus";
import { useSession } from "@/lib/session";
import { EtatErreur } from "@/components/EtatErreur";
import { dateHeure, formatJour, peutDemarrer } from "@/lib/dates";
import { qrLocal } from "@/lib/qrHorsLigne";
import { lireSecretSeance, memoriserSecretSeance, oublierSecretSeance } from "@/lib/qrCache";
import { useEnLigne } from "@/lib/reseau";
import { iconeUE, teinteUE } from "@/lib/subjectVisuals";
import type { FeuilleAppel, FicheVue, LigneAppel, QRCourant } from "@/lib/types";
import { colors, tints } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

/** CU9 hors ligne : régénère localement le contenu/l'expiration du QR à partir du secret mis en cache, sans
 * aucun appel réseau - `null` tant que le secret n'est pas encore connu (ni provenant du fetch en ligne, ni du
 * cache local d'une lecture précédente). */
function useQrHorsLigne(actif: boolean, seanceId: string | undefined, secretSeance: string | null): { contenu: string; genereA: string; expireA: string } | null {
  const [local, setLocal] = useState<{ contenu: string; genereA: string; expireA: string } | null>(null);
  useEffect(() => {
    if (!actif || !seanceId || !secretSeance) {
      setLocal(null);
      return;
    }
    const maj = () => {
      const q = qrLocal(secretSeance, seanceId);
      setLocal({ contenu: q.contenu, genereA: q.genereA.toISOString(), expireA: q.expireA.toISOString() });
    };
    maj();
    const id = setInterval(maj, 1_000);
    return () => clearInterval(id);
  }, [actif, seanceId, secretSeance]);
  return local;
}

function useSecondesRestantes(expireA: string | null | undefined) {
  const [restant, setRestant] = useState(30);
  useEffect(() => {
    if (!expireA) return;
    const maj = () => setRestant(Math.max(0, Math.ceil((new Date(expireA).getTime() - Date.now()) / 1000)));
    maj();
    const id = setInterval(maj, 500);
    return () => clearInterval(id);
  }, [expireA]);
  return restant;
}

/** CU9 - QR dynamique renouvelé toutes les 30 s ; affichable en plein écran sur la tablette ou le téléphone. */
function BlocQR({ qr, taille, surFondBleu = false }: { qr: QRCourant | null; taille: number; surFondBleu?: boolean }) {
  const restant = useSecondesRestantes(qr?.expireA);
  if (!qr?.contenu) return surFondBleu ? <ActivityIndicator color={colors.white} style={{ height: taille }} /> : <Chargement />;
  return (
    <View style={{ alignItems: "center", gap: 12 }}>
      <View style={styles.qr}>
        <QRCode value={qr.contenu} size={taille} color={colors.ink} backgroundColor={colors.white} />
      </View>
      <View style={styles.compte}>
        <Ionicons name="refresh" size={15} color={surFondBleu ? colors.white : restant <= 5 ? colors.warning : colors.primary} />
        <Text style={[styles.compteTexte, surFondBleu && { color: colors.white }]}>Nouveau code dans {restant} s</Text>
      </View>
    </View>
  );
}

const DELAI_SAISIE_MS = 24 * 3600_000;

type FiltreAppel = "tous" | "non_pointes" | "presents" | "absents";

export default function SeanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const [enCours, setEnCours] = useState(false);
  const { donnees: appel, erreur, nature, recharger } = useApi<FeuilleAppel>(`seances/${id}/appel`, enCours ? 4_000 : undefined);
  const seance = appel?.seance;
  const { donnees: qr, recharger: rechargerQR } = useApi<QRCourant>(enCours ? `seances/${id}/qr` : null, 2_000);

  // --- CU9 hors ligne : mémorise le secret dès qu'il est connu, régénère le QR localement si le réseau tombe.
  const horsLigne = !useEnLigne();
  const [dernierQrConnu, setDernierQrConnu] = useState<QRCourant | null>(null);
  const [secretCache, setSecretCache] = useState<string | null>(null);
  useEffect(() => {
    if (qr) setDernierQrConnu(qr);
  }, [qr]);
  useEffect(() => {
    if (!id) return;
    if (qr?.secretSeance) {
      setSecretCache(qr.secretSeance);
      void memoriserSecretSeance(id, qr.secretSeance);
    } else if (horsLigne) {
      void lireSecretSeance(id).then(setSecretCache);
    }
  }, [id, qr?.secretSeance, horsLigne]);
  useEffect(() => {
    if (id && (seance?.statut === "effectuee" || seance?.statut === "annulee")) void oublierSecretSeance(id);
  }, [id, seance?.statut]);
  const qrGenereLocalement = useQrHorsLigne(horsLigne, id, secretCache);
  // Séance dépassée localement (l'horloge du téléphone, pas le réseau) : on gèle l'affichage plutôt que de
  // continuer à générer des QR après l'heure de fin prévue, cohérent avec la clôture auto côté serveur.
  const seanceDepasseeHorsLigne = horsLigne && !!seance && Date.now() >= dateHeure(seance.date, seance.heureFin).getTime();
  const qrAffiche: QRCourant | null = !horsLigne
    ? qr
    : seanceDepasseeHorsLigne
      ? null
      : qrGenereLocalement && dernierQrConnu
        ? { ...dernierQrConnu, contenu: qrGenereLocalement.contenu, genereA: qrGenereLocalement.genereA, expireA: qrGenereLocalement.expireA }
        : null;

  // CU3 : une fois la séance effectuée, la fiche rédigée par le délégué se lit et se signe ici même.
  const { donnees: fiche, recharger: rechargerFiche } = useApi<FicheVue>(seance?.statut === "effectuee" && seance.fiche ? `seances/${id}/fiche` : null);
  const [aSigner, setASigner] = useState<FicheVue | null>(null);
  const { profil } = useSession();
  const [pleinEcran, setPleinEcran] = useState(false);
  const [filtreChoisi, setFiltreChoisi] = useState<FiltreAppel | null>(null);
  const [action, setAction] = useState<string | null>(null);
  // Étudiants pour lesquels « Sans téléphone » est coché avant le marquage présent (CU11).
  const [sansTelephone, setSansTelephone] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ texte: string; ton: "danger" | "success" } | null>(null);

  useEffect(() => {
    setEnCours(seance?.statut === "en_cours");
  }, [seance?.statut]);

  if (erreur && !appel)
    return (
      <Ecran onRefresh={recharger}>
        <ScreenHeader back title="Séance" />
        <EtatErreur nature={nature ?? "inattendue"} message={erreur} onReessayer={recharger} titre={nature === "introuvable" ? "Séance introuvable" : undefined} />
      </Ecran>
    );
  if (!appel || !seance) return <Ecran><Chargement /></Ecran>;

  const executer = async (cle: string, chemin: string, corps?: unknown, succes?: (r: never) => string) => {
    setMessage(null);
    setAction(cle);
    try {
      const r = await api<never>(chemin, { methode: "POST", corps });
      if (succes) setMessage({ texte: succes(r), ton: "success" });
      await recharger();
      await rechargerQR();
      return true;
    } catch (e) {
      setMessage({ texte: messageErreur(e), ton: "danger" });
      return false;
    } finally {
      setAction(null);
    }
  };

  const signerFiche = async (signature: { traits: number[][] }) => {
    if (!aSigner) return;
    const signee = await executer("signature", `fiches/${aSigner.id}/signature`, signature, () => "Fiche signée : elle alimente la progression et le cahier de texte.");
    if (!signee) return;
    setASigner(null);
    await rechargerFiche();
  };

  const cloturer = () => {
    const nonPointes = appel.lignes.filter((l) => !l.presence).length;
    Alert.alert("Clôturer la séance ?", `Le QR sera désactivé et ${nonPointes} étudiant(s) non pointé(s) seront enregistrés absents ; leurs parents seront notifiés.`, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Clôturer",
        style: "destructive",
        onPress: () => executer("cloture", `seances/${id}/cloture`, undefined, (r: { absencesCreees: number }) => `Séance clôturée : ${r.absencesCreees} absence(s) enregistrée(s).`),
      },
    ]);
  };

  const saisieOuverte =
    seance.statut === "en_cours" || (seance.statut === "effectuee" && !!seance.horodatageCloture && Date.now() - new Date(seance.horodatageCloture).getTime() <= DELAI_SAISIE_MS);
  const modifiable = (l: LigneAppel) => saisieOuverte && !(l.presence?.statut === "present" && l.presence.modeValidation === "automatique") && l.presence?.statut !== "absent_justifie";
  const marquer = (l: LigneAppel, statut: "present" | "absent") =>
    executer(
      `${l.etudiantId}-${statut}`,
      `seances/${id}/presences`,
      { etudiantId: l.etudiantId, statut, sansTelephone: statut === "present" && sansTelephone.has(l.etudiantId) },
      (r: { parentsNotifies: number }) => `${l.prenom} ${l.nom} : ${statut === "present" ? "présent" : "absent"}${r.parentsNotifies ? " (parent notifié)" : ""}.`
    );
  const basculerSansTelephone = (etudiantId: string) =>
    setSansTelephone((actuel) => {
      const suivant = new Set(actuel);
      if (!suivant.delete(etudiantId)) suivant.add(etudiantId);
      return suivant;
    });
  const presents = appel.lignes.filter((l) => l.presence?.statut === "present").length;
  const absents = appel.lignes.filter((l) => l.presence && l.presence.statut !== "present").length;
  const nonPointes = appel.lignes.length - presents - absents;
  // CU11 : pendant la séance, on regarde d'abord les étudiants qui ne se sont pas signalés.
  const filtre = filtreChoisi ?? (seance.statut === "en_cours" && nonPointes > 0 ? "non_pointes" : "tous");
  const lignes = appel.lignes.filter((l) => (filtre === "non_pointes" ? !l.presence : filtre === "presents" ? l.presence?.statut === "present" : filtre === "absents" ? l.presence && l.presence.statut !== "present" : true));
  const tint = tints[teinteUE(seance.ue.code)];
  const progression = appel.lignes.length ? (presents / appel.lignes.length) * 100 : 0;

  return (
    <Ecran onRefresh={recharger} bas={40}>
      <ScreenHeader back title={seance.ue.nom} subtitle={`${formatJour(seance.date)} · ${seance.heureDebut}–${seance.heureFin}`} />
      <View style={styles.resume}>
        <View style={[styles.resumeIcone, { backgroundColor: tint.bg }]}>
          <Ionicons name={iconeUE(seance.ue.code, seance.ue.nom)} size={20} color={tint.fg} />
        </View>
        <Text style={styles.resumeTexte} numberOfLines={1}>
          {seance.classe.nom} · {seance.salle?.nom ?? "Salle à définir"}
        </Text>
        <PastilleSeance statut={seance.statut} nonAssuree={seance.nonAssuree} />
      </View>
      {message && <Bandeau texte={message.texte} ton={message.ton} />}
      {seance.clotureAutomatique && <Bandeau ton="warning" texte="Séance clôturée automatiquement à l'heure de fin : vous pouvez requalifier les absences pendant 24 h." />}

      {seance.nonAssuree && <Bandeau texte="Séance non assurée : elle n'a pas été démarrée avant son heure de fin. La direction en est informée et peut programmer un rattrapage." />}
      {seance.statut === "prevue" && !seance.nonAssuree && (
        <Carte style={{ marginBottom: 18 }}>
          <Text style={styles.info}>Démarrer la séance ouvre le pointage : le QR apparaît et se renouvelle toutes les 30 secondes. L&apos;heure de démarrage vaut preuve de votre présence.</Text>
          <Button label="Démarrer la séance" icon="play" disabled={!peutDemarrer(seance)} loading={action === "demarrer"} onPress={() => executer("demarrer", `seances/${id}/demarrage`, undefined, () => "Séance démarrée.")} style={{ marginTop: 12 }} />
          {!peutDemarrer(seance) && <Text style={styles.note}>Possible le jour même, dès 30 minutes avant le début.</Text>}
        </Carte>
      )}

      {horsLigne && seance.statut === "en_cours" && !seanceDepasseeHorsLigne && (
        <Bandeau ton="warning" texte="Hors ligne : le QR continue de tourner localement. Les présences scannées seront revalidées à la reconnexion." />
      )}
      {horsLigne && seanceDepasseeHorsLigne && <Bandeau ton="warning" texte="Séance terminée pendant la coupure réseau : le QR est arrêté, en attente de la clôture officielle au retour du réseau." />}

      {seance.statut === "en_cours" && (
        <View style={styles.hero}>
          <Text style={styles.heroSurtitre}>QR de pointage</Text>
          <BlocQR qr={qrAffiche} taille={Math.min(width - 140, 210)} />
          <Text style={styles.heroCompteur}>
            {presents} / {appel.lignes.length} présents
          </Text>
          <View style={styles.heroPiste}>
            <View style={[styles.heroJauge, { width: `${progression}%` }]} />
          </View>
          <View style={styles.actions}>
            <Button label="Plein écran" variant="soft" icon="expand-outline" onPress={() => setPleinEcran(true)} style={{ flex: 1 }} />
            <Button label="Clôturer" tone="danger" icon="stop" loading={action === "cloture"} onPress={cloturer} style={{ flex: 1 }} />
          </View>
        </View>
      )}

      {seance.statut !== "prevue" && seance.statut !== "annulee" && (
        <TuilesChiffres
          tuiles={[
            { valeur: String(presents), libelle: presents > 1 ? "présents" : "présent", couleur: presents > 0 ? colors.success : undefined },
            { valeur: String(absents), libelle: absents > 1 ? "absents" : "absent", couleur: absents > 0 ? colors.danger : undefined },
            { valeur: String(nonPointes), libelle: "non pointés", couleur: nonPointes > 0 ? colors.warning : undefined },
          ]}
        />
      )}

      {seance.statut === "effectuee" && (
        <Carte style={{ marginBottom: 20 }}>
          <View style={styles.ficheEntete}>
            <Text style={styles.section}>Fiche de cours</Text>
            {seance.fiche && <PastilleSignature statut={seance.fiche.statut} />}
          </View>
          {!seance.fiche ? (
            <Text style={styles.info}>Le délégué n&apos;a pas encore rédigé la fiche de cette séance. Elle apparaîtra ici pour que vous la signiez.</Text>
          ) : !fiche ? (
            <Chargement />
          ) : (
            <>
              {contenusDeFiche(fiche).length > 0 && (
                <View style={styles.contenus}>
                  {contenusDeFiche(fiche).map((c) => (
                    <Pastille key={c.id} texte={c.titre} ton="neutre" icone="bookmark-outline" />
                  ))}
                </View>
              )}
              {texteLibreDeFiche(fiche) ? <Text style={styles.ficheContenu}>{texteLibreDeFiche(fiche)}</Text> : null}
              {/* Seul l'enseignant qui a fait la séance (celui du créneau) signe la fiche. */}
              {fiche.statutSignature === "en_attente" &&
                (!profil || signataireDe(fiche).id === profil.id ? (
                  <Button label="Lire et signer" icon="pencil" onPress={() => setASigner(fiche)} style={{ marginTop: 14 }} />
                ) : (
                  <Text style={styles.info}>À signer par {signataireDe(fiche).nom}, qui a fait la séance.</Text>
                ))}
              {fiche.statutSignature === "signe" && fiche.signature && <BlocSignature signature={fiche.signature} nom={signataireDe(fiche).nom} date={fiche.dateSignature} reference={fiche.referenceSignature} />}
              {fiche.statutSignature === "conteste" && fiche.motifContestation && <Text style={styles.ficheMotif}>Contestée : {fiche.motifContestation}</Text>}
            </>
          )}
        </Carte>
      )}

      <View style={styles.sectionEntete}>
        <Text style={styles.section}>Feuille d&apos;appel</Text>
        <Text style={styles.sectionNb}>{appel.lignes.length} étudiants</Text>
      </View>
      <View style={{ marginBottom: 12 }}>
        <Chips pilule
          options={[
            { value: "tous", label: `Tous (${appel.lignes.length})` },
            { value: "non_pointes", label: `Non pointés (${nonPointes})` },
            { value: "presents", label: `Présents (${presents})` },
            { value: "absents", label: `Absents (${absents})` },
          ]}
          selected={filtre}
          onSelect={setFiltreChoisi}
        />
      </View>
      {lignes.length === 0 && <EmptyState icon="checkmark-done-outline" title={filtre === "non_pointes" ? "Tous les étudiants sont pointés" : "Aucun étudiant dans cette catégorie"} />}
      {lignes.length > 0 && (
        <Carte style={{ paddingVertical: 4, shadowOpacity: 0, elevation: 0 }}>
          {lignes.map((l, i) => (
            <View key={l.etudiantId} style={[styles.ligne, i > 0 && styles.separateur]}>
              <Avatar name={`${l.prenom} ${l.nom}`} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nom} numberOfLines={1}>
                  {l.nom} {l.prenom}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {l.presence
                    ? `${l.presence.modeValidation === "manuel" ? "Saisie manuelle" : l.presence.modeValidation === "automatique_differe" ? "Scan hors ligne" : l.presence.statut === "present" ? "Scan du QR" : "Constaté à la clôture"}${l.presence.sansTelephone ? " · sans téléphone" : ""} · ${l.presence.heureValidation}`
                    : "Non pointé"}
                </Text>
                {l.presence?.justificatif && (
                  <View style={{ marginTop: 4 }}>
                    <PastilleJustificatif statut={l.presence.justificatif} />
                  </View>
                )}
              </View>
              {/* Attention par exception : un présent se lit à sa coche, seuls les absents portent une pastille. */}
              {l.presence &&
                (l.presence.statut === "present" ? (
                  <Ionicons name="checkmark-circle" size={22} color={colors.success} accessibilityLabel="Présent" />
                ) : (
                  <PastillePresence statut={l.presence.statut} />
                ))}
              {modifiable(l) && (
                <View style={styles.boutons}>
                  {l.presence?.statut !== "present" && (
                    <Pressable
                      onPress={() => basculerSansTelephone(l.etudiantId)}
                      style={[styles.rond, sansTelephone.has(l.etudiantId) && { backgroundColor: colors.primarySoftStrong }]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: sansTelephone.has(l.etudiantId) }}
                      accessibilityLabel={`${l.prenom} n'a pas de téléphone`}
                    >
                      <Ionicons
                        name={sansTelephone.has(l.etudiantId) ? "phone-portrait" : "phone-portrait-outline"}
                        size={18}
                        color={sansTelephone.has(l.etudiantId) ? colors.primary : colors.inkMuted}
                      />
                    </Pressable>
                  )}
                  {l.presence?.statut !== "present" && (
                    <Pressable onPress={() => marquer(l, "present")} style={[styles.rond, { backgroundColor: colors.successSoft }]} accessibilityLabel={`Marquer ${l.prenom} présent`}>
                      <Ionicons name="checkmark" size={18} color={colors.successInk} />
                    </Pressable>
                  )}
                  {l.presence?.statut !== "absent" && (
                    <Pressable onPress={() => marquer(l, "absent")} style={[styles.rond, { backgroundColor: colors.dangerSoft }]} accessibilityLabel={`Marquer ${l.prenom} absent`}>
                      <Ionicons name="close" size={18} color={colors.dangerInk} />
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          ))}
        </Carte>
      )}

      <FeuilleSignature fiche={aSigner} enCours={action === "signature"} erreur={message?.ton === "danger" ? message.texte : null} onFermer={() => setASigner(null)} onSigner={signerFiche} />

      <Modal visible={pleinEcran} animationType="fade" onRequestClose={() => setPleinEcran(false)}>
        <View style={styles.plein}>
          <Pressable onPress={() => setPleinEcran(false)} style={styles.fermer} accessibilityLabel="Quitter le plein écran">
            <Ionicons name="close" size={24} color={colors.ink} />
          </Pressable>
          <Text style={styles.pleinTitre}>{seance.ue.nom}</Text>
          <Text style={styles.meta}>
            {seance.classe.nom} · {seance.salle?.nom ?? "Salle à définir"}
          </Text>
          {horsLigne && <Bandeau ton="warning" texte="Hors ligne : QR généré localement." />}
          <View style={{ marginTop: 20 }}>
            <BlocQR qr={qrAffiche} taille={Math.min(width - 60, 360)} />
          </View>
          <Text style={styles.compteur}>
            {qrAffiche?.nbPresents ?? presents} / {qrAffiche?.nbInscrits ?? appel.lignes.length} présents
          </Text>
        </View>
      </Modal>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  info: { fontFamily: fontFamily.body, fontSize: 14, color: colors.inkSecondary, lineHeight: 20 },
  note: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, textAlign: "center", marginTop: 8 },
  resume: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 },
  resumeIcone: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  resumeTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 14, color: colors.inkSecondary },
  qr: { padding: 14, borderRadius: radius.lg, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  compte: { flexDirection: "row", alignItems: "center", gap: 6 },
  compteTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkSecondary },
  compteur: { fontFamily: fontFamily.bodyBold, fontSize: 20, color: colors.ink, marginTop: 12 },
  // Surface du QR claire pour conserver un contraste de scan fiable.
  hero: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 16, alignItems: "center", marginBottom: 16 },
  heroSurtitre: { fontFamily: fontFamily.bodySemiBold, fontSize: 11, color: colors.primaryDark, textTransform: "uppercase", letterSpacing: 0.7, marginBottom: 12 },
  heroCompteur: { fontFamily: fontFamily.bodyBold, fontSize: 22, color: colors.ink, marginTop: 14, letterSpacing: -0.3 },
  heroPiste: { alignSelf: "stretch", height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden", marginTop: 10 },
  heroJauge: { height: "100%", borderRadius: 3, backgroundColor: colors.primary },
  actions: { flexDirection: "row", gap: 10, marginTop: 16, alignSelf: "stretch" },
  ficheEntete: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 },
  contenus: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  ficheContenu: { fontFamily: fontFamily.body, fontSize: 14, color: colors.ink, lineHeight: 20 },
  ficheMotif: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.dangerInk, marginTop: 10 },
  sectionEntete: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 },
  section: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3 },
  sectionNb: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkMuted },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11 },
  separateur: { borderTopWidth: 1, borderTopColor: colors.line },
  nom: { fontFamily: fontFamily.bodySemiBold, fontSize: 14.5, color: colors.ink },
  meta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 1 },
  boutons: { flexDirection: "row", gap: 6 },
  rond: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  plein: { flex: 1, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center", padding: 24 },
  fermer: { position: "absolute", top: 50, right: 24, width: 46, height: 46, borderRadius: 23, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  pleinTitre: { fontFamily: fontFamily.bodyBold, fontSize: 22, color: colors.ink, textAlign: "center" },
});
