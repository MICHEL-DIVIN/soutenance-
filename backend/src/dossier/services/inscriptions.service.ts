import { Injectable } from "@nestjs/common";
import { sansIndefinis } from "../../common/util/sans-indefinis.js";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { InscriptionEntity } from "../entities/inscription.entity.js";
import { BureauDeClasseEntity } from "../entities/bureau-de-classe.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { ClasseEntity } from "../../planification/entities/classe.entity.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { CreerInscriptionDto, ModifierInscriptionDto } from "../dto/inscription.dto.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";

const DEJA_INSCRIT = "Cet étudiant est déjà inscrit pour cette année : changez la classe de son inscription au lieu d'en créer une seconde.";

@Injectable()
export class InscriptionsService {
  constructor(
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
  ) {}

  /** Réinscription d'un étudiant connu : un compte ÉTUDIANT (jamais un enseignant ou un administratif), une
   * classe et une année existantes, et une seule inscription par étudiant et par année - sinon l'étudiant
   * serait dans deux classes, pointerait dans les deux et serait marqué absent dans les deux à chaque clôture. */
  async creer(dto: CreerInscriptionDto) {
    if (!(await this.etudiants.exists({ where: { id: dto.etudiantId } }))) throw new IntrouvableException("Étudiant introuvable.");
    if (!(await this.classes.exists({ where: { id: dto.classeId } }))) throw new IntrouvableException("Classe introuvable.");
    const annee = await this.annees.findOne({ where: { id: dto.anneeId } });
    if (!annee) throw new IntrouvableException("Année académique introuvable.");
    await exigerAnneeOuverte(this.annees.manager, annee.id);
    if (dto.dateInscription > annee.dateFin) throw new InvalideException(`La date d'inscription est postérieure à la fin de l'année « ${annee.libelle} ».`);
    if (await this.inscriptions.exists({ where: { etudiantId: dto.etudiantId, anneeId: dto.anneeId } })) throw new ConflitException(DEJA_INSCRIT);
    return avecContrainteFk(() => this.inscriptions.save(this.inscriptions.create(Object.assign({ id: genererId("ins"), statut: dto.statut ?? "actif" }, dto))), DEJA_INSCRIT);
  }

  /** Seuls la classe, le statut et la date changent : l'étudiant et l'année d'une inscription sont fixes. */
  async modifier(id: string, dto: ModifierInscriptionDto) {
    const i = await this.inscriptions.findOne({ where: { id } });
    if (!i) throw new IntrouvableException("Inscription introuvable.");
    await exigerAnneeOuverte(this.inscriptions.manager, i.anneeId);
    if (dto.classeId !== undefined && !(await this.classes.exists({ where: { id: dto.classeId } }))) throw new IntrouvableException("Classe introuvable.");
    // Le mandat au bureau de classe est rattaché à l'inscription : changer la classe le déplacerait dans l'autre classe.
    if (dto.classeId !== undefined && dto.classeId !== i.classeId && (await this.inscriptions.manager.getRepository(BureauDeClasseEntity).exists({ where: { inscriptionId: id } }))) {
      throw new ConflitException("Cet étudiant a été élu au bureau de sa classe cette année : son inscription ne peut pas changer de classe.");
    }
    Object.assign(i, sansIndefinis(dto));
    return this.inscriptions.save(i);
  }

  /** Étudiants actifs (actif ou redoublant) inscrits dans une classe pour une année donnée - utilisé par le
   * module Pointage (CU10 : l'étudiant qui scanne doit être inscrit ; CU13 : qui matérialiser en absent). */
  async etudiantsInscrits(classeId: string, anneeId: string): Promise<string[]> {
    const lignes = await this.inscriptions.find({ where: { classeId, anneeId }, select: { etudiantId: true, statut: true } });
    return lignes.filter((l) => l.statut === "actif" || l.statut === "redoublant").map((l) => l.etudiantId);
  }

  async estInscrit(etudiantId: string, classeId: string, anneeId: string): Promise<boolean> {
    const inscrits = await this.etudiantsInscrits(classeId, anneeId);
    return inscrits.includes(etudiantId);
  }

  /** Classe où l'étudiant est inscrit (actif ou redoublant) pour une année donnée - `null` si aucune. */
  async classeActuelle(etudiantId: string, anneeId: string): Promise<string | null> {
    const inscription = await this.inscriptions.findOne({ where: { etudiantId, anneeId, statut: In(["actif", "redoublant"]) } });
    return inscription?.classeId ?? null;
  }
}
