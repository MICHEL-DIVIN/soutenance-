import { TONE_ROTATION, type TileTone } from "@/components/ui/ToneBadge";

/**
 * Attribue une teinte à chaque clé (code UE, etc.) d'un ensemble donné, sans collision tant qu'il y a au plus
 * `TONE_ROTATION.length` clés distinctes (au-delà, la rotation recommence - comme pour les départements).
 * Un simple hash par clé isolée collisionne trop souvent pour de petits ensembles (ex. GL-401 et GL-410
 * tombant toutes les deux sur la même teinte dans la même semaine) : on attribue plutôt par rang, sur
 * l'ensemble des clés RÉELLEMENT affichées ensemble (triées pour un résultat stable d'un rendu à l'autre).
 */
export function attribuerTeintes(cles: readonly string[]): Map<string, TileTone> {
  const distinctes = [...new Set(cles)].sort();
  return new Map(distinctes.map((cle, i) => [cle, TONE_ROTATION[i % TONE_ROTATION.length]]));
}

/**
 * Bloc d'emploi du temps teinté par matière : fond à peine coloré et bordure fine de la même teinte tout autour
 * (option C retenue le 7 déc. 2026 - ni trait sur le bord gauche ni aplat pastel soutenu).
 */
export function styleBlocTeinte(teinte: TileTone): { backgroundColor: string; borderColor: string } {
  return { backgroundColor: `var(--tone-${teinte}-wash)`, borderColor: `color-mix(in srgb, var(--tone-${teinte}) 26%, white)` };
}
