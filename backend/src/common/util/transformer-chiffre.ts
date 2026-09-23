import type { ValueTransformer } from "typeorm";
import { chiffrer, chiffrerDeterministe, dechiffrer } from "./chiffrement.js";

/** Chiffre/déchiffre transparent à la lecture/écriture — voir `chiffrement.ts` pour le détail des deux modes.
 * `null`/`undefined` traversent sans chiffrement (colonnes nullable). */
export const transformerChiffre: ValueTransformer = {
  to: (valeur: string | null | undefined) => (valeur === null || valeur === undefined ? valeur : chiffrer(valeur)),
  from: (valeur: string | null) => (valeur === null || valeur === undefined ? valeur : dechiffrer(valeur)),
};

/** Variante déterministe — réservée aux colonnes recherchées par égalité SQL (voir `chiffrement.ts`). */
export const transformerChiffreDeterministe: ValueTransformer = {
  to: (valeur: string | null | undefined) => (valeur === null || valeur === undefined ? valeur : chiffrerDeterministe(valeur)),
  from: (valeur: string | null) => (valeur === null || valeur === undefined ? valeur : dechiffrer(valeur)),
};
