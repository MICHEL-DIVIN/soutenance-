import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { BureauDeClasseEntity, type RoleBureau } from "../entities/bureau-de-classe.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { filtresDefinis } from "../../common/util/filtres.js";
import type { CreerElectionDto } from "../dto/bureau.dto.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { ClasseEntity } from "../../planification/entities/classe.entity.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";
import { InscriptionsService } from "./inscriptions.service.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { aujourdhui } from "../../common/util/dates.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";

const LIBELLE_ROLE: Record<RoleBureau, string> = { delegue: "délégué", sous_delegue: "sous-délégué" };

@Injectable()
export class BureauService {
  constructor(
    @InjectRepository(BureauDeClasseEntity) private readonly bureaux: Repository<BureauDeClasseEntity>,
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    private readonly inscriptions: InscriptionsService,
  ) {}

  /**
   * CU15. L'élu est un ÉTUDIANT inscrit (actif ou redoublant) dans cette classe pour cette année ; la date
   * d'élection tombe dans l'année et n'est pas dans le futur (une élection datée de demain évincerait dès
   * aujourd'hui le délégué en place). Pas de doublon : une seule élection par rôle et par jour, pas de
   * réélection du titulaire déjà en exercice, et le délégué ne peut pas être en même temps sous-délégué.
   */
  async creerElection(dto: CreerElectionDto) {
    if (!(await this.classes.exists({ where: { id: dto.classeId } }))) throw new IntrouvableException("Classe introuvable.");
    const annee = await this.annees.findOne({ where: { id: dto.anneeId } });
    if (!annee) throw new IntrouvableException("Année académique introuvable.");
    await exigerAnneeOuverte(this.annees.manager, annee.id);
    if (!(await this.etudiants.exists({ where: { id: dto.etudiantId } }))) throw new IntrouvableException("Étudiant introuvable.");
    if (!(await this.inscriptions.estInscrit(dto.etudiantId, dto.classeId, dto.anneeId))) {
      throw new InvalideException("Cet étudiant n'est pas inscrit dans cette classe pour cette année.");
    }
    if (dto.dateElection < annee.dateDebut || dto.dateElection > annee.dateFin) {
      throw new InvalideException(`La date d'élection doit tomber dans l'année « ${annee.libelle} » (${annee.dateDebut} → ${annee.dateFin}).`);
    }
    if (dto.dateElection > aujourdhui()) throw new InvalideException("La date d'élection ne peut pas être dans le futur.");

    const role = LIBELLE_ROLE[dto.role];
    const derniere = await this.bureaux.findOne({ where: { classeId: dto.classeId, anneeId: dto.anneeId, role: dto.role }, order: { dateElection: "DESC" } });
    if (derniere?.etudiantId === dto.etudiantId) throw new ConflitException(`Cet étudiant est déjà ${role} en exercice de cette classe.`);
    if (derniere && derniere.dateElection >= dto.dateElection) {
      throw new ConflitException(`Une élection de ${role} du ${derniere.dateElection} existe déjà : une nouvelle élection doit être postérieure.`);
    }
    const autreRole: RoleBureau = dto.role === "delegue" ? "sous_delegue" : "delegue";
    if ((await this.detenteurActuel(dto.classeId, dto.anneeId, autreRole)) === dto.etudiantId) {
      throw new ConflitException(`Cet étudiant est déjà ${LIBELLE_ROLE[autreRole]} de cette classe : un même étudiant ne cumule pas les deux mandats.`);
    }

    const cree = await avecContrainteFk(
      () => this.bureaux.save(this.bureaux.create(Object.assign({ id: genererId("bur") }, dto))),
      `Une élection de ${role} existe déjà à cette date pour cette classe.`,
    );
    const avecEtudiant = await this.bureaux.findOne({ where: { id: cree.id }, relations: { etudiant: true } });
    return this.versVue(avecEtudiant as BureauDeClasseEntity);
  }

  /** Porte `listerBureaux`/`MandatVue` de `lib/server/vues.ts` - « en exercice » = l'élection la plus
   * récente pour ce (classe, année, rôle), voir `detenteurActuel`. */
  async lister(classeId?: string, anneeId?: string) {
    const bureaux = await this.bureaux.find({ where: filtresDefinis({ classeId, anneeId }), relations: { etudiant: true }, order: { dateElection: "DESC" } });
    if (bureaux.length === 0) return [];
    const enExercice = new Set<string>();
    for (const cle of new Set(bureaux.map((b) => `${b.classeId}:${b.anneeId}:${b.role}`))) {
      const [classe, annee, role] = cle.split(":");
      const detenteur = bureaux.find((b) => b.classeId === classe && b.anneeId === annee && b.role === role);
      if (detenteur) enExercice.add(detenteur.id);
    }
    return bureaux.map((b) => this.versVue(b, enExercice.has(b.id)));
  }

  private versVue(b: BureauDeClasseEntity, enExercice = false) {
    return {
      id: b.id,
      classeId: b.classeId,
      anneeId: b.anneeId,
      role: b.role,
      dateElection: b.dateElection,
      etudiant: { id: b.etudiant.id, nom: b.etudiant.nom, prenom: b.etudiant.prenom, matricule: b.etudiant.matricule },
      enExercice,
    };
  }

  /** « En exercice » = l'élection la plus récente pour ce (classe, année, rôle) - jamais une suppression, une
   * nouvelle élection supersède silencieusement la précédente. */
  async detenteurActuel(classeId: string, anneeId: string, role: RoleBureau): Promise<string | null> {
    const election = await this.bureaux.findOne({ where: { classeId, anneeId, role }, order: { dateElection: "DESC" } });
    return election?.etudiantId ?? null;
  }

  /** CU5 : un délégué OU un sous-délégué de sa classe actuelle peut soumettre la fiche de cours. */
  async detientUnMandat(etudiantId: string, classeId: string, anneeId: string): Promise<boolean> {
    const [delegue, sousDelegue] = await Promise.all([
      this.detenteurActuel(classeId, anneeId, "delegue"),
      this.detenteurActuel(classeId, anneeId, "sous_delegue"),
    ]);
    return delegue === etudiantId || sousDelegue === etudiantId;
  }
}
