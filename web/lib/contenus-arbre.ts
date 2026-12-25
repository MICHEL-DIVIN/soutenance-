/**
 * Programme d'un ECUE en arbre : un contenu notionnel peut se découper en sous-contenus (association réflexive
 * « contient », `contenuParentId`). Seuls les contenus sans sous-contenus se cochent dans une fiche ; un contenu
 * découpé est traité quand tous ses sous-contenus le sont (règle calculée par le serveur).
 */
export type NoeudContenu = { id: string; contenuParentId?: string | null; ordre: number; titre: string };
export type NoeudPlace<T> = T & { niveau: number; numero: string };

/** Chaque contenu suivi de ses sous-contenus (ordre, puis titre), avec sa profondeur et son numéro « 1.2 ». */
export function enArbre<T extends NoeudContenu>(contenus: T[]): NoeudPlace<T>[] {
  const ids = new Set(contenus.map((c) => c.id));
  const enfants = new Map<string | null, T[]>();
  for (const c of contenus) {
    const p = c.contenuParentId && ids.has(c.contenuParentId) && c.contenuParentId !== c.id ? c.contenuParentId : null;
    enfants.set(p, [...(enfants.get(p) ?? []), c]);
  }
  const sortie: NoeudPlace<T>[] = [];
  const vus = new Set<string>();
  const parcourir = (parent: string | null, niveau: number, prefixe: string) => {
    const freres = [...(enfants.get(parent) ?? [])].sort((a, b) => a.ordre - b.ordre || a.titre.localeCompare(b.titre, "fr"));
    freres.forEach((c, i) => {
      if (vus.has(c.id)) return;
      vus.add(c.id);
      const numero = prefixe ? `${prefixe}.${i + 1}` : `${i + 1}`;
      sortie.push({ ...c, niveau, numero });
      parcourir(c.id, niveau + 1, numero);
    });
  };
  parcourir(null, 0, "");
  for (const c of contenus) if (!vus.has(c.id)) sortie.push({ ...c, niveau: 0, numero: "" });
  return sortie;
}

/** Identifiants des contenus qui ont au moins un sous-contenu. */
export function decoupes(contenus: { id: string; contenuParentId?: string | null }[]): Set<string> {
  const ids = new Set(contenus.map((c) => c.id));
  return new Set(contenus.map((c) => c.contenuParentId).filter((p): p is string => !!p && ids.has(p)));
}

/** Le contenu et tous ses sous-contenus, à tout niveau (pour ne pas proposer un descendant comme parent). */
export function descendance(contenus: { id: string; contenuParentId?: string | null }[], id: string): Set<string> {
  const r = new Set([id]);
  let ajoute = true;
  while (ajoute) {
    ajoute = false;
    for (const c of contenus) if (c.contenuParentId && r.has(c.contenuParentId) && !r.has(c.id)) { r.add(c.id); ajoute = true; }
  }
  return r;
}
