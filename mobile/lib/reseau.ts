import { useEffect, useState } from "react";

/**
 * Détection de connectivité (CU9, CU10 hors ligne) - version JS pure, réactive plutôt que proactive.
 *
 * `@react-native-community/netinfo` (détection native, temps réel) a dû être retiré temporairement : c'est un
 * module natif, il casse le client de développement actuel tant qu'il n'a pas été recompilé (voir
 * `README.md` « À refaire »). En attendant ce rebuild, `api.ts` appelle `signalerResultatReseau()` après
 * chaque requête (succès ou échec réseau) - on en déduit un état « en ligne / hors ligne » approximatif, mis
 * à jour dès la prochaine requête plutôt qu'en temps réel par le système d'exploitation. `synchronisation.ts`
 * compense l'absence de notification instantanée par un sondage périodique.
 */

let enLigneActuel = true;
let abonnesEtat: ((v: boolean) => void)[] = [];

function definirEtat(valeur: boolean) {
  if (valeur === enLigneActuel) return;
  enLigneActuel = valeur;
  abonnesEtat.forEach((a) => a(enLigneActuel));
}

/** Appelé par `api.ts` après chaque requête - `true` dès qu'une réponse HTTP est reçue (même une erreur 4xx/5xx,
 * ça prouve que le réseau fonctionne), `false` uniquement sur un échec réseau (`fetch` qui lève lui-même). */
export function signalerResultatReseau(succes: boolean): void {
  definirEtat(succes);
}

export function enLigne(): boolean {
  return enLigneActuel;
}

export function onChangementReseau(callback: (enLigne: boolean) => void): () => void {
  abonnesEtat.push(callback);
  return () => {
    abonnesEtat = abonnesEtat.filter((a) => a !== callback);
  };
}

export function useEnLigne(): boolean {
  const [valeur, setValeur] = useState(enLigneActuel);
  useEffect(() => onChangementReseau(setValeur), []);
  return valeur;
}
