import type { EntityManager } from "typeorm";
import { bureauEnExercice, mandatActif, titulaireEnExercice } from "./mandat.js";
import type { BureauDeClasseEntity, RoleBureau } from "./entities/bureau-de-classe.entity.js";

type Ligne = { id: string; role: RoleBureau; dateElection: string; etudiantId: string; classeId: string; anneeId: string };

/** Faux EntityManager : rejoue la requête de `titulaireEnExercice` (filtre classe, année, rôle via l'inscription,
 * tri par date d'élection décroissante, première ligne) sur une liste en mémoire. */
function managerSur(lignes: Ligne[]): EntityManager {
  const qb = (params: Record<string, string> = {}) => {
    const api = {
      innerJoinAndSelect: () => api,
      innerJoinAndMapOne: () => api,
      innerJoin: () => api,
      where: (_sql: string, p: Record<string, string>) => qb(p),
      orderBy: () => api,
      limit: () => api,
      getOne: async () => {
        const l = lignes
          .filter((x) => x.classeId === params.classeId && x.anneeId === params.anneeId && x.role === params.role)
          .sort((a, b) => b.dateElection.localeCompare(a.dateElection))[0];
        return l ? ({ id: l.id, role: l.role, dateElection: l.dateElection, etudiantId: l.etudiantId, inscription: { etudiantId: l.etudiantId, classeId: l.classeId, anneeId: l.anneeId } } as unknown as BureauDeClasseEntity) : null;
      },
    };
    return api;
  };
  return { getRepository: () => ({ createQueryBuilder: () => qb() }) } as unknown as EntityManager;
}

const lignes: Ligne[] = [
  { id: "b1", role: "delegue", dateElection: "2026-10-01", etudiantId: "ancien", classeId: "c1", anneeId: "a1" },
  { id: "b2", role: "delegue", dateElection: "2026-11-15", etudiantId: "nouveau", classeId: "c1", anneeId: "a1" },
  { id: "b3", role: "sous_delegue", dateElection: "2026-10-01", etudiantId: "adjoint", classeId: "c1", anneeId: "a1" },
  { id: "b4", role: "delegue", dateElection: "2026-10-01", etudiantId: "autre", classeId: "c2", anneeId: "a1" },
];

describe("mandat au bureau de classe", () => {
  const m = managerSur(lignes);

  it("le titulaire en exercice est l'élu de l'élection la plus récente", async () => {
    expect((await titulaireEnExercice(m, "c1", "a1", "delegue"))?.id).toBe("b2");
    expect(await titulaireEnExercice(m, "c1", "a2", "delegue")).toBeNull();
  });

  it("le bureau en exercice compte au plus un délégué et un sous-délégué", async () => {
    expect((await bureauEnExercice(m, "c1", "a1")).map((b) => b.id)).toEqual(["b2", "b3"]);
  });

  it("mandatActif renvoie le mandat de l'étudiant en exercice, jamais un mandat remplacé ni celui d'une autre classe", async () => {
    expect((await mandatActif(m, "nouveau", "c1", "a1"))?.id).toBe("b2");
    expect((await mandatActif(m, "adjoint", "c1", "a1"))?.id).toBe("b3");
    expect(await mandatActif(m, "ancien", "c1", "a1")).toBeNull();
    expect(await mandatActif(m, "autre", "c1", "a1")).toBeNull();
  });
});
