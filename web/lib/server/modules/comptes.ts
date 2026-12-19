import { estTelephoneValide, MESSAGE_FORMAT_TELEPHONE } from "@/lib/telephone";
import { NextResponse } from "next/server";
import type { EtudiantVue, ReponseSms } from "@/lib/api-types";
import {
  COOKIE_SESSION,
  ErreurApi,
  conflit,
  exigerRole,
  exigerUtilisateur,
  introuvable,
  invalide,
  profilDe,
  rolesDe,
  texte,
  type Contexte,
  type Route,
} from "../contexte";
import { ecrire, lire, type Base, type CodeVerification, type UtilisateurStocke } from "../db";
import { envoyerSms, expedier, statutEnvoi } from "../notifications";
import {
  codeUsageUnique,
  erreurRobustesse,
  hacherMotDePasse,
  nouveauJeton,
  nouvelId,
  normaliserTelephone,
  verifierMotDePasse,
} from "../securite";
import { enseignantRef, etudiantVue } from "../vues";

const DUREE_CODE_MS = 10 * 60_000;
const DUREE_COOKIE_S = 7 * 24 * 3600;

function exigerRobustesse(motDePasse: string) {
  const erreur = erreurRobustesse(motDePasse);
  if (erreur) throw invalide(erreur);
}

function verifierFormatTelephone(contact: string): string {
  const normalise = normaliserTelephone(contact);
  if (!estTelephoneValide(normalise)) throw invalide(MESSAGE_FORMAT_TELEPHONE);
  return normalise;
}

export function telephoneDejaUtilise(base: Base, contact: string, saufId?: string): boolean {
  const cible = normaliserTelephone(contact);
  return base.utilisateurs.some((u) => u.id !== saufId && normaliserTelephone(u.contact) === cible);
}

function ouvrirSession(base: Base, utilisateur: UtilisateurStocke, client: "web" | "mobile", maintenant: Date) {
  const token = nouveauJeton();
  base.sessions.push({ token, utilisateurId: utilisateur.id, client, creeLe: maintenant.toISOString() });
  utilisateur.dernierAcces = maintenant.toISOString();
  return token;
}

function reponseSession(base: Base, utilisateur: UtilisateurStocke, token: string, client: "web" | "mobile", aujourdhui: string) {
  const profil = profilDe(base, utilisateur, aujourdhui);
  if (client === "mobile") return NextResponse.json({ profil, token });
  const reponse = NextResponse.json({ profil });
  reponse.cookies.set(COOKIE_SESSION, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: DUREE_COOKIE_S });
  return reponse;
}

/** État d'un SMS tel que le voit l'utilisateur qui l'a provoqué : jamais son contenu (code, mot de passe temporaire). */
function etatSms(envoiId: string): ReponseSms["sms"] {
  const { destinataire, statut, erreur } = statutEnvoi(envoiId);
  return { destinataire, statut, erreur };
}

const MESSAGE_ECHEC_SMS = "Le SMS n'a pas pu être envoyé";

function consommerCode(base: Base, utilisateurId: string, objet: CodeVerification["objet"], saisi: string, maintenant: Date): CodeVerification {
  const code = [...base.codes]
    .reverse()
    .find((c) => c.utilisateurId === utilisateurId && c.objet === objet && !c.utilise);
  const echec = new ErreurApi(400, "Code erroné ou expiré. Vous pouvez demander un nouveau code.", "CODE_INVALIDE");
  if (!code || new Date(code.expireA).getTime() < maintenant.getTime() || code.tentatives >= 5) throw echec;
  if (code.code !== saisi.trim()) {
    code.tentatives++;
    throw echec;
  }
  code.utilise = true;
  return code;
}

// CU1 - S'authentifier
function connexion(ctx: Contexte) {
  const identifiant = texte(ctx, "identifiant");
  const motDePasse = texte(ctx, "motDePasse");
  const client = ctx.corps.client === "mobile" ? "mobile" : "web";
  return ecrire((base) => {
    const utilisateur = base.utilisateurs.find((u) => u.identifiant.toLowerCase() === identifiant.toLowerCase());
    if (utilisateur?.statutCompte === "en_attente_activation") {
      throw new ErreurApi(403, "Ce compte n'est pas encore activé : activez-le depuis l'application mobile avec votre matricule.", "COMPTE_NON_ACTIVE");
    }
    if (!utilisateur || !verifierMotDePasse(motDePasse, utilisateur.motDePasseHash)) {
      throw new ErreurApi(401, "Identifiant ou mot de passe incorrect.", "IDENTIFIANTS_INCORRECTS");
    }
    if (utilisateur.statutCompte === "suspendu") {
      throw new ErreurApi(403, "Votre compte est suspendu. Rapprochez-vous de la Scolarité.", "COMPTE_SUSPENDU");
    }
    if (client === "mobile" && utilisateur.type === "personnel") {
      throw new ErreurApi(403, "Les services de la scolarité et des affaires pédagogiques utilisent uniquement l'application web.", "CLIENT_NON_AUTORISE");
    }
    const token = ouvrirSession(base, utilisateur, client, ctx.maintenant);
    return reponseSession(base, utilisateur, token, client, ctx.aujourdhui);
  });
}

function deconnexion(ctx: Contexte) {
  ecrire((base) => {
    base.sessions = base.sessions.filter((s) => s.token !== ctx.token);
  });
  const reponse = NextResponse.json({ ok: true });
  reponse.cookies.set(COOKIE_SESSION, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return reponse;
}

function moi(ctx: Contexte) {
  const utilisateur = exigerUtilisateur(ctx);
  return lire((base) => ({ profil: profilDe(base, utilisateur, ctx.aujourdhui), roles: rolesDe(utilisateur) }));
}

// CU24 - Activer son compte (mobile uniquement : l'appareil est associé à l'activation)
function activation(ctx: Contexte) {
  const matricule = texte(ctx, "matricule");
  const contact = texte(ctx, "contact");
  const motDePasse = texte(ctx, "motDePasse");
  const identifiantAppareil = texte(ctx, "identifiantAppareil");
  exigerRobustesse(motDePasse);
  return ecrire((base) => {
    const etudiant = base.utilisateurs.find((u) => u.type === "etudiant" && u.matricule.toLowerCase() === matricule.toLowerCase());
    if (!etudiant || etudiant.statutCompte !== "en_attente_activation") {
      throw new ErreurApi(400, "Matricule inconnu ou compte déjà activé.", "ACTIVATION_IMPOSSIBLE");
    }
    if (normaliserTelephone(etudiant.contact) !== normaliserTelephone(contact)) {
      throw new ErreurApi(400, "Ce numéro ne correspond pas à celui enregistré à l'inscription. Contactez la Scolarité.", "TELEPHONE_DIFFERENT");
    }
    etudiant.motDePasseHash = hacherMotDePasse(motDePasse);
    etudiant.statutCompte = "actif";
    etudiant.identifiantAppareil = identifiantAppareil;
    const token = ouvrirSession(base, etudiant, "mobile", ctx.maintenant);
    return reponseSession(base, etudiant, token, "mobile", ctx.aujourdhui);
  });
}

// CU25 - Changer son mot de passe
function changerMotDePasse(ctx: Contexte) {
  const utilisateur = exigerUtilisateur(ctx);
  const actuel = texte(ctx, "actuel");
  const nouveau = texte(ctx, "nouveau");
  exigerRobustesse(nouveau);
  if (actuel === nouveau) throw invalide("Le nouveau mot de passe doit être différent de l'actuel.");
  ecrire((base) => {
    const u = base.utilisateurs.find((x) => x.id === utilisateur.id)!;
    if (!verifierMotDePasse(actuel, u.motDePasseHash)) throw new ErreurApi(400, "Mot de passe actuel erroné.", "MOT_DE_PASSE_ERRONE");
    u.motDePasseHash = hacherMotDePasse(nouveau);
    u.motDePasseAChanger = false;
    base.sessions = base.sessions.filter((s) => s.utilisateurId !== u.id);
  });
  const reponse = NextResponse.json({ ok: true });
  reponse.cookies.set(COOKIE_SESSION, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return reponse;
}

// CU26 - Réinitialiser son mot de passe oublié
function demandeReinitialisation(ctx: Contexte) {
  const identifiant = texte(ctx, "identifiant");
  const contact = texte(ctx, "contact");
  return ecrire((base) => {
    const u = base.utilisateurs.find((x) => x.identifiant.toLowerCase() === identifiant.toLowerCase());
    if (u?.statutCompte === "en_attente_activation") {
      throw new ErreurApi(409, "Ce compte n'a jamais été activé : utilisez « Activer mon compte » dans l'application mobile.", "COMPTE_NON_ACTIVE");
    }
    const message = { ok: true, message: "Si les informations correspondent à un compte actif, un code vous a été envoyé par SMS." };
    if (!u || u.statutCompte !== "actif" || normaliserTelephone(u.contact) !== normaliserTelephone(contact)) return message;
    const code = codeUsageUnique();
    base.codes.push({
      id: nouvelId("cod"),
      objet: "reinitialisation",
      utilisateurId: u.id,
      code,
      nouveauContact: null,
      expireA: new Date(ctx.maintenant.getTime() + DUREE_CODE_MS).toISOString(),
      utilise: false,
      tentatives: 0,
    });
    const sms = `CIRAS : votre code de réinitialisation est ${code} (valable 10 minutes).`;
    envoyerSms(base, u.contact, sms, "code_verification");
    return message;
  });
}

function confirmationReinitialisation(ctx: Contexte) {
  const identifiant = texte(ctx, "identifiant");
  const code = texte(ctx, "code");
  const nouveau = texte(ctx, "nouveau");
  exigerRobustesse(nouveau);
  const echec = new ErreurApi(400, "Code erroné ou expiré. Vous pouvez demander un nouveau code.", "CODE_INVALIDE");
  // La lecture précède l'écriture : un code erroné doit incrémenter le compteur de tentatives et être persisté.
  const utilisateurId = lire((base) => base.utilisateurs.find((u) => u.identifiant.toLowerCase() === identifiant.toLowerCase())?.id);
  if (!utilisateurId) throw echec;
  let erreur: unknown = null;
  ecrire((base) => {
    try {
      consommerCode(base, utilisateurId, "reinitialisation", code, ctx.maintenant);
      const u = base.utilisateurs.find((x) => x.id === utilisateurId)!;
      u.motDePasseHash = hacherMotDePasse(nouveau);
      u.motDePasseAChanger = false;
      base.sessions = base.sessions.filter((s) => s.utilisateurId !== u.id);
    } catch (e) {
      erreur = e;
    }
  });
  if (erreur) throw erreur;
  return { ok: true };
}

// CU34 - Mettre à jour son numéro de téléphone
async function demandeTelephone(ctx: Contexte) {
  const utilisateur = exigerUtilisateur(ctx);
  const nouveau = verifierFormatTelephone(texte(ctx, "contact"));
  const envoiId = ecrire((base) => {
    if (normaliserTelephone(utilisateur.contact) === nouveau) throw invalide("C'est déjà le numéro enregistré sur votre compte.");
    if (telephoneDejaUtilise(base, nouveau, utilisateur.id)) throw conflit("Ce numéro est déjà associé à un autre compte.");
    const code = codeUsageUnique();
    base.codes.push({
      id: nouvelId("cod"),
      objet: "telephone",
      utilisateurId: utilisateur.id,
      code,
      nouveauContact: nouveau,
      expireA: new Date(ctx.maintenant.getTime() + DUREE_CODE_MS).toISOString(),
      utilise: false,
      tentatives: 0,
    });
    return envoyerSms(base, nouveau, `CIRAS : code de confirmation de votre nouveau numéro : ${code}.`, "code_verification").id;
  });
  await expedier();
  const sms = etatSms(envoiId);
  if (sms?.statut === "echec" || sms?.statut === "bloque") throw new ErreurApi(502, `${MESSAGE_ECHEC_SMS} (${sms.erreur}). Vérifiez le numéro puis réessayez.`, "SMS_NON_ENVOYE");
  return { ok: true, sms };
}

function confirmationTelephone(ctx: Contexte) {
  const utilisateur = exigerUtilisateur(ctx);
  const saisi = texte(ctx, "code");
  let erreur: unknown = null;
  const resultat = ecrire((base) => {
    try {
      const code = consommerCode(base, utilisateur.id, "telephone", saisi, ctx.maintenant);
      const u = base.utilisateurs.find((x) => x.id === utilisateur.id)!;
      if (telephoneDejaUtilise(base, code.nouveauContact!, u.id)) throw conflit("Ce numéro est déjà associé à un autre compte.");
      const ancien = u.contact;
      u.contact = code.nouveauContact!;
      envoyerSms(base, ancien, "CIRAS : le numéro de téléphone de votre compte vient d'être modifié.", "changement_telephone");
      return { profil: profilDe(base, u, ctx.aujourdhui) };
    } catch (e) {
      erreur = e;
      return null;
    }
  });
  if (erreur) throw erreur;
  return resultat;
}

// CU21 - Créer le compte d'un enseignant
async function creerEnseignant(ctx: Contexte) {
  exigerRole(ctx, "direction");
  const nom = texte(ctx, "nom");
  const prenom = texte(ctx, "prenom");
  const specialite = texte(ctx, "specialite");
  const contact = verifierFormatTelephone(texte(ctx, "contact"));
  const { enseignant, envoiId } = ecrire((base) => {
    if (telephoneDejaUtilise(base, contact)) throw conflit("Ce numéro de téléphone est déjà associé à un compte existant.");
    const numeros = base.utilisateurs
      .filter((u) => u.type === "enseignant")
      .map((u) => Number((u.type === "enseignant" && u.matricule.match(/(\d+)$/)?.[1]) || 0));
    const matricule = `ENS-${String(Math.max(0, ...numeros) + 1).padStart(4, "0")}`;
    const temporaire = `${codeUsageUnique().slice(0, 3)}Ci${codeUsageUnique().slice(0, 3)}ra`;
    const cree: UtilisateurStocke = {
      id: nouvelId("usr"),
      type: "enseignant",
      identifiant: matricule,
      matricule,
      nom,
      prenom,
      specialite,
      roleAdministratif: null,
      contact,
      dernierAcces: null,
      statutCompte: "actif",
      identifiantAppareil: null,
      motDePasseAChanger: true,
      motDePasseHash: hacherMotDePasse(temporaire),
    };
    base.utilisateurs.push(cree);
    const sms = `CIRAS : bienvenue ${prenom} ${nom}. Identifiant : ${matricule}. Mot de passe temporaire : ${temporaire} (à changer à la première connexion).`;
    return { enseignant: enseignantRef(cree), envoiId: envoyerSms(base, contact, sms, "mot_de_passe_temporaire").id };
  });
  await expedier();
  const sms = etatSms(envoiId);
  if (sms?.statut === "echec" || sms?.statut === "bloque") {
    // Le mot de passe temporaire n'existe que dans ce SMS : sans lui, le compte serait inutilisable et son numéro bloqué.
    ecrire((base) => {
      base.utilisateurs = base.utilisateurs.filter((u) => u.id !== enseignant.id);
      base.envois = base.envois.filter((e) => e.id !== envoiId);
    });
    throw new ErreurApi(502, `${MESSAGE_ECHEC_SMS} (${sms.erreur}) : le compte n'a pas été créé. Vérifiez le numéro puis recommencez.`, "SMS_NON_ENVOYE");
  }
  return { enseignant, sms };
}

// CU35 - Modifier le compte d'un étudiant
function listerComptesEtudiants(ctx: Contexte): EtudiantVue[] {
  exigerRole(ctx, "scolarite");
  const q = (ctx.query.get("q") ?? "").toLowerCase();
  return lire((base) =>
    base.utilisateurs
      .filter((u) => u.type === "etudiant")
      .filter((u) => !q || `${u.prenom} ${u.nom} ${u.type === "etudiant" ? u.matricule : ""}`.toLowerCase().includes(q))
      .map((u) => etudiantVue(base, u, ctx.aujourdhui))
      .sort((a, b) => a.nom.localeCompare(b.nom))
  );
}

function actionCompte(action: "suspendre" | "reactiver" | "reinitialiser-appareil") {
  return (ctx: Contexte) => {
    exigerRole(ctx, "scolarite");
    return ecrire((base) => {
      const u = base.utilisateurs.find((x) => x.id === ctx.params.id && x.type === "etudiant");
      if (!u) throw introuvable("Étudiant");
      if (action === "suspendre") {
        if (u.statutCompte !== "actif") throw conflit("Seul un compte actif peut être suspendu.");
        u.statutCompte = "suspendu";
        base.sessions = base.sessions.filter((s) => s.utilisateurId !== u.id);
        envoyerSms(base, u.contact, "CIRAS : votre compte a été suspendu. Rapprochez-vous de la Scolarité.", "compte", u.id);
      } else if (action === "reactiver") {
        if (u.statutCompte !== "suspendu") throw conflit("Seul un compte suspendu peut être réactivé.");
        u.statutCompte = "actif";
        envoyerSms(base, u.contact, "CIRAS : votre compte a été réactivé.", "compte", u.id);
      } else {
        if (u.statutCompte === "en_attente_activation") {
          throw conflit("Compte non activé : aucun appareil n'est encore associé.");
        }
        if (!u.identifiantAppareil) throw conflit("Aucun appareil n'est associé à ce compte.");
        u.identifiantAppareil = null;
        envoyerSms(base, u.contact, "CIRAS : l'appareil de pointage a été réinitialisé. Votre prochain scan valide associera votre nouveau téléphone.", "compte", u.id);
      }
      return etudiantVue(base, u, ctx.aujourdhui);
    });
  };
}

export const routesComptes: Route[] = [
  { methode: "POST", motif: "auth/connexion", public: true, traiter: connexion },
  { methode: "POST", motif: "auth/deconnexion", public: true, traiter: deconnexion },
  { methode: "GET", motif: "auth/moi", traiter: moi },
  { methode: "POST", motif: "auth/activation", public: true, traiter: activation },
  { methode: "POST", motif: "auth/mot-de-passe", traiter: changerMotDePasse },
  { methode: "POST", motif: "auth/mot-de-passe-oublie", public: true, traiter: demandeReinitialisation },
  { methode: "POST", motif: "auth/mot-de-passe-oublie/confirmation", public: true, traiter: confirmationReinitialisation },
  { methode: "POST", motif: "auth/telephone", traiter: demandeTelephone },
  { methode: "POST", motif: "auth/telephone/confirmation", traiter: confirmationTelephone },
  { methode: "POST", motif: "enseignants", traiter: creerEnseignant },
  { methode: "GET", motif: "comptes-etudiants", traiter: listerComptesEtudiants },
  { methode: "POST", motif: "comptes-etudiants/:id/suspension", traiter: actionCompte("suspendre") },
  { methode: "POST", motif: "comptes-etudiants/:id/reactivation", traiter: actionCompte("reactiver") },
  { methode: "POST", motif: "comptes-etudiants/:id/reinitialisation-appareil", traiter: actionCompte("reinitialiser-appareil") },
];
