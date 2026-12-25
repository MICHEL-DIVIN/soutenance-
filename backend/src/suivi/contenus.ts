/**
 * Contenus notionnels et contenu traité d'une fiche de cours (CU2, CU21, CU23).
 *
 * La fiche ne garde qu'un texte, `contenuTraite`. Le formulaire propose les contenus notionnels de l'ECUE à cocher :
 * chaque contenu coché devient une ligne « • <titre> » en tête du texte, suivie du texte libre rédigé par le délégué.
 * Un contenu notionnel est « traité » dès qu'une fiche SIGNÉE de l'ECUE contient sa ligne « • <titre> » (comparaison
 * sans casse ni espaces de bord).
 *
 * Sous-contenus (association réflexive « contient ») : un contenu peut se découper en sous-contenus, comme un
 * chapitre en sections. Seuls les contenus sans sous-contenus (les « feuilles ») se cochent dans une fiche ; un
 * contenu découpé n'est traité que lorsque tous ses sous-contenus le sont. La part des contenus traités se calcule
 * sur les feuilles, pour ne pas compter deux fois un chapitre et ses sections.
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

/** Ce qu'il faut d'un contenu pour le placer dans l'arbre du programme. */
export type NoeudContenu = { id: string; contenuParentId?: string | null; ordre: number; titre: string };

/**
 * Programme d'un ECUE dans l'ordre de lecture : chaque contenu suivi de ses sous-contenus (ordre, puis titre), avec
 * sa profondeur (`niveau`, 0 pour un contenu de premier niveau). Un contenu dont le parent est absent de la liste est
 * traité comme un contenu de premier niveau ; une boucle éventuelle est coupée.
 */
export function ordonnerEnArbre<T extends NoeudContenu>(contenus: T[]): (T & { niveau: number })[] {
  const ids = new Set(contenus.map((c) => c.id));
  const enfants = new Map<string | null, T[]>();
  for (const c of contenus) {
    const parent = c.contenuParentId && ids.has(c.contenuParentId) && c.contenuParentId !== c.id ? c.contenuParentId : null;
    enfants.set(parent, [...(enfants.get(parent) ?? []), c]);
  }
  const tri = (a: T, b: T) => a.ordre - b.ordre || a.titre.localeCompare(b.titre, "fr");
  const sortie: (T & { niveau: number })[] = [];
  const vus = new Set<string>();
  const parcourir = (parent: string | null, niveau: number) => {
    for (const c of [...(enfants.get(parent) ?? [])].sort(tri)) {
      if (vus.has(c.id)) continue;
      vus.add(c.id);
      sortie.push({ ...c, niveau });
      parcourir(c.id, niveau + 1);
    }
  };
  parcourir(null, 0);
  // Contenus pris dans une boucle (jamais atteints depuis le premier niveau) : remis au premier niveau.
  for (const c of contenus) if (!vus.has(c.id)) { vus.add(c.id); sortie.push({ ...c, niveau: 0 }); }
  return sortie;
}

/** Identifiants des contenus qui ont au moins un sous-contenu dans la liste. */
export function contenusDecoupes(contenus: { id: string; contenuParentId?: string | null }[]): Set<string> {
  const ids = new Set(contenus.map((c) => c.id));
  return new Set(contenus.map((c) => c.contenuParentId).filter((p): p is string => !!p && ids.has(p)));
}

/** Les contenus qui se cochent dans une fiche : ceux qui n'ont pas de sous-contenus. */
export function feuilles<T extends { id: string; contenuParentId?: string | null }>(contenus: T[]): T[] {
  const decoupes = contenusDecoupes(contenus);
  return contenus.filter((c) => !decoupes.has(c.id));
}

/**
 * Contenus traités du programme. Une feuille est traitée si une fiche signée la cite (`citesIds`) ; un contenu
 * découpé l'est lorsque tous ses sous-contenus le sont (la citation directe d'un contenu découpé ne compte pas).
 */
export function contenusTraites(contenus: { id: string; contenuParentId?: string | null }[], citesIds: Set<string>): Set<string> {
  const ids = new Set(contenus.map((c) => c.id));
  const enfants = new Map<string, string[]>();
  for (const c of contenus) {
    if (c.contenuParentId && ids.has(c.contenuParentId) && c.contenuParentId !== c.id) {
      enfants.set(c.contenuParentId, [...(enfants.get(c.contenuParentId) ?? []), c.id]);
    }
  }
  const memo = new Map<string, boolean>();
  const traite = (id: string, chemin: Set<string>): boolean => {
    if (memo.has(id)) return memo.get(id)!;
    const sous = enfants.get(id);
    let r: boolean;
    if (!sous?.length || chemin.has(id)) r = citesIds.has(id);
    else {
      const suite = new Set(chemin).add(id);
      r = sous.every((e) => traite(e, suite));
    }
    memo.set(id, r);
    return r;
  };
  return new Set(contenus.filter((c) => traite(c.id, new Set())).map((c) => c.id));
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
 * L'enseignant qui signe la fiche est celui qui a fait la séance : l'enseignant du créneau (plus de remplaçant sur la
 * séance ; un changement d'enseignant passe par un nouveau créneau). Condition SQL équivalente, pour les requêtes :
 * {@link CONDITION_SIGNATAIRE_SQL}.
 */
export function enseignantSignataire(seance: { emploiDuTemps: { enseignantId: string } }): string {
  return seance.emploiDuTemps.enseignantId;
}

/** À utiliser avec les alias `s` (seances) et `edt` (emplois_du_temps) et le paramètre `:enseignantId`. */
export const CONDITION_SIGNATAIRE_SQL = `edt."enseignantId" = :enseignantId`;
