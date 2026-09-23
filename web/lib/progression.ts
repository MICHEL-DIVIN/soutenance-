/**
 * CU33, scénario alternatif 3 — « retard constaté sur un programme ».
 *
 * Le retard se mesure en confrontant la part du programme réellement traitée (taux, dérivé des seules fiches
 * signées) à la part du volume horaire déjà consommée : une UE qui a brûlé 70 % de ses heures en n'ayant traité
 * que 45 % de ses chapitres accuse un retard de 25 points. Un taux bas ne suffit pas à conclure — en début de
 * semestre il est normal — c'est l'écart entre le temps dépensé et le programme couvert qui fait le retard.
 *
 * À ne pas confondre avec le retard d'un étudiant à une séance, que le système ne gère pas : le pointage est
 * binaire (présent / absent), conformément au modèle de classes.
 *
 * Le système se borne à le signaler : aucune action automatique n'en découle, la suite relève d'une démarche
 * hors système (CU33).
 */

/** En deçà de cet écart, la dérive n'est pas significative : elle tient à l'arrondi et au découpage des chapitres. */
export const SEUIL_RETARD_POINTS = 15;

/** Points de retard du programme, 0 lorsque l'avancement suit les heures consommées. */
export function retardProgramme(taux: number, heuresEffectuees: number, volumeHoraire: number): number {
  if (volumeHoraire <= 0 || heuresEffectuees <= 0) return 0;
  const partHoraire = Math.min(100, (heuresEffectuees / volumeHoraire) * 100);
  const ecart = Math.round(partHoraire - taux);
  return ecart >= SEUIL_RETARD_POINTS ? ecart : 0;
}
