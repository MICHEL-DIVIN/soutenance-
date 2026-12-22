import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, Not, Repository, type FindOptionsWhere, type ObjectLiteral } from "typeorm";
import { DepartementEntity } from "../entities/departement.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { UniteEnseignementEntity } from "../entities/unite-enseignement.entity.js";
import { ChapitreEntity } from "../entities/chapitre.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { normaliserLibelle } from "../../common/util/texte.js";
import { numeroSemestreLmd, ueCompatibleAvecClasse } from "../regles.js";
import type { Niveau } from "../entities/enums.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { CreerDepartementDto, ModifierDepartementDto } from "../dto/departement.dto.js";
import type { CreerClasseDto, ModifierClasseDto } from "../dto/classe.dto.js";
import type { CreerUeDto, ModifierUeDto } from "../dto/ue.dto.js";
import type { CreerUniteDto, ModifierUniteDto } from "../dto/unite.dto.js";
import type { CreerChapitreDto, ModifierChapitreDto } from "../dto/chapitre.dto.js";
import type { CreerSalleDto, ModifierSalleDto } from "../dto/salle.dto.js";
import type { CreerAnneeDto, ModifierAnneeDto, CreerSemestreDto, ModifierSemestreDto } from "../dto/annee-semestre.dto.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";

type Periode = { id: string; libelle: string; dateDebut: string; dateFin: string };
const seChevauchent = (a: { dateDebut: string; dateFin: string }, b: { dateDebut: string; dateFin: string }) => a.dateDebut <= b.dateFin && b.dateDebut <= a.dateFin;

/**
 * CRUD de la structure académique - direction uniquement (voir les guards `@Roles("direction")` sur les
 * contrôleurs).
 *
 * Aucun doublon ne passe : deux libellés sont « le même » s'ils ne diffèrent que par la casse, les accents, les
 * espaces ou la ponctuation (`normaliserLibelle`) - « Génie Logiciel » et « genie-logiciel » sont refusés
 * ensemble. Les index uniques de la base (migration IntegriteDonnees) restent le dernier mot entre deux
 * requêtes simultanées. Toute référence (département, UE, parent, année, titulaire) est vérifiée avant
 * l'écriture : une référence inconnue est un 404, jamais une erreur SQL.
 */
@Injectable()
export class StructureService {
  constructor(
    @InjectRepository(DepartementEntity) private readonly departements: Repository<DepartementEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(UniteEnseignementEntity) private readonly unites: Repository<UniteEnseignementEntity>,
    @InjectRepository(ChapitreEntity) private readonly chapitres: Repository<ChapitreEntity>,
    @InjectRepository(SalleEntity) private readonly salles: Repository<SalleEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    private readonly dataSource: DataSource,
  ) {}

  // --- Départements ---
  async creerDepartement(dto: CreerDepartementDto) {
    await this.exigerLibelleLibre(this.departements, "nom", dto.nom, {}, null, (n) => `Un département « ${n} » existe déjà.`);
    const id = genererId("dep");
    return this.enregistrer(() => this.departements.save(this.departements.create({ id, nom: dto.nom, code: `DEP-${id.slice(4).toUpperCase()}` })), "Ce département existe déjà.");
  }
  async modifierDepartement(id: string, dto: ModifierDepartementDto) {
    const d = await this.trouver(this.departements, id, "Département introuvable.");
    if (dto.nom !== undefined) {
      await this.exigerLibelleLibre(this.departements, "nom", dto.nom, {}, id, (n) => `Un département « ${n} » existe déjà.`);
      d.nom = dto.nom;
    }
    if (dto.chefId !== undefined) {
      if (dto.chefId) {
        const chef = await this.enseignants.findOne({ where: { id: dto.chefId } });
        if (!chef) throw new InvalideException("Le chef de département doit être un enseignant de l'établissement.");
        if (chef.departementId !== id) throw new InvalideException(`${chef.prenom} ${chef.nom} n'est pas rattaché à ce département : rattachez-le d'abord depuis sa fiche enseignant.`);
      }
      d.chefId = dto.chefId || null;
    }
    return this.enregistrer(() => this.departements.save(d), "Ce département existe déjà.");
  }
  async supprimerDepartement(id: string) {
    await this.trouver(this.departements, id, "Département introuvable.");
    await avecContrainteFk(() => this.departements.delete({ id }), "Ce département est encore utilisé par au moins une classe ou une UE.");
  }

  // --- Classes ---
  /** Nom unique dans TOUT l'établissement, et pas seulement dans son département : l'import de la liste des
   * inscriptions retrouve une classe par son seul nom, qui doit donc la désigner sans ambiguïté. */
  async creerClasse(dto: CreerClasseDto) {
    await this.trouver(this.departements, dto.departementId, "Département introuvable.");
    await this.exigerLibelleLibre(this.classes, "nom", dto.nom, {}, null, (n) => `Une classe « ${n} » existe déjà.`);
    return this.enregistrer(() => this.classes.save(this.classes.create(Object.assign({ id: genererId("cls") }, dto))), "Cette classe existe déjà.");
  }
  async modifierClasse(id: string, dto: ModifierClasseDto) {
    const c = await this.trouver(this.classes, id, "Classe introuvable.");
    if (dto.departementId !== undefined) await this.trouver(this.departements, dto.departementId, "Département introuvable.");
    if (dto.nom !== undefined) await this.exigerLibelleLibre(this.classes, "nom", dto.nom, {}, id, (n) => `Une classe « ${n} » existe déjà.`);
    if (dto.niveau !== undefined && dto.niveau !== c.niveau) await this.exigerCreneauxCompatibles({ classeId: id }, { niveau: dto.niveau });
    Object.assign(c, dto);
    return this.enregistrer(() => this.classes.save(c), "Cette classe existe déjà.");
  }
  async supprimerClasse(id: string) {
    await this.trouver(this.classes, id, "Classe introuvable.");
    await avecContrainteFk(() => this.classes.delete({ id }), "Cette classe est encore référencée (inscriptions, créneaux...).");
  }

  /**
   * Refuse de changer le semestre d'une UE, ou le niveau d'une classe, quand l'emploi du temps déjà saisi
   * deviendrait faux : une UE de S5 ne peut pas rester programmée pour une classe de L1.
   */
  private async exigerCreneauxCompatibles(filtre: { ueId?: string; classeId?: string }, nouveau: { semestreLmd?: number; niveau?: Niveau }) {
    const creneaux = await this.creneaux.find({ where: filtre, relations: { ue: true, classe: true, semestre: true } });
    const fautif = creneaux.find((c) =>
      !ueCompatibleAvecClasse(nouveau.semestreLmd ?? c.ue.semestreLmd, nouveau.niveau ?? c.classe.niveau, c.semestre.ordre));
    if (!fautif) return;
    const s = numeroSemestreLmd(nouveau.niveau ?? fautif.classe.niveau, fautif.semestre.ordre);
    throw new ConflitException(
      `L'emploi du temps place « ${fautif.ue.nom} » en ${fautif.classe.nom}${s ? ` (S${s})` : ""} : retirez d'abord ce créneau ou gardez le même semestre.`,
    );
  }

  // --- UE ---
  async creerUe(dto: CreerUeDto) {
    await this.trouver(this.departements, dto.departementId, "Département introuvable.");
    if (dto.titulaireId) await this.exigerEnseignant(dto.titulaireId);
    if (dto.uniteId) await this.trouver(this.unites, dto.uniteId, "UE introuvable.");
    await this.exigerLibelleLibre(this.ues, "nom", dto.nom, {}, null, (n) => `Un ECUE « ${n} » existe déjà.`);
    const id = genererId("ue");
    return this.enregistrer(
      () =>
        this.ues.save(
          this.ues.create({
            id,
            nom: dto.nom,
            code: `UE-${id.slice(3).toUpperCase()}`,
            volumeHoraire: dto.volumeHoraire,
            semestreLmd: dto.semestreLmd,
            departementId: dto.departementId,
            titulaireId: dto.titulaireId ?? null,
            uniteId: dto.uniteId ?? null,
          }),
        ),
      "Cet ECUE existe déjà.",
    );
  }
  async modifierUe(id: string, dto: ModifierUeDto) {
    const u = await this.trouver(this.ues, id, "ECUE introuvable.");
    if (dto.departementId !== undefined) await this.trouver(this.departements, dto.departementId, "Département introuvable.");
    if (dto.titulaireId) await this.exigerEnseignant(dto.titulaireId);
    if (dto.uniteId) await this.trouver(this.unites, dto.uniteId, "UE introuvable.");
    if (dto.uniteId !== undefined) u.uniteId = dto.uniteId || null;
    if (dto.nom !== undefined) {
      await this.exigerLibelleLibre(this.ues, "nom", dto.nom, {}, id, (n) => `Un ECUE « ${n} » existe déjà.`);
      u.nom = dto.nom;
    }
    if (dto.volumeHoraire !== undefined) u.volumeHoraire = dto.volumeHoraire;
    if (dto.semestreLmd === null) throw new InvalideException("Un ECUE garde toujours un semestre (S1 à S10).");
    if (dto.semestreLmd !== undefined && dto.semestreLmd !== u.semestreLmd) {
      await this.exigerCreneauxCompatibles({ ueId: id }, { semestreLmd: dto.semestreLmd });
      u.semestreLmd = dto.semestreLmd;
    }
    if (dto.departementId !== undefined) u.departementId = dto.departementId;
    if (dto.titulaireId !== undefined) u.titulaireId = dto.titulaireId || null;
    return this.enregistrer(() => this.ues.save(u), "Cet ECUE existe déjà.");
  }
  async supprimerUe(id: string) {
    await this.trouver(this.ues, id, "ECUE introuvable.");
    await avecContrainteFk(() => this.ues.delete({ id }), "Cet ECUE est encore référencé (chapitres, créneaux...).");
  }

  // --- UE (unités d'enseignement, RG3) : elles regroupent les ECUE ---
  async creerUnite(dto: CreerUniteDto) {
    await this.trouver(this.departements, dto.departementId, "Département introuvable.");
    await this.exigerLibelleLibre(this.unites, "nom", dto.nom, {}, null, (n) => `Une UE « ${n} » existe déjà.`);
    const id = genererId("uni");
    return this.enregistrer(
      () => this.unites.save(this.unites.create({ id, nom: dto.nom, code: `UE-${id.slice(4).toUpperCase()}`, departementId: dto.departementId })),
      "Cette UE existe déjà.",
    );
  }
  async modifierUnite(id: string, dto: ModifierUniteDto) {
    const u = await this.trouver(this.unites, id, "UE introuvable.");
    if (dto.departementId !== undefined) {
      await this.trouver(this.departements, dto.departementId, "Département introuvable.");
      u.departementId = dto.departementId;
    }
    if (dto.nom !== undefined) {
      await this.exigerLibelleLibre(this.unites, "nom", dto.nom, {}, id, (n) => `Une UE « ${n} » existe déjà.`);
      u.nom = dto.nom;
    }
    return this.enregistrer(() => this.unites.save(u), "Cette UE existe déjà.");
  }
  async supprimerUnite(id: string) {
    await this.trouver(this.unites, id, "UE introuvable.");
    await avecContrainteFk(() => this.unites.delete({ id }), "Cette UE regroupe encore des ECUE : rangez-les d'abord dans une autre UE.");
  }

  /** Le titulaire d'une UE est forcément un compte enseignant - jamais un étudiant ni un administratif. */
  private async exigerEnseignant(id: string): Promise<void> {
    if (!(await this.enseignants.exists({ where: { id } }))) throw new InvalideException("Le titulaire choisi n'est pas un enseignant de l'établissement.");
  }

  // --- Chapitres ---
  /** CU23 : dès qu'au moins une séance de l'UE a eu lieu (ou est en cours), son programme est figé -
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

  /** Un sous-chapitre appartient à la même UE que son parent, et un chapitre ne devient jamais son propre
   * ancêtre (un cycle ferait disparaître toute la branche du programme et de son avancement). */
  private async exigerParentValide(ueId: string, parentId: string, chapitreId: string | null): Promise<void> {
    const tous = await this.chapitres.find({ where: { ueId }, select: { id: true, parentId: true } });
    const parParId = new Map(tous.map((c) => [c.id, c]));
    const parent = parParId.get(parentId);
    if (!parent) {
      if (await this.chapitres.exists({ where: { id: parentId } })) throw new InvalideException("Le chapitre parent appartient à une autre UE.");
      throw new IntrouvableException("Chapitre parent introuvable.");
    }
    if (chapitreId === null) return;
    for (let courant: { id: string; parentId: string | null } | undefined = parent; courant; courant = courant.parentId ? parParId.get(courant.parentId) : undefined) {
      if (courant.id === chapitreId) throw new InvalideException("Un chapitre ne peut pas être rangé sous lui-même ni sous l'un de ses sous-chapitres.");
    }
  }

  async creerChapitre(dto: CreerChapitreDto) {
    await this.trouver(this.ues, dto.ueId, "UE introuvable.");
    await this.exigerProgrammeOuvert(dto.ueId);
    const parentId = dto.parentId || null;
    if (parentId) await this.exigerParentValide(dto.ueId, parentId, null);
    await this.exigerTitreLibre(dto.ueId, parentId, dto.titre, null);
    return this.enregistrer(
      () => this.chapitres.save(this.chapitres.create(Object.assign({ id: genererId("chp") }, dto, { parentId }))),
      "Un chapitre de même titre existe déjà à cet endroit du programme.",
    );
  }
  async modifierChapitre(id: string, dto: ModifierChapitreDto) {
    const c = await this.trouver(this.chapitres, id, "Chapitre introuvable.");
    // Changer d'UE contournerait le gel du programme de l'UE d'arrivée et viderait l'historique des fiches.
    if (dto.ueId !== undefined && dto.ueId !== c.ueId) throw new InvalideException("Un chapitre ne change pas d'UE : créez-le dans l'autre UE.");
    await this.exigerProgrammeOuvert(c.ueId);
    const parentId = dto.parentId === undefined ? c.parentId : dto.parentId || null;
    if (parentId && parentId !== c.parentId) await this.exigerParentValide(c.ueId, parentId, id);
    if (dto.titre !== undefined || parentId !== c.parentId) await this.exigerTitreLibre(c.ueId, parentId, dto.titre ?? c.titre, id);
    Object.assign(c, dto, { ueId: c.ueId, parentId });
    return this.enregistrer(() => this.chapitres.save(c), "Un chapitre de même titre existe déjà à cet endroit du programme.");
  }
  async supprimerChapitre(id: string) {
    const c = await this.trouver(this.chapitres, id, "Chapitre introuvable.");
    await this.exigerProgrammeOuvert(c.ueId);
    await avecContrainteFk(() => this.chapitres.delete({ id }), "Ce chapitre est encore référencé par une fiche de cours.");
  }
  /** CU21, CU23 : réordonner un chapitre parmi ses frères (même `ueId`/`parentId`). */
  async deplacerChapitre(id: string, ordre: number) {
    const c = await this.trouver(this.chapitres, id, "Chapitre introuvable.");
    await this.exigerProgrammeOuvert(c.ueId);
    c.ordre = ordre;
    return this.chapitres.save(c);
  }

  private async exigerTitreLibre(ueId: string, parentId: string | null, titre: string, idExclu: string | null): Promise<void> {
    const freres = await this.chapitres.find({ where: { ueId }, select: { id: true, parentId: true, titre: true } });
    const cle = this.cleObligatoire(titre);
    if (freres.some((f) => f.id !== idExclu && f.parentId === parentId && normaliserLibelle(f.titre) === cle)) {
      throw new ConflitException(`Un chapitre « ${titre} » existe déjà à cet endroit du programme.`);
    }
  }

  // --- Salles ---
  async creerSalle(dto: CreerSalleDto) {
    await this.exigerLibelleLibre(this.salles, "nom", dto.nom, {}, null, (n) => `Une salle « ${n} » existe déjà.`);
    return this.enregistrer(() => this.salles.save(this.salles.create(Object.assign({ id: genererId("sal") }, dto))), "Cette salle existe déjà.");
  }
  async modifierSalle(id: string, dto: ModifierSalleDto) {
    const s = await this.trouver(this.salles, id, "Salle introuvable.");
    if (dto.nom !== undefined) await this.exigerLibelleLibre(this.salles, "nom", dto.nom, {}, id, (n) => `Une salle « ${n} » existe déjà.`);
    Object.assign(s, dto);
    return this.enregistrer(() => this.salles.save(s), "Cette salle existe déjà.");
  }
  async supprimerSalle(id: string) {
    await this.trouver(this.salles, id, "Salle introuvable.");
    await avecContrainteFk(() => this.salles.delete({ id }), "Cette salle est encore utilisée par un créneau.");
  }

  // --- Années académiques / semestres ---
  // Libellé unique, fin après le début, jamais deux années qui se chevauchent (sinon « l'année courante » ne
  // désignerait plus une seule année) ; un semestre tient dans son année et ne chevauche pas un autre semestre
  // de la même année. Contrôles faits sous verrou : deux créations simultanées ne peuvent pas passer ensemble.

  async creerAnnee(dto: CreerAnneeDto) {
    this.exigerOrdreDates(dto.dateDebut, dto.dateFin);
    return this.sousVerrou("annees", async (m) => {
      await this.exigerAnneeCompatible(m, { id: null, libelle: dto.libelle, dateDebut: dto.dateDebut, dateFin: dto.dateFin });
      const repo = m.getRepository(AnneeAcademiqueEntity);
      return repo.save(repo.create(Object.assign({ id: genererId("ann") }, dto)));
    });
  }
  async modifierAnnee(id: string, dto: ModifierAnneeDto) {
    return this.sousVerrou("annees", async (m) => {
      const repo = m.getRepository(AnneeAcademiqueEntity);
      const a = await repo.findOne({ where: { id } });
      if (!a) throw new IntrouvableException("Année académique introuvable.");
      await exigerAnneeOuverte(m, id);
      const futur = Object.assign({}, a, dto);
      this.exigerOrdreDates(futur.dateDebut, futur.dateFin);
      await this.exigerAnneeCompatible(m, futur);
      const horsBornes = (await m.getRepository(SemestreEntity).find({ where: { anneeId: id } })).find((s) => s.dateDebut < futur.dateDebut || s.dateFin > futur.dateFin);
      if (horsBornes) throw new InvalideException(`Le semestre « ${horsBornes.libelle} » (${horsBornes.dateDebut} → ${horsBornes.dateFin}) sortirait de l'année.`);
      Object.assign(a, dto);
      return repo.save(a);
    });
  }
  async supprimerAnnee(id: string) {
    await this.trouver(this.annees, id, "Année académique introuvable.");
    await exigerAnneeOuverte(this.annees.manager, id);
    // Les semestres seraient supprimés en cascade (avec leurs créneaux au brouillon) : on refuse explicitement.
    if (await this.semestres.exists({ where: { anneeId: id } })) throw new ConflitException("Cette année académique est encore référencée par un semestre.");
    await avecContrainteFk(() => this.annees.delete({ id }), "Cette année académique est encore référencée (inscriptions, bureaux de classe).");
  }

  async creerSemestre(dto: CreerSemestreDto) {
    this.exigerOrdreDates(dto.dateDebut, dto.dateFin);
    return this.sousVerrou("semestres", async (m) => {
      await exigerAnneeOuverte(m, dto.anneeId);
      await this.exigerSemestreCompatible(m, Object.assign({ id: null }, dto));
      const repo = m.getRepository(SemestreEntity);
      return repo.save(repo.create(Object.assign({ id: genererId("sem") }, dto)));
    });
  }
  async modifierSemestre(id: string, dto: ModifierSemestreDto) {
    return this.sousVerrou("semestres", async (m) => {
      const repo = m.getRepository(SemestreEntity);
      const s = await repo.findOne({ where: { id } });
      if (!s) throw new IntrouvableException("Semestre introuvable.");
      await exigerAnneeOuverte(m, s.anneeId);
      if (dto.anneeId) await exigerAnneeOuverte(m, dto.anneeId);
      const futur = Object.assign({}, s, dto);
      const periodeChange = futur.anneeId !== s.anneeId || futur.cycle !== s.cycle || futur.ordre !== s.ordre || futur.dateDebut !== s.dateDebut || futur.dateFin !== s.dateFin;
      // Les séances d'un semestre sont générées d'après ses dates : les déplacer laisserait des séances hors période.
      if (periodeChange && (await m.getRepository(EmploiDuTempsEntity).exists({ where: { semestreId: id } }))) {
        throw new ConflitException("Ce semestre a déjà des créneaux : seul son libellé peut encore changer (ni dates, ni cycle, ni ordre).");
      }
      this.exigerOrdreDates(futur.dateDebut, futur.dateFin);
      await this.exigerSemestreCompatible(m, futur);
      Object.assign(s, dto);
      return repo.save(s);
    });
  }
  async supprimerSemestre(id: string) {
    const semestre = await this.trouver(this.semestres, id, "Semestre introuvable.");
    await exigerAnneeOuverte(this.semestres.manager, semestre.anneeId);
    // Les créneaux seraient supprimés en cascade : on refuse explicitement.
    if (await this.creneaux.exists({ where: { semestreId: id } })) throw new ConflitException("Ce semestre est encore référencé par un créneau.");
    await avecContrainteFk(() => this.semestres.delete({ id }), "Ce semestre est encore référencé par un créneau.");
  }

  private exigerOrdreDates(debut: string, fin: string): void {
    if (fin < debut) throw new InvalideException("La date de fin ne peut pas précéder la date de début.");
  }

  private async exigerAnneeCompatible(m: EntityManager, a: { id: string | null } & Omit<Periode, "id">): Promise<void> {
    const autres = (await m.getRepository(AnneeAcademiqueEntity).find()).filter((x) => x.id !== a.id);
    const cle = this.cleObligatoire(a.libelle);
    const homonyme = autres.find((x) => normaliserLibelle(x.libelle) === cle);
    if (homonyme) throw new ConflitException(`Une année académique « ${homonyme.libelle} » existe déjà.`);
    const chevauchee = autres.find((x) => seChevauchent(x, a));
    if (chevauchee) throw new ConflitException(`Ces dates chevauchent l'année « ${chevauchee.libelle} » (${chevauchee.dateDebut} → ${chevauchee.dateFin}).`);
  }

  /** Dans son année ET dans son cycle (licence ou master, deux calendriers qui se chevauchent légitimement) :
   * libellé unique, pas de chevauchement, un seul semestre d'ordre 1 et un d'ordre 2, le 1er avant le 2e. */
  private async exigerSemestreCompatible(
    m: EntityManager,
    s: { id: string | null; anneeId: string; cycle: SemestreEntity["cycle"]; ordre: 1 | 2; libelle: string; dateDebut: string; dateFin: string },
  ): Promise<void> {
    const annee = await m.getRepository(AnneeAcademiqueEntity).findOne({ where: { id: s.anneeId } });
    if (!annee) throw new IntrouvableException("Année académique introuvable.");
    if (s.dateDebut < annee.dateDebut || s.dateFin > annee.dateFin) {
      throw new InvalideException(`Le semestre doit tenir dans l'année « ${annee.libelle} » (${annee.dateDebut} → ${annee.dateFin}).`);
    }
    const freres = (await m.getRepository(SemestreEntity).find({ where: { anneeId: s.anneeId, cycle: s.cycle } })).filter((x) => x.id !== s.id);
    const cle = this.cleObligatoire(s.libelle);
    const homonyme = freres.find((x) => normaliserLibelle(x.libelle) === cle);
    if (homonyme) throw new ConflitException(`Un semestre « ${homonyme.libelle} » existe déjà dans le cycle ${s.cycle} de cette année.`);
    const memeOrdre = freres.find((x) => x.ordre === s.ordre);
    if (memeOrdre) throw new ConflitException(`Cette année a déjà un semestre ${s.cycle} d'ordre ${s.ordre} (${memeOrdre.libelle}).`);
    const chevauche = freres.find((x) => seChevauchent(x, s));
    if (chevauche) throw new ConflitException(`Ces dates chevauchent le semestre « ${chevauche.libelle} » (${chevauche.dateDebut} → ${chevauche.dateFin}).`);
    const autre = freres.find((x) => x.ordre !== s.ordre);
    if (autre && (s.ordre === 1 ? s.dateFin >= autre.dateDebut : s.dateDebut <= autre.dateFin)) {
      throw new InvalideException(`Le 1er semestre ${s.cycle} doit se terminer avant le début du 2e (« ${autre.libelle} » : ${autre.dateDebut} → ${autre.dateFin}).`);
    }
  }

  /** Transaction sérialisée par un verrou consultatif : lecture des existants et écriture forment un tout. */
  private sousVerrou<T>(cle: string, action: (manager: EntityManager) => Promise<T>): Promise<T> {
    return avecContrainteFk(
      () =>
        this.dataSource.transaction(async (manager) => {
          await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`structure|${cle}`]);
          return action(manager);
        }),
      "Cet enregistrement existe déjà ou chevauche une période existante.",
    );
  }

  // --- Outils ---
  /** Refuse un libellé déjà porté (à la casse, aux accents, aux espaces et à la ponctuation près). */
  private async exigerLibelleLibre<T extends ObjectLiteral & { id: string }>(
    repo: Repository<T>,
    champ: keyof T & string,
    valeur: string,
    perimetre: FindOptionsWhere<T>,
    idExclu: string | null,
    message: (existant: string) => string,
  ): Promise<void> {
    const cle = this.cleObligatoire(valeur);
    const where = (idExclu ? { ...perimetre, id: Not(idExclu) } : perimetre) as FindOptionsWhere<T>;
    const lignes = await repo.find({ where, select: { id: true, [champ]: true } as never });
    const existant = lignes.find((l) => normaliserLibelle(String(l[champ])) === cle);
    if (existant) throw new ConflitException(message(String(existant[champ])));
  }

  /** Un libellé sans aucune lettre ni chiffre (« --- », « ... ») n'en est pas un. */
  private cleObligatoire(valeur: string): string {
    const cle = normaliserLibelle(valeur);
    if (!cle) throw new InvalideException("Le libellé doit contenir au moins une lettre ou un chiffre.");
    return cle;
  }

  /** Écriture protégée : un doublon arrivé entre le contrôle et l'écriture (requête simultanée) reste un 409. */
  private enregistrer<T>(action: () => Promise<T>, messageDoublon: string): Promise<T> {
    return avecContrainteFk(action, messageDoublon);
  }

  private async trouver<T extends { id: string }>(repo: Repository<T>, id: string, message: string): Promise<T> {
    const ligne = await repo.findOne({ where: { id } as never });
    if (!ligne) throw new IntrouvableException(message);
    return ligne;
  }
}
