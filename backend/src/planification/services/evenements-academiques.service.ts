import { AvisPushService } from "../../push/avis-push.service.js";
import { sansIndefinis } from "../../common/util/sans-indefinis.js";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { EvenementAcademiqueEntity } from "../entities/evenement-academique.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { suspendLesCours } from "../entities/enums.js";
import { evenementConcerneSemestre } from "../regles.js";
import { genererId } from "../../common/util/id-generator.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { normaliserLibelle } from "../../common/util/texte.js";
import type { CreerEvenementAcademiqueDto, ModifierEvenementAcademiqueDto } from "../dto/evenement-academique.dto.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";

/**
 * Calendrier académique institutionnel (congés, sessions d'examens, conseils pédagogiques,
 * soutenances, concours d'entrée...) : direction uniquement (voir le guard du contrôleur). Lecture publiée
 * via `/referentiel` (`ReferentielService`), pas de route de liste dédiée.
 */
@Injectable()
export class EvenementsAcademiquesService {
  constructor(
    @InjectRepository(EvenementAcademiqueEntity) private readonly evenements: Repository<EvenementAcademiqueEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    private readonly avis: AvisPushService,
  ) {}

  async creer(dto: CreerEvenementAcademiqueDto) {
    this.verifierDates(dto.dateDebut, dto.dateFin);
    await exigerAnneeOuverte(this.evenements.manager, dto.anneeId);
    await this.verifierCoherence({ id: null, anneeId: dto.anneeId, type: dto.type, libelle: dto.libelle, dateDebut: dto.dateDebut, dateFin: dto.dateFin });
    const cree = await this.evenements.save(this.evenements.create(Object.assign({ id: genererId("eva") }, dto)));
    const seancesAnnulees = await this.annulerSeancesSuspendues(cree);
    return Object.assign({}, cree, { seancesAnnulees });
  }

  async modifier(id: string, dto: ModifierEvenementAcademiqueDto) {
    const e = await this.evenements.findOne({ where: { id } });
    if (!e) throw new IntrouvableException("Événement académique introuvable.");
    await exigerAnneeOuverte(this.evenements.manager, e.anneeId);
    if (dto.anneeId) await exigerAnneeOuverte(this.evenements.manager, dto.anneeId);
    this.verifierDates(dto.dateDebut ?? e.dateDebut, dto.dateFin ?? e.dateFin);
    await this.verifierCoherence({ ...e, ...sansIndefinis(dto) });
    Object.assign(e, sansIndefinis(dto));
    const sauvegarde = await this.evenements.save(e);
    const seancesAnnulees = await this.annulerSeancesSuspendues(sauvegarde);
    return Object.assign({}, sauvegarde, { seancesAnnulees });
  }

  async supprimer(id: string) {
    const e = await this.evenements.findOne({ where: { id } });
    if (!e) throw new IntrouvableException("Événement académique introuvable.");
    await exigerAnneeOuverte(this.evenements.manager, e.anneeId);
    await this.evenements.delete({ id });
    // Volontairement asymétrique : supprimer/raccourcir un événement ne « réanime » jamais une séance déjà
    // annulée par lui - resurgir automatiquement une séance dont la fenêtre est peut-être déjà passée (ou
    // dont l'enseignant/la salle a été réaffecté depuis) serait plus risqué que de laisser la Scolarité la
    // rétablir à la main si besoin.
  }

  /** L'année existe et contient l'événement ; pas de doublon : même type, même libellé (casse, accents et espaces
   * ignorés) et périodes qui se chevauchent dans la même année. */
  private async verifierCoherence(e: { id: string | null; anneeId: string; type: string; libelle: string; dateDebut: string; dateFin: string }): Promise<void> {
    const annee = await this.annees.findOne({ where: { id: e.anneeId } });
    if (!annee) throw new IntrouvableException("Année académique introuvable.");
    if (e.dateDebut < annee.dateDebut || e.dateFin > annee.dateFin) {
      throw new InvalideException(`L'événement doit tenir dans l'année « ${annee.libelle} » (${annee.dateDebut} → ${annee.dateFin}).`);
    }
    const cle = normaliserLibelle(e.libelle);
    if (!cle) throw new InvalideException("Le libellé doit contenir au moins une lettre ou un chiffre.");
    const doublon = (await this.evenements.find({ where: { anneeId: e.anneeId, type: e.type as EvenementAcademiqueEntity["type"] } })).find(
      (x) => x.id !== e.id && normaliserLibelle(x.libelle) === cle && x.dateDebut <= e.dateFin && e.dateDebut <= x.dateFin,
    );
    if (doublon) throw new ConflitException(`L'événement « ${doublon.libelle} » (${doublon.dateDebut} → ${doublon.dateFin}) existe déjà sur cette période.`);
  }

  private verifierDates(dateDebut: string, dateFin: string): void {
    if (dateFin < dateDebut) throw new InvalideException("La date de fin ne peut pas précéder la date de début.");
  }

  /**
   * Un congé/une session d'examens/de rattrapage annule rétroactivement les séances déjà générées qui
   * tombent dans sa période et concernent sa parité de semestres (ou tout le monde, si `semestresConcernes`
   * est `null`) - seulement celles encore `prevue` (jamais une séance déjà en cours, effectuée ou annulée : on
   * ne défait jamais un fait accompli). Empêche aussi une nouvelle génération sur ces dates,
   * voir `PublicationService.publier`.
   */
  private async annulerSeancesSuspendues(evenement: EvenementAcademiqueEntity): Promise<number> {
    if (!suspendLesCours(evenement.type)) return 0;

    const candidates = await this.seances
      .createQueryBuilder("s")
      .innerJoinAndSelect("s.emploiDuTemps", "edt")
      .innerJoinAndSelect("edt.classe", "cls")
      .innerJoinAndSelect("edt.ue", "ue")
      .innerJoinAndSelect("ue.unite", "unite")
      .innerJoinAndSelect("unite.semestre", "sem")
      .where("s.statut = :statut", { statut: "prevue" })
      .andWhere("s.date >= :debut", { debut: evenement.dateDebut })
      .andWhere("s.date <= :fin", { fin: evenement.dateFin })
      .andWhere("unite.anneeId = :anneeId", { anneeId: evenement.anneeId })
      .getMany();

    const idsAAnnuler = candidates
      .filter((s) => {
        // Le semestre de la séance se lit dans l'UE de son ECUE.
        return evenementConcerneSemestre(evenement.semestresConcernes, s.emploiDuTemps.ue.unite.semestre.numero);
      })
      .map((s) => s.id);

    if (idsAAnnuler.length > 0) {
      await this.seances.update({ id: In(idsAAnnuler) }, { statut: "annulee" });
      void this.avis.seancesSuspendues(idsAAnnuler, evenement.libelle);
    }
    return idsAAnnuler.length;
  }
}
