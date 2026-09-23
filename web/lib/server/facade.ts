import { dateISO } from "@/lib/dates";
import { ErreurApi, invalide, lireToken, nonAutorise, rolesDe, utilisateurDuToken, type Contexte, type Route } from "./contexte";
import { ecrireSiModifie, lire } from "./db";
import { routesComptes } from "./modules/comptes";
import { routesDossier } from "./modules/dossier";
import { routesPlanification } from "./modules/planification";
import { routesPointage } from "./modules/pointage";
import { routesRestitution } from "./modules/restitution";
import { routesSuivi } from "./modules/suivi";
import { clotureAutomatiqueRequise, executerOrdonnanceur } from "./ordonnanceur";

const ROUTES: Route[] = [...routesComptes, ...routesPlanification, ...routesPointage, ...routesSuivi, ...routesDossier, ...routesRestitution];

// CU25, exception 2 : tant que le mot de passe temporaire n'est pas changé, aucune autre action.
const PERMISES_AVANT_CHANGEMENT = new Set(["GET auth/moi", "POST auth/mot-de-passe", "POST auth/deconnexion"]);

function correspondance(motif: string, segments: string[]): Record<string, string> | null {
  const parties = motif.split("/");
  if (parties.length !== segments.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < parties.length; i++) {
    if (parties[i].startsWith(":")) params[parties[i].slice(1)] = decodeURIComponent(segments[i]);
    else if (parties[i] !== segments[i]) return null;
  }
  return params;
}

function trouverRoute(methode: string, segments: string[]) {
  // Les segments littéraux priment sur les paramètres (ex. « presences/moi » avant « presences/:id »).
  const candidates = ROUTES.filter((r) => r.methode === methode)
    .map((route) => ({ route, params: correspondance(route.motif, segments) }))
    .filter((c): c is { route: Route; params: Record<string, string> } => c.params !== null)
    .sort((a, b) => Object.keys(a.params).length - Object.keys(b.params).length);
  return candidates[0] ?? null;
}

export async function traiterRequete(requete: Request, segments: string[]): Promise<Response> {
  const trouvee = trouverRoute(requete.method, segments);
  if (!trouvee) return Response.json({ erreur: "Ressource inconnue.", code: "INTROUVABLE" }, { status: 404 });
  const { route, params } = trouvee;

  try {
    const maintenant = new Date();
    if (lire((base) => clotureAutomatiqueRequise(base, maintenant))) {
      ecrireSiModifie((base) => executerOrdonnanceur(base, maintenant));
    }

    const token = lireToken(requete);
    const utilisateur = lire((base) => utilisateurDuToken(base, token));
    if (!route.public && !utilisateur) throw nonAutorise();
    if (utilisateur?.motDePasseAChanger && !route.public && !PERMISES_AVANT_CHANGEMENT.has(`${route.methode} ${route.motif}`)) {
      throw new ErreurApi(403, "Changez votre mot de passe temporaire avant toute autre action.", "MOT_DE_PASSE_A_CHANGER");
    }

    let corps: Record<string, unknown> = {};
    let formulaire: FormData | null = null;
    if (requete.method !== "GET" && requete.method !== "DELETE") {
      const type = requete.headers.get("content-type") ?? "";
      if (type.includes("application/json")) {
        try {
          corps = (await requete.json()) as Record<string, unknown>;
        } catch {
          throw invalide("Corps de requête JSON invalide.");
        }
      } else if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
        formulaire = (await requete.formData()) as unknown as FormData;
      }
    }

    const ctx: Contexte = {
      requete,
      params,
      query: new URL(requete.url).searchParams,
      corps: corps && typeof corps === "object" ? corps : {},
      formulaire,
      token,
      utilisateur,
      roles: utilisateur ? rolesDe(utilisateur) : [],
      maintenant,
      aujourdhui: dateISO(maintenant),
    };
    const resultat = await route.traiter(ctx);
    if (resultat instanceof Response) return resultat;
    return Response.json(resultat ?? null, { headers: { "Cache-Control": "no-store" } });
  } catch (erreur) {
    if (erreur instanceof ErreurApi) {
      return Response.json({ erreur: erreur.message, code: erreur.code }, { status: erreur.statut });
    }
    console.error("[api]", erreur);
    return Response.json({ erreur: "Erreur interne du serveur.", code: "ERREUR_INTERNE" }, { status: 500 });
  }
}
