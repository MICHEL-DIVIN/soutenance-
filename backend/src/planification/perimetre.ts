import type { Role } from "../auth/roles.js";
import { InvalideException } from "../common/exceptions/domain-exception.js";

/**
 * Périmètre demandé pour la liste des séances et des créneaux :
 *  - `personnel` : celles de l'appelant (espace Enseignant, application mobile) ;
 *  - `etablissement` : toutes, vue des écrans Scolarité et Direction.
 */
export const PERIMETRES = ["personnel", "etablissement"] as const;
export type Perimetre = (typeof PERIMETRES)[number];

/** Lit le paramètre de requête `perimetre` : absent → `undefined`, valeur inconnue → 400. */
export function lirePerimetre(valeur?: string): Perimetre | undefined {
  if (valeur === undefined || valeur === "") return undefined;
  if (!(PERIMETRES as readonly string[]).includes(valeur)) {
    throw new InvalideException(`Périmètre inconnu : attendu ${PERIMETRES.join(" ou ")}.`);
  }
  return valeur as Perimetre;
}

/**
 * Vrai si l'appelant voit toutes les séances et tous les créneaux de l'établissement, pas seulement les siens.
 *
 * La vue d'établissement est réservée à la Scolarité et à la Direction. Un enseignant qui cumule l'un de ces
 * rôles (`roleAdministratif`) garde par défaut la vue de SES séances : les écrans de l'espace Enseignant et
 * l'application mobile ne précisent aucun périmètre, ils ne doivent pas se remplir des cours des collègues.
 * Les écrans Scolarité/Direction demandent explicitement `perimetre=etablissement`. Demander ce périmètre
 * sans rôle administratif ne donne rien de plus.
 */
export function voitToutEtablissement(roles: readonly Role[], perimetre?: Perimetre): boolean {
  const administratif = roles.includes("direction") || roles.includes("scolarite");
  if (!administratif) return false;
  if (!roles.includes("enseignant")) return true;
  return perimetre === "etablissement";
}
