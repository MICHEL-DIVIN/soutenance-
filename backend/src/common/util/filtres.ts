/**
 * Retire les clés à `undefined` d'un objet de filtres avant de le passer à `Repository.find({ where })` :
 * TypeORM lève une `TypeORMError` sur une valeur `undefined` EXPLICITE dans un `where` plutôt que de
 * l'ignorer silencieusement (contrairement à ce qu'on pourrait attendre) - un filtre optionnel de contrôleur
 * non renseigné (`@Query("x") x?: string`) finit toujours par valoir `undefined`, jamais absent de l'objet.
 * Trouvé en testant `GET /creneaux`, `GET /bureaux` et `GET /fiches` sans leurs paramètres optionnels
 * (500 Internal Server Error) - voir postman/CIRAS-API.postman_collection.json.
 */
export function filtresDefinis<T extends object>(filtres: T): Partial<T> {
  return Object.fromEntries(Object.entries(filtres).filter(([, valeur]) => valeur !== undefined)) as Partial<T>;
}
