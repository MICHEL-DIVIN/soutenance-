import { ecrireSiModifie, lire } from "./db";
import { expedier } from "./notifications";
import { clotureAutomatiqueRequise, executerOrdonnanceur } from "./ordonnanceur";

const globalCiras = globalThis as unknown as { __cirasOrdonnanceur?: ReturnType<typeof setInterval> };

/** Processus persistant de l'acteur Système : sans lui, une séance oubliée ne serait jamais clôturée (CU28), ni un SMS en échec renvoyé. */
export function demarrerOrdonnanceur() {
  if (globalCiras.__cirasOrdonnanceur) return;
  globalCiras.__cirasOrdonnanceur = setInterval(() => {
    try {
      // La rotation du QR (CU18) est paresseuse : faite à la lecture du code courant.
      if (lire((base) => clotureAutomatiqueRequise(base))) {
        ecrireSiModifie((base) => executerOrdonnanceur(base));
      }
      // Reprise des SMS dont l'envoi a échoué de façon transitoire (l'expédition ne fait rien s'il n'y a rien à envoyer).
      void expedier();
    } catch (erreur) {
      console.error("[ordonnanceur]", erreur);
    }
  }, 5_000);
}
