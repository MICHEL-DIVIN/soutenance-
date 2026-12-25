/**
 * CU23, scénario alternatif 3 - « retard constaté sur un programme ».
 *
 * Le retard se mesure en confrontant deux taux calculés par le serveur à partir des seules fiches signées :
 * l'avancement horaire (`taux` : heures des séances à fiche signée sur le volume horaire de l'ECUE) et la part des
 * contenus notionnels traités (`tauxContenus`). Un ECUE qui a consommé 70 % de ses heures en n'ayant traité que
 * 45 % de ses contenus notionnels est en retard (l'écart n'est jamais affiché en points). Un taux bas ne suffit pas à conclure (en début de
 * semestre il est normal) : c'est l'écart entre le temps passé et le programme couvert qui fait le retard.
 *
 * À ne pas confondre avec le retard d'un étudiant à une séance, que le système ne gère pas : le pointage est
 * binaire (présent / absent), conformément au modèle de classes.
 *
 * Le système se borne à le signaler : aucune action automatique n'en découle, la suite relève d'une démarche
 * hors système (CU23).
 */

/** En deçà de cet écart, la dérive n'est pas significative : elle tient à l'arrondi et au découpage des contenus notionnels. */
export const SEUIL_RETARD_POINTS = 15;

/** Points de retard du programme (taux horaire moins taux des contenus), 0 en deçà du seuil. */
export function retardProgramme(taux: number, tauxContenus: number): number {
  const ecart = Math.round(taux - tauxContenus);
  return ecart >= SEUIL_RETARD_POINTS ? ecart : 0;
}
