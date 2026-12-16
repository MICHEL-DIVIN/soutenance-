import { describe, expect, it, vi } from "vitest";
import type { Repository } from "typeorm";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import type { SessionEntity } from "../entities/session.entity.js";
import { deriverRoles } from "../roles.js";
import { hacherJeton } from "../securite.js";
import { SessionService } from "./session.service.js";

/** Une session d'étudiant valide, avec un vrai `EtudiantEntity` (les rôles se déduisent de la classe). */
function uneSession(surcharge: Partial<SessionEntity> = {}, statutCompte = "actif"): SessionEntity {
  const utilisateur = Object.assign(new EtudiantEntity(), { id: "usr_1", statutCompte });
  return { id: "ses_1", tokenHash: hacherJeton("jeton"), utilisateurId: "usr_1", utilisateur, expiresAt: new Date(Date.now() + 3_600_000), ...surcharge } as SessionEntity;
}

function service(session: SessionEntity | null, inscriptions = { inscriptions: 0, valides: 0 }) {
  const findOne = vi.fn().mockResolvedValue(session);
  const del = vi.fn().mockResolvedValue(undefined);
  // Aucune inscription : la règle d'expiration ne s'applique pas (voir expiration-compte.ts).
  const manager = { query: vi.fn().mockResolvedValue([inscriptions]) };
  const repo = { findOne, delete: del, manager } as unknown as Repository<SessionEntity>;
  return { service: new SessionService(repo), findOne, del };
}

describe("SessionService.resoudre - cache", () => {
  it("ne lit la base qu'une fois pour des requêtes rapprochées", async () => {
    const { service: s, findOne } = service(uneSession());
    await s.resoudre("jeton");
    await s.resoudre("jeton");
    await s.resoudre("jeton");
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it("conserve la classe de l'utilisateur (les rôles dépendent de instanceof)", async () => {
    const { service: s } = service(uneSession());
    await s.resoudre("jeton");
    const depuisCache = await s.resoudre("jeton");
    expect(deriverRoles(depuisCache!.utilisateur)).toEqual(["etudiant"]);
  });

  it("rend une copie : modifier l'utilisateur d'une requête n'altère pas les suivantes", async () => {
    const { service: s } = service(uneSession());
    const premiere = await s.resoudre("jeton");
    premiere!.utilisateur.statutCompte = "suspendu";
    const seconde = await s.resoudre("jeton");
    expect(seconde!.utilisateur.statutCompte).toBe("actif");
  });

  it("revérifie l'expiration de la session même quand elle vient du cache", async () => {
    vi.useFakeTimers();
    try {
      const { service: s } = service(uneSession({ expiresAt: new Date(Date.now() + 5_000) }));
      expect(await s.resoudre("jeton")).not.toBeNull();
      vi.advanceTimersByTime(6_000);
      expect(await s.resoudre("jeton")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("relit la base une fois la durée du cache écoulée", async () => {
    vi.useFakeTimers();
    try {
      const { service: s, findOne } = service(uneSession());
      await s.resoudre("jeton");
      vi.advanceTimersByTime(16_000);
      await s.resoudre("jeton");
      expect(findOne).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("la déconnexion coupe l'accès immédiatement", async () => {
    const { service: s, findOne } = service(uneSession());
    await s.resoudre("jeton");
    await s.supprimerParJeton("jeton");
    findOne.mockResolvedValueOnce(null);
    expect(await s.resoudre("jeton")).toBeNull();
    expect(findOne).toHaveBeenCalledTimes(2);
  });

  it("suspendre ou réinitialiser un compte coupe toutes ses sessions immédiatement", async () => {
    const { service: s, findOne } = service(uneSession());
    await s.resoudre("jeton");
    await s.supprimerToutesDe("usr_1");
    findOne.mockResolvedValueOnce(null);
    expect(await s.resoudre("jeton")).toBeNull();
  });

  it("ne met jamais en cache un compte non actif", async () => {
    const { service: s, findOne } = service(uneSession({}, "suspendu"));
    expect(await s.resoudre("jeton")).toBeNull();
    expect(await s.resoudre("jeton")).toBeNull();
    expect(findOne).toHaveBeenCalledTimes(2);
  });

  it("refuse la session d'un étudiant dont l'année d'inscription est terminée (RG-COMPTE-EXP)", async () => {
    const { service: s } = service(uneSession(), { inscriptions: 1, valides: 0 });
    expect(await s.resoudre("jeton")).toBeNull();
  });

  it("garde la session d'un étudiant réinscrit pour l'année en cours", async () => {
    const { service: s } = service(uneSession(), { inscriptions: 2, valides: 1 });
    expect(await s.resoudre("jeton")).not.toBeNull();
  });
});
