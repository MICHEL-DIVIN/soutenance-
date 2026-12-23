/**
 * Contenus notionnels et contenu traité d'une fiche de cours (CU2, CU21, CU23).
 *
 * La fiche ne garde qu'un texte, `contenuTraite`. Le formulaire propose les contenus notionnels de l'ECUE à cocher :
 * chaque contenu coché devient une ligne « • <titre> » en tête du texte, suivie du texte libre rédigé par le délégué.
 * Un contenu notionnel est « traité » dès qu'une fiche SIGNÉE de l'ECUE contient sa ligne « • <titre> » (comparaison
 * sans casse ni espaces de bord).
 *
 * Fonctions pures, sans base de données.
 */

export const PUCE = "•";

/** Clé de comparaison d'un titre : sans casse ni espaces de bord. */
export function cleTitre(titre: string): string {
  return titre.trim().toLocaleLowerCase("fr");
}

/** Une ligne « • <titre> » par contenu coché, puis le texte libre (retiré de ses espaces de bord). */
export function composerContenuTraite(titres: string[], texteLibre: string): string {
  const lignes = titres.map((t) => `${PUCE} ${t.trim()}`);
  const libre = texteLibre.trim();
  return [...lignes, ...(libre ? [libre] : [])].join("\n");
}

/** Clés des titres cités par les lignes « • titre » du contenu traité. */
export function titresCites(contenuTraite: string): Set<string> {
  const cles = new Set<string>();
  for (const ligne of contenuTraite.split(/\r?\n/)) {
    const l = ligne.trim();
    if (l.startsWith(PUCE)) {
      const cle = cleTitre(l.slice(PUCE.length));
      if (cle) cles.add(cle);
    }
  }
  return cles;
}

/** Les contenus notionnels (de l'ECUE) que le contenu traité cite, dans l'ordre de la liste reçue. */
export function contenusCites<T extends { titre: string }>(contenuTraite: string, contenus: T[]): T[] {
  const cites = titresCites(contenuTraite);
  return contenus.filter((c) => cites.has(cleTitre(c.titre)));
}

/** Le texte libre du contenu traité : tout ce qui n'est pas une ligne « • titre » d'un contenu notionnel connu. */
export function texteLibre(contenuTraite: string, contenus: { titre: string }[]): string {
  const connus = new Set(contenus.map((c) => cleTitre(c.titre)));
  return contenuTraite
    .split(/\r?\n/)
    .filter((ligne) => {
      const l = ligne.trim();
      return !(l.startsWith(PUCE) && connus.has(cleTitre(l.slice(PUCE.length))));
    })
    .join("\n")
    .trim();
}

/** Durée d'une séance en heures (« 08:00 »-« 10:30 » → 2,5). */
export function dureeHeures(s: { heureDebut: string; heureFin: string }): number {
  const min = (h: string) => {
    const [hh, mm] = h.split(":").map(Number);
    return (hh ?? 0) * 60 + (mm ?? 0);
  };
  return Math.max(0, min(s.heureFin) - min(s.heureDebut)) / 60;
}

/** Avancement horaire d'un ECUE : heures des séances dont la fiche est signée / volume horaire, en %, plafonné à 100. */
export function tauxHoraire(heuresSignees: number, volumeHoraire: number): number {
  if (volumeHoraire <= 0) return 0;
  return Math.round(Math.min(100, (heuresSignees / volumeHoraire) * 100));
}

/** Part des contenus notionnels traités, en % (0 si l'ECUE n'a pas encore de contenus). */
export function tauxContenus(traites: number, total: number): number {
  return total > 0 ? Math.round((traites / total) * 100) : 0;
}

/**
 * L'enseignant qui signe la fiche est celui qui a fait la séance : le remplaçant s'il y en a un, sinon l'enseignant
 * du créneau. Condition SQL équivalente, pour les requêtes : {@link CONDITION_SIGNATAIRE_SQL}.
 */
export function enseignantSignataire(seance: { remplacantId: string | null; emploiDuTemps: { enseignantId: string } }): string {
  return seance.remplacantId ?? seance.emploiDuTemps.enseignantId;
}

/** À utiliser avec les alias `s` (seances) et `edt` (emplois_du_temps) et le paramètre `:enseignantId`. */
export const CONDITION_SIGNATAIRE_SQL = `COALESCE(s."remplacantId", edt."enseignantId") = :enseignantId`;
