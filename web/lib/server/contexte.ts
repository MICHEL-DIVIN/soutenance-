import type { ProfilSession, Role } from "@/lib/domain";
import { dateISO } from "@/lib/dates";
import type { Base, UtilisateurStocke } from "./db";
import { classeActuelle, mandatActif } from "./regles";

export const COOKIE_SESSION = "ciras_session";

export class ErreurApi extends Error {
  constructor(
    public statut: number,
    message: string,
    public code?: string
  ) {
    super(message);
  }
}

export const nonAutorise = () => new ErreurApi(401, "Veuillez vous connecter.", "NON_AUTHENTIFIE");
export const interdit = (message = "Cette action n'est pas autorisée pour votre profil.") => new ErreurApi(403, message, "INTERDIT");
export const introuvable = (quoi: string) => new ErreurApi(404, `${quoi} introuvable.`, "INTROUVABLE");
export const invalide = (message: string) => new ErreurApi(400, message, "INVALIDE");
export const conflit = (message: string) => new ErreurApi(409, message, "CONFLIT");

export type Contexte = {
  requete: Request;
  params: Record<string, string>;
  query: URLSearchParams;
  corps: Record<string, unknown>;
  formulaire: FormData | null;
  token: string | null;
  utilisateur: UtilisateurStocke | null;
  roles: Role[];
  maintenant: Date;
  aujourdhui: string;
};

export function rolesDe(utilisateur: UtilisateurStocke): Role[] {
  if (utilisateur.type === "etudiant") return ["etudiant"];
  if (utilisateur.type === "personnel") return [utilisateur.fonction === "Direction" ? "direction" : "scolarite"];
  // Cumul enseignant / rôle administratif (RBAC, section 9 du modèle de classes).
  const roles: Role[] = ["enseignant"];
  if (utilisateur.roleAdministratif === "Direction") roles.push("direction");
  if (utilisateur.roleAdministratif === "Gestionnaire de scolarité") roles.push("scolarite");
  return roles;
}

export function lireToken(requete: Request): string | null {
  const entete = requete.headers.get("authorization");
  if (entete?.startsWith("Bearer ")) return entete.slice(7).trim() || null;
  const cookies = requete.headers.get("cookie") ?? "";
  for (const morceau of cookies.split(";")) {
    const [nom, ...valeur] = morceau.trim().split("=");
    if (nom === COOKIE_SESSION) return decodeURIComponent(valeur.join("=")) || null;
  }
  return null;
}

export function utilisateurDuToken(base: Base, token: string | null): UtilisateurStocke | null {
  if (!token) return null;
  const session = base.sessions.find((s) => s.token === token);
  if (!session) return null;
  const utilisateur = base.utilisateurs.find((u) => u.id === session.utilisateurId);
  if (!utilisateur || utilisateur.statutCompte !== "actif") return null;
  return utilisateur;
}

export function profilDe(base: Base, utilisateur: UtilisateurStocke, aujourdhui = dateISO()): ProfilSession {
  const roles = rolesDe(utilisateur);
  const estEtudiant = utilisateur.type === "etudiant";
  return {
    id: utilisateur.id,
    type: utilisateur.type,
    role: roles[0],
    nom: utilisateur.nom,
    prenom: utilisateur.prenom,
    identifiant: utilisateur.identifiant,
    matricule: utilisateur.type === "personnel" ? null : utilisateur.matricule,
    contact: utilisateur.contact,
    motDePasseAChanger: utilisateur.motDePasseAChanger,
    estDelegue: estEtudiant && mandatActif(base, utilisateur.id, aujourdhui) !== null,
    classeId: estEtudiant ? classeActuelle(base, utilisateur.id, aujourdhui) : null,
    fonction: utilisateur.type === "personnel" ? utilisateur.fonction : utilisateur.type === "enseignant" ? utilisateur.roleAdministratif : null,
  };
}

export function exigerUtilisateur(ctx: Contexte): UtilisateurStocke {
  if (!ctx.utilisateur) throw nonAutorise();
  return ctx.utilisateur;
}

export function exigerRole(ctx: Contexte, ...roles: Role[]): UtilisateurStocke {
  const utilisateur = exigerUtilisateur(ctx);
  if (!roles.some((r) => ctx.roles.includes(r))) throw interdit();
  return utilisateur;
}

export function texte(ctx: Contexte, champ: string, obligatoire = true): string {
  const brut = ctx.corps[champ] ?? ctx.formulaire?.get(champ);
  const valeur = typeof brut === "string" ? brut.trim() : typeof brut === "number" ? String(brut) : "";
  if (obligatoire && !valeur) throw invalide(`Le champ « ${champ} » est obligatoire.`);
  return valeur;
}

export function texteOptionnel(ctx: Contexte, champ: string): string | null {
  const valeur = texte(ctx, champ, false);
  return valeur || null;
}

export function entier(ctx: Contexte, champ: string): number {
  const valeur = Number(texte(ctx, champ));
  if (!Number.isFinite(valeur) || valeur < 0) throw invalide(`Le champ « ${champ} » doit être un nombre positif.`);
  return Math.round(valeur);
}

export function listeTextes(ctx: Contexte, champ: string): string[] {
  const brut = ctx.corps[champ];
  return Array.isArray(brut) ? brut.filter((v): v is string => typeof v === "string") : [];
}

export function verifierHeure(heure: string, champ: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(heure)) throw invalide(`Le champ « ${champ} » doit être une heure au format HH:MM.`);
}

export type Route = {
  methode: "GET" | "POST" | "PATCH" | "DELETE";
  motif: string;
  public?: boolean;
  traiter: (ctx: Contexte) => unknown | Promise<unknown>;
};

export function verifierDate(date: string, champ: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw invalide(`Le champ « ${champ} » doit être une date au format AAAA-MM-JJ.`);
}
