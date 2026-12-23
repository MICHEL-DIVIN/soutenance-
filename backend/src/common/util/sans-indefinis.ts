/**
 * Champs réellement envoyés d'un DTO de modification : les propriétés absentes de la requête valent `undefined`
 * sur l'instance validée (champs de classe déclarés) et ne doivent pas écraser la valeur actuelle lors d'une fusion.
 */
export function sansIndefinis<T extends object>(dto: T): Partial<T> {
  return Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) as Partial<T>;
}
