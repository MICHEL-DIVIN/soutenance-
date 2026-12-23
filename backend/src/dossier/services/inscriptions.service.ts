import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, Not, Repository, type EntityManager } from "typeorm";
import { InscriptionEntity } from "../entities/inscription.entity.js";
import { BureauDeClasseEntity } from "../entities/bureau-de-classe.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { CreerInscriptionDto, ModifierInscriptionDto } from "../dto/inscription.dto.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";
import { resoudreClasseAnnee } from "../../planification/services/classes-annees.js";

const DEJA_INSCRIT = "Cet étudiant est déjà inscrit pour cette année : changez la classe de son inscription au lieu d'en créer une seconde.";

/** Une seule inscription par étudiant et par année (règle d'eduKa, que la base ne porte plus depuis que l'année se lit
 * dans la classe de l'année) : contrôlée sous verrou consultatif (étudiant), pour départager deux écritures simultanées. */
export async function exigerSeuleInscriptionDeLAnnee(manager: EntityManager, etudiantId: string, anneeId: string, idExclu: string | null = null): Promise<void> {
  await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`inscription|${etudiantId}`]);
  const existe = await manager
    .getRepository(InscriptionEntity)
    .exists({ where: { etudiantId, classeAnnee: { anneeId }, ...(idExclu ? { id: Not(idExclu) } : {}) } });
  if (existe) throw new ConflitException(DEJA_INSCRIT);
}

/** Vue d'une inscription (classe et année lues dans la classe de l'année). */
export function inscriptionVue(i: InscriptionEntity) {
  return {
    id: i.id,
    etudiantId: i.etudiantId,
    classeAnneeId: i.classeAnneeId,
    classeId: i.classeAnnee?.classeId ?? null,
    anneeId: i.classeAnnee?.anneeId ?? null,
    dateInscription: i.dateInscription,
    statut: i.statut,
  };
}

@Injectable()
export class InscriptionsService {
  constructor(
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
    private readonly dataSource: DataSource,
  ) {}

  /** Réinscription d'un étudiant connu : un compte ÉTUDIANT (jamais un enseignant ou un administratif), une classe
   * ouverte pour l'année (`classeAnneeId`, ou `classeId` + `anneeId`), et une seule inscription par étudiant et par
   * année - sinon l'étudiant serait dans deux classes, pointerait dans les deux et serait marqué absent dans les deux à
   * chaque clôture. */
  async creer(dto: CreerInscriptionDto) {
    if (!(await this.etudiants.exists({ where: { id: dto.etudiantId } }))) throw new IntrouvableException("Étudiant introuvable.");
    const cree = await avecContrainteFk(
      () =>
        this.dataSource.transaction(async (m) => {
          const ca = await resoudreClasseAnnee(m, dto);
          await exigerAnneeOuverte(m, ca.anneeId);
          if (dto.dateInscription > ca.annee.dateFin) throw new InvalideException(`La date d'inscription est postérieure à la fin de l'année « ${ca.annee.libelle} ».`);
          await exigerSeuleInscriptionDeLAnnee(m, dto.etudiantId, ca.anneeId);
          const repo = m.getRepository(InscriptionEntity);
          return repo.save(repo.create({ id: genererId("ins"), etudiantId: dto.etudiantId, classeAnneeId: ca.id, dateInscription: dto.dateInscription, statut: dto.statut ?? "actif" }));
        }),
      DEJA_INSCRIT,
    );
    return inscriptionVue(await this.inscriptions.findOneOrFail({ where: { id: cree.id }, relations: { classeAnnee: true } }));
  }

  /** Seuls la classe (de la même année), le statut et la date changent : l'étudiant et l'année d'une inscription sont
   * fixes. */
  async modifier(id: string, dto: ModifierInscriptionDto) {
    const i = await this.inscriptions.findOne({ where: { id }, relations: { classeAnnee: true } });
    if (!i) throw new IntrouvableException("Inscription introuvable.");
    await exigerAnneeOuverte(this.inscriptions.manager, i.classeAnnee.anneeId);
    if (dto.classeAnneeId !== undefined || dto.classeId !== undefined) {
      const ca = await resoudreClasseAnnee(this.inscriptions.manager, { classeAnneeId: dto.classeAnneeId, classeId: dto.classeId, anneeId: dto.classeAnneeId ? undefined : i.classeAnnee.anneeId });
      if (ca.anneeId !== i.classeAnnee.anneeId) throw new InvalideException("Une inscription ne change pas d'année : créez une inscription pour l'autre année.");
      if (ca.id !== i.classeAnneeId) {
        // Le mandat au bureau est rattaché à la classe de l'année : changer de classe le laisserait dans l'autre classe.
        if (await this.dataSource.getRepository(BureauDeClasseEntity).exists({ where: { etudiantId: i.etudiantId, classeAnneeId: i.classeAnneeId } })) {
          throw new ConflitException("Cet étudiant a été élu au bureau de sa classe cette année : son inscription ne peut pas changer de classe.");
        }
        i.classeAnneeId = ca.id;
        i.classeAnnee = ca;
      }
    }
    if (dto.statut !== undefined) i.statut = dto.statut;
    if (dto.dateInscription !== undefined) i.dateInscription = dto.dateInscription;
    await avecContrainteFk(() => this.inscriptions.save(i), DEJA_INSCRIT);
    return inscriptionVue(i);
  }

  /** Étudiants actifs (actif ou redoublant) inscrits dans une classe de l'année - utilisé par le module Pointage (CU10 :
   * l'étudiant qui scanne doit être inscrit ; CU13 : qui matérialiser en absent). */
  async etudiantsInscrits(classeAnneeId: string): Promise<string[]> {
    const lignes = await this.inscriptions.find({ where: { classeAnneeId, statut: In(["actif", "redoublant"]) }, select: { etudiantId: true } });
    return lignes.map((l) => l.etudiantId);
  }

  async estInscrit(etudiantId: string, classeAnneeId: string): Promise<boolean> {
    return this.inscriptions.exists({ where: { etudiantId, classeAnneeId, statut: In(["actif", "redoublant"]) } });
  }

  /** Classe de l'année où l'étudiant est inscrit (actif ou redoublant) pour une année donnée - `null` si aucune. */
  async classeActuelle(etudiantId: string, anneeId: string): Promise<string | null> {
    const inscription = await this.inscriptions.findOne({ where: { etudiantId, classeAnnee: { anneeId }, statut: In(["actif", "redoublant"]) } });
    return inscription?.classeAnneeId ?? null;
  }
}
