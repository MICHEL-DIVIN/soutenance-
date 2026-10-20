import { randomInt } from "node:crypto";

const deja = new Set<string>();

/**
 * Numéro de téléphone congolais valide et unique pour un jeu d'essai. Un numéro n'appartient qu'à un seul
 * compte (index unique `UQ_utilisateurs_contact`) : les fichiers e2e partagent la même base et n'effacent pas
 * tous leurs comptes, un numéro écrit en dur dans deux fichiers ferait échouer le second.
 */
export function numeroTest(): string {
  for (;;) {
    const numero = `+24206${String(randomInt(0, 10_000_000)).padStart(7, "0")}`;
    if (!deja.has(numero)) {
      deja.add(numero);
      return numero;
    }
  }
}
