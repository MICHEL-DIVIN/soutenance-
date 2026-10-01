import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { EvenementAcademiqueEntity } from "../entities/evenement-academique.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { suspendLesCours } from "../entities/enums.js";
import { pariteSemestreLmd } from "../regles.js";
import { genererId } from "../../common/util/id-generator.js";
import { IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { CreerEvenementAcademiqueDto, ModifierEvenementAcademiqueDto } from "../dto/evenement-academique.dto.js";

/**
 * CU37 — calendrier académique institutionnel (congés, sessions d'examens, conseils pédagogiques,
 * soutenances, concours d'entrée...) : direction uniquement (voir le guard du contrôleur). Lecture publiée
 * via `/referentiel` (`ReferentielService`), pas de route de liste dédiée.
 */
@Injectable()
export class EvenementsAcademiquesService {
  constructor(
    @InjectRepository(EvenementAcademiqueEntity) private readonly evenements: Repository<EvenementAcademiqueEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
  ) {}

  async creer(dto: CreerEvenementAcademiqueDto) {
    this.verifierDates(dto.dateDebut, dto.dateFin);
    const cree = await this.evenements.save(this.evenements.create(Object.assign({ id: genererId("eva") }, dto)));
    const seancesAnnulees = await this.annulerSeancesSuspendues(cree);
    return { ...cree, seancesAnnulees };
  }

  async modifier(id: string, dto: ModifierEvenementAcademiqueDto) {
    const e = await this.evenements.findOne({ where: { id } });
    if (!e) throw new IntrouvableException("Événement académique introuvable.");
    this.verifierDates(dto.dateDebut ?? e.dateDebut, dto.dateFin ?? e.dateFin);
    Object.assign(e, dto);
    const sauvegarde = await this.evenements.save(e);
    const seancesAnnulees = await this.annulerSeancesSuspendues(sauvegarde);
    return { ...sauvegarde, seancesAnnulees };
  }

  async supprimer(id: string) {
    const e = await this.evenements.findOne({ where: { id } });
    if (!e) throw new IntrouvableException("Événement académique introuvable.");
    await this.evenements.delete({ id });
    // Volontairement asymétrique : supprimer/raccourcir un événement ne « réanime » jamais une séance déjà
    // annulée par lui — resurgir automatiquement une séance dont la fenêtre est peut-être déjà passée (ou
    // dont l'enseignant/la salle a été réaffecté depuis) serait plus risqué que de laisser la Scolarité la
    // rétablir à la main si besoin (CU12).
  }

  private verifierDates(dateDebut: string, dateFin: string): void {
    if (dateFin < dateDebut) throw new InvalideException("La date de fin ne peut pas précéder la date de début.");
  }

  /**
   * CU37 : un congé/une session d'examens/de rattrapage annule rétroactivement les séances déjà générées qui
   * tombent dans sa période et concernent sa parité de semestres (ou tout le monde, si `semestresConcernes`
   * est `null`) — seulement celles encore `prevue` (jamais une séance déjà en cours, effectuée, annulée ou
   * reportée : on ne défait jamais un fait accompli). Empêche aussi une nouvelle génération sur ces dates,
   * voir `SeancesService.publierSemestre`.
   */
  private async annulerSeancesSuspendues(evenement: EvenementAcademiqueEntity): Promise<number> {
    if (!suspendLesCours(evenement.type)) return 0;

    const candidates = await this.seances
      .createQueryBuilder("s")
      .innerJoinAndSelect("s.emploiDuTemps", "edt")
      .innerJoinAndSelect("edt.classe", "cls")
      .innerJoinAndSelect("edt.semestre", "sem")
      .where("s.statut = :statut", { statut: "prevue" })
      .andWhere("s.date >= :debut", { debut: evenement.dateDebut })
      .andWhere("s.date <= :fin", { fin: evenement.dateFin })
      .andWhere("sem.anneeId = :anneeId", { anneeId: evenement.anneeId })
      .getMany();

    const idsAAnnuler = candidates
      .filter((s) => {
        const parite = pariteSemestreLmd(s.emploiDuTemps.classe.niveau, s.emploiDuTemps.semestre.ordre);
        return evenement.semestresConcernes === null || evenement.semestresConcernes === parite;
      })
      .map((s) => s.id);

    if (idsAAnnuler.length > 0) await this.seances.update({ id: In(idsAAnnuler) }, { statut: "annulee" });
    return idsAAnnuler.length;
  }
}
