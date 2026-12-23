import type { EntityManager } from "typeorm";

/**
 * RG-COMPTE-EXP : un compte étudiant ne vaut que pour l'année académique de son inscription. Il expire le
 * lendemain de la date de fin de cette année et rouvre tout seul dès que l'étudiant est réinscrit pour une
 * nouvelle année (inscription « actif » ou « redoublant »).
 *
 * Comme les rôles (RG-ROLE-1), l'expiration n'est jamais stockée : elle se déduit des inscriptions à chaque
 * connexion. Pas de tâche planifiée qui suspend en masse, pas de statut à remettre à la main à la réinscription,
 * et une suspension décidée par la scolarité (fraude, etc.) reste distincte d'une simple fin d'année.
 *
 * Un compte sans aucune inscription (compte de démonstration, reprise de données) n'expire pas : il n'a pas
 * d'année à laquelle se rattacher.
 */
export async function compteEtudiantExpire(manager: EntityManager, etudiantId: string, aujourdhui: string): Promise<boolean> {
  const [ligne] = await manager.query<{ inscriptions: number; valides: number }[]>(
    `SELECT count(*)::int AS "inscriptions",
            count(*) FILTER (WHERE i."statut" IN ('actif', 'redoublant') AND a."dateFin" >= $2::date)::int AS "valides"
       FROM "inscriptions" i
       JOIN "classes_annees" ca ON ca."id" = i."classeAnneeId"
       JOIN "annees_academiques" a ON a."id" = ca."anneeId"
      WHERE i."etudiantId" = $1`,
    [etudiantId, aujourdhui],
  );
  return estExpire(ligne?.inscriptions ?? 0, ligne?.valides ?? 0);
}

/** Règle pure, testée à part : expiré s'il a déjà été inscrit mais n'a plus aucune inscription en cours. */
export function estExpire(inscriptions: number, valides: number): boolean {
  return inscriptions > 0 && valides === 0;
}

/** Même règle pour tous les étudiants d'un coup (listes de comptes) : ids des comptes expirés aujourd'hui. */
export async function etudiantsExpires(manager: EntityManager, aujourdhui: string): Promise<Set<string>> {
  const lignes = await manager.query<{ etudiantId: string }[]>(
    `SELECT i."etudiantId"
       FROM "inscriptions" i
       JOIN "classes_annees" ca ON ca."id" = i."classeAnneeId"
       JOIN "annees_academiques" a ON a."id" = ca."anneeId"
      GROUP BY i."etudiantId"
     HAVING count(*) FILTER (WHERE i."statut" IN ('actif', 'redoublant') AND a."dateFin" >= $1::date) = 0`,
    [aujourdhui],
  );
  return new Set(lignes.map((l) => l.etudiantId));
}
