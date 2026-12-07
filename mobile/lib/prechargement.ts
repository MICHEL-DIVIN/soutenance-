import { api, messageErreur } from "./api";
import { charger } from "./cache";
import { dateISO } from "./dates";
import type { ProfilSession } from "./types";

/**
 * Précharge, dès l'ouverture d'une session, ce que le premier écran va demander : le temps que l'accueil s'affiche,
 * les réponses sont déjà en route (ou déjà là, avec les données sauvegardées). Les chemins sont exactement ceux des
 * écrans : c'est ce qui fait que `useApi` retrouve la donnée au lieu de la redemander (`charger` ne lance qu'une
 * requête par chemin, et rien du tout si la donnée est fraîche).
 *
 * Silencieux par construction : une erreur ici est rangée dans le cache comme n'importe quelle autre, et l'écran
 * concerné la reverra à son tour en essayant de nouveau.
 */
export function precharger(profil: ProfilSession) {
  const aujourdhui = dateISO();
  const chemins =
    profil.type === "etudiant"
      ? ["referentiel", "notifications", `seances?du=${aujourdhui}&au=${aujourdhui}`, "presences/moi"]
      : profil.type === "enseignant"
        ? ["referentiel", "notifications", `seances?du=${aujourdhui}&au=${aujourdhui}`, "enseignant/ues"]
        : [];
  for (const chemin of chemins) void charger(chemin, () => api(chemin), messageErreur);
}
