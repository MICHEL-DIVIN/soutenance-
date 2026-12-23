import type { EntityManager } from "typeorm";
import { ClasseAnneeEntity } from "../entities/classe-annee.entity.js";
import { IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";

/**
 * Retrouve la classe d'une année désignée par `classeAnneeId`, ou par le couple `classeId` + `anneeId` (forme que
 * gardent les clients). La classe doit être ouverte pour cette année : rien n'est créé à la volée.
 */
export async function resoudreClasseAnnee(manager: EntityManager, ref: { classeAnneeId?: string | null; classeId?: string | null; anneeId?: string | null }): Promise<ClasseAnneeEntity> {
  const repo = manager.getRepository(ClasseAnneeEntity);
  if (ref.classeAnneeId) {
    const ca = await repo.findOne({ where: { id: ref.classeAnneeId }, relations: { classe: true, salle: true, annee: true } });
    if (!ca) throw new IntrouvableException("Classe de l'année introuvable.");
    if ((ref.classeId && ref.classeId !== ca.classeId) || (ref.anneeId && ref.anneeId !== ca.anneeId)) {
      throw new InvalideException("La classe de l'année ne correspond pas à la classe ou à l'année indiquées.");
    }
    return ca;
  }
  if (!ref.classeId || !ref.anneeId) throw new InvalideException("Désignez la classe de l'année (classeAnneeId), ou la classe et l'année.");
  const ca = await repo.findOne({ where: { classeId: ref.classeId, anneeId: ref.anneeId }, relations: { classe: true, salle: true, annee: true } });
  if (!ca) throw new IntrouvableException("Cette classe n'est pas ouverte pour cette année académique : ouvrez-la d'abord (classe de l'année).");
  return ca;
}
