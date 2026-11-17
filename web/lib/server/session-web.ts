import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ROLE_ESPACE, type ProfilSession, type Role } from "@/lib/domain";

const COOKIE_SESSION = "ciras_session";

// Voir lib/client/api.ts : même variable, toujours renseignée (le backend NestJS est la seule API — voir
// .env.example). Les pages serveur (SSR) ne peuvent pas utiliser `fetch(..., {credentials:"include"})` comme
// le client : le cookie httpOnly est lu ici directement et rejoué explicitement dans l'en-tête `Cookie`.
//
// Côté serveur, l'adresse doit être absolue : `API_URL` (celle de l'API, utilisée aussi par le relais de
// `next.config.ts`) prime ; sinon `NEXT_PUBLIC_API_URL`, qui est absolue tant que le relais n'est pas utilisé.
const API_URL = (() => {
  const url = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL)?.trim().replace(/\/$/, "");
  if (!url) throw new Error("API_URL ou NEXT_PUBLIC_API_URL doit être renseignée (voir .env.example).");
  if (url.startsWith("/")) throw new Error("NEXT_PUBLIC_API_URL est un chemin relatif (relais) : renseignez aussi API_URL, l'adresse absolue de l'API.");
  return url;
})();

export async function sessionCourante(): Promise<{ profil: ProfilSession; roles: Role[] } | null> {
  const token = (await cookies()).get(COOKIE_SESSION)?.value ?? null;
  if (!token) return null;

  try {
    const reponse = await fetch(`${API_URL}/auth/moi`, { headers: { Cookie: `${COOKIE_SESSION}=${token}` }, cache: "no-store" });
    if (!reponse.ok) return null;
    return (await reponse.json()) as { profil: ProfilSession; roles: Role[] };
  } catch {
    // API injoignable : mieux vaut renvoyer vers la connexion qu'une page cassée.
    return null;
  }
}

/** Garde d'un espace de rôle : connexion requise, mot de passe temporaire changé, rôle autorisé. Renvoie aussi
 * tous les rôles du compte : un enseignant qui cumule un rôle administratif doit pouvoir changer d'espace. */
export async function exigerEspace(role: Role): Promise<{ profil: ProfilSession; roles: Role[] }> {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  if (session.profil.motDePasseAChanger) redirect("/changer-mot-de-passe");
  if (!session.roles.includes(role)) redirect(ROLE_ESPACE[session.profil.role]);
  return session;
}
