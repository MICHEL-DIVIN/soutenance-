import type { Href } from "expo-router";

/**
 * Les liens des notifications (in-app comme push) désignent des pages du site web : on les traduit vers les
 * écrans mobiles équivalents. `null` quand l'application n'a pas d'écran correspondant.
 */
export function ecranMobile(lien: string | undefined | null): Href | null {
  if (!lien) return null;
  if (lien.startsWith("/enseignant/seances/")) return `/seance/${lien.split("/").pop()}` as Href;
  const correspondances: Record<string, Href> = {
    "/enseignant/fiches": "/(enseignant)/fiches",
    "/enseignant/seances": "/(enseignant)/seances",
    "/etudiant/fiches-de-cours": "/fiches-de-cours",
    "/etudiant/presences": "/(etudiant)/presences",
    "/etudiant/emploi-du-temps": "/(etudiant)/emploi-du-temps",
    "/compte": "/compte", // alerte « nouvel appareil » : changer son mot de passe si ce n'était pas soi
  };
  return correspondances[lien] ?? null;
}
