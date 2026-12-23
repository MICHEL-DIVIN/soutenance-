import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { BureauDeClasseEntity, type RoleBureau } from "../entities/bureau-de-classe.entity.js";
import { InscriptionEntity } from "../entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import type { CreerElectionDto } from "../dto/bureau.dto.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { aujourdhui } from "../../common/util/dates.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";
import { mandatActif, requeteMandats, titulaireEnExercice } from "../mandat.js";

const LIBELLE_ROLE: Record<RoleBureau, string> = { delegue: "délégué", sous_delegue: "sous-délégué" };

@Injectable()
export class BureauService {
  constructor(
    @InjectRepository(BureauDeClasseEntity) private readonly bureaux: Repository<BureauDeClasseEntity>,
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
  ) {}

  /**
   * Élection au bureau de classe, par la scolarité. L'élu est un étudiant ; son inscription (active ou redoublant)
   * pour l'année qui contient la date d'élection donne la classe et l'année (ancienne forme : `inscriptionId`). La date d'élection tombe dans l'année et n'est pas
   * dans le futur (une élection datée de demain évincerait dès aujourd'hui le délégué en place). Une seule
   * élection par rôle et par jour dans la classe, pas de réélection du titulaire déjà en exercice, et le délégué
   * ne peut pas être en même temps sous-délégué.
   */
  async creerElection(dto: CreerElectionDto) {
    const inscription = dto.inscriptionId
      ? await this.inscriptions.findOne({ where: { id: dto.inscriptionId }, relations: { annee: true } })
      : await this.inscriptions
          .createQueryBuilder("i")
          .innerJoinAndSelect("i.annee", "a")
          .where('i."etudiantId" = :etudiantId', { etudiantId: dto.etudiantId })
          .andWhere('a."dateDebut" <= :date AND a."dateFin" >= :date', { date: dto.dateElection })
          .getOne();
    if (!inscription) {
      throw new IntrouvableException(dto.inscriptionId ? "Inscription introuvable." : "Cet étudiant n'est inscrit dans aucune classe pour l'année de la date d'élection.");
    }
    if (dto.etudiantId && dto.inscriptionId && dto.etudiantId !== inscription.etudiantId) throw new InvalideException("Cette inscription n'est pas celle de l'étudiant choisi.");
    const { annee, classeId, anneeId, etudiantId } = inscription;
    await exigerAnneeOuverte(this.bureaux.manager, anneeId);
    if (inscription.statut !== "actif" && inscription.statut !== "redoublant") {
      throw new InvalideException("Seul un étudiant inscrit (actif ou redoublant) peut être élu au bureau de sa classe.");
    }
    if (dto.dateElection < annee.dateDebut || dto.dateElection > annee.dateFin) {
      throw new InvalideException(`La date d'élection doit tomber dans l'année « ${annee.libelle} » (${annee.dateDebut} → ${annee.dateFin}).`);
    }
    if (dto.dateElection > aujourdhui()) throw new InvalideException("La date d'élection ne peut pas être dans le futur.");

    const role = LIBELLE_ROLE[dto.role];
    const derniere = await titulaireEnExercice(this.bureaux.manager, classeId, anneeId, dto.role);
    if (derniere?.etudiantId === etudiantId) throw new ConflitException(`Cet étudiant est déjà ${role} en exercice de cette classe.`);
    if (derniere && derniere.dateElection >= dto.dateElection) {
      throw new ConflitException(`Une élection de ${role} du ${derniere.dateElection} existe déjà : une nouvelle élection doit être postérieure.`);
    }
    const autreRole: RoleBureau = dto.role === "delegue" ? "sous_delegue" : "delegue";
    const autre = await titulaireEnExercice(this.bureaux.manager, classeId, anneeId, autreRole);
    if (autre?.etudiantId === etudiantId) {
      throw new ConflitException(`Cet étudiant est déjà ${LIBELLE_ROLE[autreRole]} de cette classe : un même étudiant ne cumule pas les deux mandats.`);
    }

    const cree = await avecContrainteFk(
      () => this.bureaux.save(this.bureaux.create({ id: genererId("bur"), etudiantId, role: dto.role, dateElection: dto.dateElection })),
      `Une élection de ${role} existe déjà à cette date pour cet étudiant.`,
    );
    const charge = await requeteMandats(this.bureaux.manager).innerJoinAndSelect("b.etudiant", "e").where("b.id = :id", { id: cree.id }).getOne();
    return this.versVue(charge as BureauDeClasseEntity, true);
  }

  /** Élections d'une classe et/ou d'une année (lues dans l'inscription de l'élu pour l'année de l'élection), la plus
   * récente d'abord ;
   * « en exercice » = l'élection la plus récente pour ce (classe, année, rôle). */
  async lister(classeId?: string, anneeId?: string) {
    const requete = requeteMandats(this.bureaux.manager)
      .innerJoinAndSelect("b.etudiant", "e")
      .orderBy('b."dateElection"', "DESC");
    if (classeId) requete.andWhere('i."classeId" = :classeId', { classeId });
    if (anneeId) requete.andWhere('i."anneeId" = :anneeId', { anneeId });
    const bureaux = await requete.getMany();
    const vus = new Set<string>();
    return bureaux.map((b) => {
      const cle = `${b.inscription!.classeId}:${b.inscription!.anneeId}:${b.role}`;
      const enExercice = !vus.has(cle);
      vus.add(cle);
      return this.versVue(b, enExercice);
    });
  }

  private versVue(b: BureauDeClasseEntity, enExercice: boolean) {
    const e = b.etudiant;
    return {
      id: b.id,
      etudiantId: b.etudiantId,
      inscriptionId: b.inscription!.id,
      classeId: b.inscription!.classeId,
      anneeId: b.inscription!.anneeId,
      role: b.role,
      dateElection: b.dateElection,
      etudiant: { id: e.id, nom: e.nom, prenom: e.prenom, matricule: e.matricule },
      enExercice,
    };
  }

  /** Étudiant titulaire en exercice d'un rôle pour une classe et une année, ou `null`. */
  async detenteurActuel(classeId: string, anneeId: string, role: RoleBureau): Promise<string | null> {
    return (await titulaireEnExercice(this.bureaux.manager, classeId, anneeId, role))?.etudiantId ?? null;
  }

  /** Mandat (délégué ou sous-délégué) en exercice que l'étudiant détient dans cette classe pour cette année. */
  mandatActif(etudiantId: string, classeId: string, anneeId: string): Promise<BureauDeClasseEntity | null> {
    return mandatActif(this.bureaux.manager, etudiantId, classeId, anneeId);
  }

  /** Un délégué OU un sous-délégué de sa classe peut soumettre la fiche de cours. */
  async detientUnMandat(etudiantId: string, classeId: string, anneeId: string): Promise<boolean> {
    return (await this.mandatActif(etudiantId, classeId, anneeId)) !== null;
  }
}
