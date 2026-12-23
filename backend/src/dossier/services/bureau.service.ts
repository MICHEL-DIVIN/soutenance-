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
   * pour l'année qui contient la date d'élection donne la classe de l'année du mandat (ancienne forme : `inscriptionId`). La date d'élection tombe dans l'année et n'est pas
   * dans le futur (une élection datée de demain évincerait dès aujourd'hui le délégué en place). Une seule
   * élection par rôle et par jour dans la classe, pas de réélection du titulaire déjà en exercice, et le délégué
   * ne peut pas être en même temps sous-délégué.
   */
  async creerElection(dto: CreerElectionDto) {
    const inscription = dto.inscriptionId
      ? await this.inscriptions.findOne({ where: { id: dto.inscriptionId }, relations: { classeAnnee: { annee: true } } })
      : await this.inscriptions
          .createQueryBuilder("i")
          .innerJoinAndSelect("i.classeAnnee", "ca")
          .innerJoinAndSelect("ca.annee", "a")
          .where('i."etudiantId" = :etudiantId', { etudiantId: dto.etudiantId })
          .andWhere('a."dateDebut" <= :date AND a."dateFin" >= :date', { date: dto.dateElection })
          .getOne();
    if (!inscription) {
      throw new IntrouvableException(dto.inscriptionId ? "Inscription introuvable." : "Cet étudiant n'est inscrit dans aucune classe pour l'année de la date d'élection.");
    }
    if (dto.etudiantId && dto.inscriptionId && dto.etudiantId !== inscription.etudiantId) throw new InvalideException("Cette inscription n'est pas celle de l'étudiant choisi.");
    const { classeAnneeId, etudiantId } = inscription;
    const { annee, anneeId } = inscription.classeAnnee;
    await exigerAnneeOuverte(this.bureaux.manager, anneeId);
    if (inscription.statut !== "actif" && inscription.statut !== "redoublant") {
      throw new InvalideException("Seul un étudiant inscrit (actif ou redoublant) peut être élu au bureau de sa classe.");
    }
    if (dto.dateElection < annee.dateDebut || dto.dateElection > annee.dateFin) {
      throw new InvalideException(`La date d'élection doit tomber dans l'année « ${annee.libelle} » (${annee.dateDebut} → ${annee.dateFin}).`);
    }
    if (dto.dateElection > aujourdhui()) throw new InvalideException("La date d'élection ne peut pas être dans le futur.");

    const role = LIBELLE_ROLE[dto.role];
    const derniere = await titulaireEnExercice(this.bureaux.manager, classeAnneeId, dto.role);
    if (derniere?.etudiantId === etudiantId) throw new ConflitException(`Cet étudiant est déjà ${role} en exercice de cette classe.`);
    if (derniere && derniere.dateElection >= dto.dateElection) {
      throw new ConflitException(`Une élection de ${role} du ${derniere.dateElection} existe déjà : une nouvelle élection doit être postérieure.`);
    }
    const autreRole: RoleBureau = dto.role === "delegue" ? "sous_delegue" : "delegue";
    const autre = await titulaireEnExercice(this.bureaux.manager, classeAnneeId, autreRole);
    if (autre?.etudiantId === etudiantId) {
      throw new ConflitException(`Cet étudiant est déjà ${LIBELLE_ROLE[autreRole]} de cette classe : un même étudiant ne cumule pas les deux mandats.`);
    }

    const cree = await avecContrainteFk(
      () => this.bureaux.save(this.bureaux.create({ id: genererId("bur"), etudiantId, classeAnneeId, role: dto.role, dateElection: dto.dateElection })),
      `Une élection de ${role} existe déjà à cette date pour cet étudiant.`,
    );
    const charge = await requeteMandats(this.bureaux.manager).innerJoinAndSelect("b.etudiant", "e").where("b.id = :id", { id: cree.id }).getOne();
    return this.versVue(charge as BureauDeClasseEntity, true, inscription.id);
  }

  /** Élections d'une classe et/ou d'une année (ou d'une classe de l'année), la plus récente d'abord ;
   * « en exercice » = l'élection la plus récente pour ce (classe de l'année, rôle). */
  async lister(classeId?: string, anneeId?: string, classeAnneeId?: string) {
    const requete = requeteMandats(this.bureaux.manager)
      .innerJoinAndSelect("b.etudiant", "e")
      .orderBy('b."dateElection"', "DESC");
    if (classeId) requete.andWhere('ca."classeId" = :classeId', { classeId });
    if (anneeId) requete.andWhere('ca."anneeId" = :anneeId', { anneeId });
    if (classeAnneeId) requete.andWhere('b."classeAnneeId" = :classeAnneeId', { classeAnneeId });
    const bureaux = await requete.getMany();
    const inscriptions = bureaux.length
      ? await this.inscriptions.find({ where: bureaux.map((b) => ({ etudiantId: b.etudiantId, classeAnneeId: b.classeAnneeId })), select: { id: true, etudiantId: true, classeAnneeId: true } })
      : [];
    const vus = new Set<string>();
    return bureaux.map((b) => {
      const cle = `${b.classeAnneeId}:${b.role}`;
      const enExercice = !vus.has(cle);
      vus.add(cle);
      const inscription = inscriptions.find((i) => i.etudiantId === b.etudiantId && i.classeAnneeId === b.classeAnneeId);
      return this.versVue(b, enExercice, inscription?.id ?? null);
    });
  }

  private versVue(b: BureauDeClasseEntity, enExercice: boolean, inscriptionId: string | null) {
    const e = b.etudiant;
    return {
      id: b.id,
      etudiantId: b.etudiantId,
      classeAnneeId: b.classeAnneeId,
      inscriptionId,
      classeId: b.classeAnnee.classeId,
      anneeId: b.classeAnnee.anneeId,
      role: b.role,
      dateElection: b.dateElection,
      etudiant: { id: e.id, nom: e.nom, prenom: e.prenom, matricule: e.matricule },
      enExercice,
    };
  }

  /** Étudiant titulaire en exercice d'un rôle pour une classe de l'année, ou `null`. */
  async detenteurActuel(classeAnneeId: string, role: RoleBureau): Promise<string | null> {
    return (await titulaireEnExercice(this.bureaux.manager, classeAnneeId, role))?.etudiantId ?? null;
  }

  /** Mandat (délégué ou sous-délégué) en exercice que l'étudiant détient dans cette classe de l'année. */
  mandatActif(etudiantId: string, classeAnneeId: string): Promise<BureauDeClasseEntity | null> {
    return mandatActif(this.bureaux.manager, etudiantId, classeAnneeId);
  }

  /** Un délégué OU un sous-délégué de sa classe peut soumettre la fiche de cours. */
  async detientUnMandat(etudiantId: string, classeAnneeId: string): Promise<boolean> {
    return (await this.mandatActif(etudiantId, classeAnneeId)) !== null;
  }
}
