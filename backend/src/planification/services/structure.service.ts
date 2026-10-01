import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { DepartementEntity } from "../entities/departement.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { ChapitreEntity } from "../entities/chapitre.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { CreerDepartementDto, ModifierDepartementDto } from "../dto/departement.dto.js";
import type { CreerClasseDto, ModifierClasseDto } from "../dto/classe.dto.js";
import type { CreerUeDto, ModifierUeDto } from "../dto/ue.dto.js";
import type { CreerChapitreDto, ModifierChapitreDto } from "../dto/chapitre.dto.js";
import type { CreerSalleDto, ModifierSalleDto } from "../dto/salle.dto.js";
import type { CreerAnneeDto, ModifierAnneeDto, CreerSemestreDto, ModifierSemestreDto } from "../dto/annee-semestre.dto.js";

/**
 * CRUD de la structure académique (CU10) — direction uniquement (voir les guards `@Roles("direction")` sur les
 * contrôleurs). Les suppressions référentiellement bloquées (ex. département encore utilisé) remontent en 409
 * via `avecContrainteFk`, traduisant la contrainte `ON DELETE RESTRICT` posée dans les entités.
 */
@Injectable()
export class StructureService {
  constructor(
    @InjectRepository(DepartementEntity) private readonly departements: Repository<DepartementEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(ChapitreEntity) private readonly chapitres: Repository<ChapitreEntity>,
    @InjectRepository(SalleEntity) private readonly salles: Repository<SalleEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
  ) {}

  // --- Départements ---
  creerDepartement(dto: CreerDepartementDto) {
    const id = genererId("dep");
    return this.departements.save(this.departements.create({ id, nom: dto.nom, code: `DEP-${id.slice(4).toUpperCase()}` }));
  }
  async modifierDepartement(id: string, dto: ModifierDepartementDto) {
    const d = await this.trouver(this.departements, id, "Département introuvable.");
    if (dto.nom !== undefined) d.nom = dto.nom;
    return this.departements.save(d);
  }
  async supprimerDepartement(id: string) {
    await this.trouver(this.departements, id, "Département introuvable.");
    await avecContrainteFk(() => this.departements.delete({ id }), "Ce département est encore utilisé par au moins une classe ou une UE.");
  }

  // --- Classes ---
  creerClasse(dto: CreerClasseDto) {
    return this.classes.save(this.classes.create(Object.assign({ id: genererId("cls") }, dto)));
  }
  async modifierClasse(id: string, dto: ModifierClasseDto) {
    const c = await this.trouver(this.classes, id, "Classe introuvable.");
    Object.assign(c, dto);
    return this.classes.save(c);
  }
  async supprimerClasse(id: string) {
    await this.trouver(this.classes, id, "Classe introuvable.");
    await avecContrainteFk(() => this.classes.delete({ id }), "Cette classe est encore référencée (inscriptions, créneaux...).");
  }

  // --- UE ---
  creerUe(dto: CreerUeDto) {
    const id = genererId("ue");
    return this.ues.save(this.ues.create({
      id,
      nom: dto.nom,
      code: `UE-${id.slice(3).toUpperCase()}`,
      volumeHoraire: dto.volumeHoraire,
      departementId: dto.departementId,
      titulaireId: dto.titulaireId ?? null,
    }));
  }
  async modifierUe(id: string, dto: ModifierUeDto) {
    const u = await this.trouver(this.ues, id, "UE introuvable.");
    if (dto.nom !== undefined) u.nom = dto.nom;
    if (dto.volumeHoraire !== undefined) u.volumeHoraire = dto.volumeHoraire;
    if (dto.departementId !== undefined) u.departementId = dto.departementId;
    if (dto.titulaireId !== undefined) u.titulaireId = dto.titulaireId;
    return this.ues.save(u);
  }
  async supprimerUe(id: string) {
    await this.trouver(this.ues, id, "UE introuvable.");
    await avecContrainteFk(() => this.ues.delete({ id }), "Cette UE est encore référencée (chapitres, créneaux...).");
  }

  // --- Chapitres ---
  /** CU10/CU33 : dès qu'au moins une séance de l'UE a eu lieu (ou est en cours), son programme est figé —
   * le modifier après coup fausserait rétroactivement le calcul de progression/retard (`calculerProgression`),
   * qui suppose un découpage en chapitres stable sur toute la période mesurée. */
  private async programmeVerrouille(ueId: string): Promise<boolean> {
    const count = await this.seances
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("edt.ueId = :ueId", { ueId })
      .andWhere("s.statut IN (:...statuts)", { statuts: ["effectuee", "en_cours"] })
      .getCount();
    return count > 0;
  }
  private async exigerProgrammeOuvert(ueId: string): Promise<void> {
    if (await this.programmeVerrouille(ueId)) {
      throw new InvalideException("Le programme de cette UE est figé : au moins une séance a déjà eu lieu.");
    }
  }

  async creerChapitre(dto: CreerChapitreDto) {
    await this.exigerProgrammeOuvert(dto.ueId);
    return this.chapitres.save(this.chapitres.create(Object.assign({ id: genererId("chp") }, dto, { parentId: dto.parentId ?? null })));
  }
  async modifierChapitre(id: string, dto: ModifierChapitreDto) {
    const c = await this.trouver(this.chapitres, id, "Chapitre introuvable.");
    await this.exigerProgrammeOuvert(c.ueId);
    Object.assign(c, dto);
    return this.chapitres.save(c);
  }
  async supprimerChapitre(id: string) {
    const c = await this.trouver(this.chapitres, id, "Chapitre introuvable.");
    await this.exigerProgrammeOuvert(c.ueId);
    await avecContrainteFk(() => this.chapitres.delete({ id }), "Ce chapitre est encore référencé par une fiche de cours.");
  }
  /** CU8/CU33 : réordonner un chapitre parmi ses frères (même `ueId`/`parentId`). */
  async deplacerChapitre(id: string, ordre: number) {
    const c = await this.trouver(this.chapitres, id, "Chapitre introuvable.");
    await this.exigerProgrammeOuvert(c.ueId);
    c.ordre = ordre;
    return this.chapitres.save(c);
  }

  // --- Salles ---
  creerSalle(dto: CreerSalleDto) {
    return this.salles.save(this.salles.create(Object.assign({ id: genererId("sal") }, dto)));
  }
  async modifierSalle(id: string, dto: ModifierSalleDto) {
    const s = await this.trouver(this.salles, id, "Salle introuvable.");
    Object.assign(s, dto);
    return this.salles.save(s);
  }
  async supprimerSalle(id: string) {
    await this.trouver(this.salles, id, "Salle introuvable.");
    await avecContrainteFk(() => this.salles.delete({ id }), "Cette salle est encore utilisée par un créneau.");
  }

  // --- Années académiques / semestres (plomberie nécessaire à CU10/CU11, non détaillée route par route dans
  // le relevé d'exploration mais indispensable : rien d'autre ne crée ces lignes). ---
  creerAnnee(dto: CreerAnneeDto) {
    return this.annees.save(this.annees.create(Object.assign({ id: genererId("ann") }, dto)));
  }
  async modifierAnnee(id: string, dto: ModifierAnneeDto) {
    const a = await this.trouver(this.annees, id, "Année académique introuvable.");
    Object.assign(a, dto);
    return this.annees.save(a);
  }
  async supprimerAnnee(id: string) {
    await this.trouver(this.annees, id, "Année académique introuvable.");
    await avecContrainteFk(() => this.annees.delete({ id }), "Cette année académique est encore référencée par un semestre.");
  }

  /** Une année a toujours exactement un semestre d'`ordre` 1 et un d'`ordre` 2 — c'est cet `ordre` (pas le
   * `libelle`, saisi librement) qui sert à dériver le numéro LMD par niveau côté web (`numeroSemestreLmd`). */
  async creerSemestre(dto: CreerSemestreDto) {
    await this.verifierOrdreLibre(dto.anneeId, dto.cycle, dto.ordre);
    return this.semestres.save(this.semestres.create(Object.assign({ id: genererId("sem") }, dto)));
  }
  async modifierSemestre(id: string, dto: ModifierSemestreDto) {
    const s = await this.trouver(this.semestres, id, "Semestre introuvable.");
    if ((dto.ordre !== undefined && dto.ordre !== s.ordre) || (dto.cycle !== undefined && dto.cycle !== s.cycle)) {
      await this.verifierOrdreLibre(dto.anneeId ?? s.anneeId, dto.cycle ?? s.cycle, dto.ordre ?? s.ordre, id);
    }
    Object.assign(s, dto);
    return this.semestres.save(s);
  }
  /** Un (année, cycle) a toujours au plus un semestre d'`ordre` donné — licences et masters ont chacun leur
   * propre couple 1/2, voir `SemestreEntity`. */
  private async verifierOrdreLibre(anneeId: string, cycle: SemestreEntity["cycle"], ordre: 1 | 2, saufId?: string): Promise<void> {
    const conflit = await this.semestres.findOne({ where: { anneeId, cycle, ordre } });
    if (conflit && conflit.id !== saufId) throw new ConflitException(`Cette année a déjà un semestre ${cycle} d'ordre ${ordre} (${conflit.libelle}).`);
  }
  async supprimerSemestre(id: string) {
    await this.trouver(this.semestres, id, "Semestre introuvable.");
    await avecContrainteFk(() => this.semestres.delete({ id }), "Ce semestre est encore référencé par un créneau.");
  }

  private async trouver<T extends { id: string }>(repo: Repository<T>, id: string, message: string): Promise<T> {
    const ligne = await repo.findOne({ where: { id } as never });
    if (!ligne) throw new IntrouvableException(message);
    return ligne;
  }
}
