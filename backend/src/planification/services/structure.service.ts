import { Injectable } from "@nestjs/common";
import { sansIndefinis } from "../../common/util/sans-indefinis.js";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Not, Repository, type FindOptionsWhere, type ObjectLiteral } from "typeorm";
import { CycleEntity } from "../entities/cycle.entity.js";
import { FiliereEntity } from "../entities/filiere.entity.js";
import { ParcoursEntity } from "../entities/parcours.entity.js";
import { ParcoursNiveauEntity } from "../entities/parcours-niveau.entity.js";
import { NiveauEntity } from "../entities/niveau.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { UniteEnseignementEntity } from "../entities/unite-enseignement.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { normaliserLibelle } from "../../common/util/texte.js";
import { incoherenceClasseUe, incoherenceSemestresAnnee } from "../regles.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { CreerCycleDto, CreerFiliereDto, CreerParcoursDto, ModifierCycleDto, ModifierFiliereDto, ModifierParcoursDto } from "../dto/structure-lmd.dto.js";
import type { CreerClasseDto, ModifierClasseDto } from "../dto/classe.dto.js";
import type { CreerUeDto, ModifierUeDto } from "../dto/ue.dto.js";
import type { CreerUniteDto, ModifierUniteDto } from "../dto/unite.dto.js";
import type { CreerSalleDto, ModifierSalleDto } from "../dto/salle.dto.js";
import type { CreerAnneeDto, ModifierAnneeDto, ModifierSemestreAnneeDto, SemestreAnneeDto } from "../dto/annee-semestre.dto.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";
import { catalogueSemestres, creneauxDuSemestreAnnee, semestreAnneeVue } from "./semestres-annee.js";

type Periode = { id: string; libelle: string; dateDebut: string; dateFin: string };
const seChevauchent = (a: { dateDebut: string; dateFin: string }, b: { dateDebut: string; dateFin: string }) => a.dateDebut <= b.dateFin && b.dateDebut <= a.dateFin;

/**
 * CRUD de la structure académique LMD. Cycles, filières, parcours, UE, ECUE, années et semestres d'année : division
 * des affaires pédagogiques (`@Roles("direction")`) ; classes et salles : division de la scolarité (`@Roles("scolarite")`).
 * Les niveaux (Licence 1 à Master 2) et les semestres (S1 à S10) forment un catalogue fixe, en lecture seule.
 *
 * Aucun doublon ne passe : deux libellés sont « le même » s'ils ne diffèrent que par la casse, les accents, les
 * espaces ou la ponctuation (`normaliserLibelle`). Les index uniques de la base restent le dernier mot entre deux
 * requêtes simultanées. Toute référence est vérifiée avant l'écriture : une référence inconnue est un 404, jamais une
 * erreur SQL. Cohérence LMD : une classe et une UE ne se rattachent à un parcours que sur un niveau qu'il couvre ; une
 * UE est rattachée à un seul semestre, et un ECUE se déroule dans le semestre de son UE (RG3).
 */
@Injectable()
export class StructureService {
  constructor(
    @InjectRepository(CycleEntity) private readonly cycles: Repository<CycleEntity>,
    @InjectRepository(FiliereEntity) private readonly filieres: Repository<FiliereEntity>,
    @InjectRepository(ParcoursEntity) private readonly parcours: Repository<ParcoursEntity>,
    @InjectRepository(ParcoursNiveauEntity) private readonly parcoursNiveaux: Repository<ParcoursNiveauEntity>,
    @InjectRepository(NiveauEntity) private readonly niveaux: Repository<NiveauEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
    @InjectRepository(SemestreAnneeEntity) private readonly semestresAnnees: Repository<SemestreAnneeEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(UniteEnseignementEntity) private readonly unites: Repository<UniteEnseignementEntity>,
    @InjectRepository(SalleEntity) private readonly salles: Repository<SalleEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    private readonly dataSource: DataSource,
  ) {}

  // --- Cycles ---
  async creerCycle(dto: CreerCycleDto) {
    await this.exigerLibelleLibre(this.cycles, "nom", dto.nom, {}, null, (n) => `Un cycle « ${n} » existe déjà.`);
    return this.enregistrer(() => this.cycles.save(this.cycles.create({ id: genererId("cyc"), nom: dto.nom })), "Ce cycle existe déjà.");
  }
  async modifierCycle(id: string, dto: ModifierCycleDto) {
    const c = await this.trouver(this.cycles, id, "Cycle introuvable.");
    if (dto.nom !== undefined) {
      await this.exigerLibelleLibre(this.cycles, "nom", dto.nom, {}, id, (n) => `Un cycle « ${n} » existe déjà.`);
      c.nom = dto.nom;
    }
    return this.enregistrer(() => this.cycles.save(c), "Ce cycle existe déjà.");
  }
  async supprimerCycle(id: string) {
    await this.trouver(this.cycles, id, "Cycle introuvable.");
    await avecContrainteFk(() => this.cycles.delete({ id }), "Ce cycle a encore des filières : supprimez-les ou rattachez-les d'abord à un autre cycle.");
  }

  // --- Filières ---
  async creerFiliere(dto: CreerFiliereDto) {
    await this.trouver(this.cycles, dto.cycleId, "Cycle introuvable.");
    await this.exigerLibelleLibre(this.filieres, "nom", dto.nom, {}, null, (n) => `Une filière « ${n} » existe déjà.`);
    await this.exigerLibelleLibre(this.filieres, "code", dto.code, {}, null, (n) => `Le code de filière « ${n} » est déjà pris.`);
    return this.enregistrer(
      () => this.filieres.save(this.filieres.create({ id: genererId("fil"), nom: dto.nom, code: dto.code, cycleId: dto.cycleId })),
      "Cette filière existe déjà (même nom ou même code).",
    );
  }
  async modifierFiliere(id: string, dto: ModifierFiliereDto) {
    const f = await this.trouver(this.filieres, id, "Filière introuvable.");
    if (dto.cycleId !== undefined) await this.trouver(this.cycles, dto.cycleId, "Cycle introuvable.");
    if (dto.nom !== undefined) await this.exigerLibelleLibre(this.filieres, "nom", dto.nom, {}, id, (n) => `Une filière « ${n} » existe déjà.`);
    if (dto.code !== undefined) await this.exigerLibelleLibre(this.filieres, "code", dto.code, {}, id, (n) => `Le code de filière « ${n} » est déjà pris.`);
    Object.assign(f, sansIndefinis(dto));
    return this.enregistrer(() => this.filieres.save(f), "Cette filière existe déjà (même nom ou même code).");
  }
  async supprimerFiliere(id: string) {
    await this.trouver(this.filieres, id, "Filière introuvable.");
    await avecContrainteFk(() => this.filieres.delete({ id }), "Cette filière a encore des parcours : supprimez-les d'abord.");
  }

  // --- Parcours (et niveaux couverts) ---
  /** Vue d'un parcours avec la liste des niveaux qu'il couvre (forme du référentiel). */
  private async parcoursVue(p: ParcoursEntity) {
    const niveauIds = (await this.parcoursNiveaux.find({ where: { parcoursId: p.id } })).map((pn) => pn.niveauId);
    return { id: p.id, nom: p.nom, troncCommun: p.troncCommun, filiereId: p.filiereId, niveauIds };
  }

  async creerParcours(dto: CreerParcoursDto) {
    await this.trouver(this.filieres, dto.filiereId, "Filière introuvable.");
    await this.exigerLibelleLibre(this.parcours, "nom", dto.nom, { filiereId: dto.filiereId }, null, (n) => `Cette filière a déjà un parcours « ${n} ».`);
    await this.exigerNiveaux(dto.niveauIds);
    const id = genererId("par");
    await this.enregistrer(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(ParcoursEntity).save(m.getRepository(ParcoursEntity).create({ id, nom: dto.nom, troncCommun: dto.troncCommun ?? false, filiereId: dto.filiereId }));
          await m.getRepository(ParcoursNiveauEntity).save(dto.niveauIds.map((niveauId) => m.getRepository(ParcoursNiveauEntity).create({ parcoursId: id, niveauId })));
        }),
      "Cette filière a déjà un parcours de ce nom.",
    );
    return this.parcoursVue(await this.trouver(this.parcours, id, "Parcours introuvable."));
  }

  async modifierParcours(id: string, dto: ModifierParcoursDto) {
    const p = await this.trouver(this.parcours, id, "Parcours introuvable.");
    const filiereId = dto.filiereId ?? p.filiereId;
    if (dto.filiereId !== undefined) await this.trouver(this.filieres, dto.filiereId, "Filière introuvable.");
    if (dto.nom !== undefined || filiereId !== p.filiereId) {
      await this.exigerLibelleLibre(this.parcours, "nom", dto.nom ?? p.nom, { filiereId }, id, (n) => `Cette filière a déjà un parcours « ${n} ».`);
    }
    let niveauxRetires: string[] = [];
    if (dto.niveauIds !== undefined) {
      await this.exigerNiveaux(dto.niveauIds);
      const actuels = (await this.parcoursNiveaux.find({ where: { parcoursId: id } })).map((pn) => pn.niveauId);
      niveauxRetires = actuels.filter((n) => !dto.niveauIds!.includes(n));
      await this.exigerNiveauxLibres(p, niveauxRetires);
    }
    if (dto.nom !== undefined) p.nom = dto.nom;
    if (dto.troncCommun !== undefined) p.troncCommun = dto.troncCommun;
    p.filiereId = filiereId;
    await this.enregistrer(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(ParcoursEntity).save(p);
          if (dto.niveauIds !== undefined) {
            const repo = m.getRepository(ParcoursNiveauEntity);
            await repo.delete({ parcoursId: id });
            await repo.save(dto.niveauIds.map((niveauId) => repo.create({ parcoursId: id, niveauId })));
          }
        }),
      "Cette filière a déjà un parcours de ce nom.",
    );
    return this.parcoursVue(p);
  }

  async supprimerParcours(id: string) {
    await this.trouver(this.parcours, id, "Parcours introuvable.");
    await avecContrainteFk(() => this.parcours.delete({ id }), "Ce parcours est encore utilisé par au moins une classe ou une UE.");
  }

  /** Tous les niveaux demandés existent dans le catalogue (Licence 1 à Master 2). */
  private async exigerNiveaux(niveauIds: string[]): Promise<void> {
    if (niveauIds.length === 0) throw new InvalideException("Un parcours couvre au moins un niveau.");
    const connus = new Set((await this.niveaux.find({ where: { id: In(niveauIds) } })).map((n) => n.id));
    const inconnu = niveauIds.find((n) => !connus.has(n));
    if (inconnu) throw new IntrouvableException(`Niveau inconnu : « ${inconnu} ».`);
  }

  /** Un parcours ne cesse pas de couvrir un niveau tant qu'une de ses classes ou de ses UE s'y trouve. */
  private async exigerNiveauxLibres(p: ParcoursEntity, niveauxRetires: string[]): Promise<void> {
    if (niveauxRetires.length === 0) return;
    const libelle = async (niveauId: string) => (await this.niveaux.findOne({ where: { id: niveauId } }))?.libelle ?? niveauId;
    const classe = await this.classes.findOne({ where: { parcoursId: p.id, niveauId: In(niveauxRetires) } });
    if (classe) {
      throw new ConflitException(`La classe ${classe.nom} est en ${await libelle(classe.niveauId)} : le parcours « ${p.nom} » doit continuer à couvrir ce niveau.`);
    }
    const unite = await this.unites
      .createQueryBuilder("u")
      .innerJoinAndSelect("u.semestre", "s")
      .where("u.parcoursId = :id", { id: p.id })
      .andWhere("s.niveauId IN (:...niveaux)", { niveaux: niveauxRetires })
      .getOne();
    if (unite) {
      throw new ConflitException(
        `L'UE ${unite.code} est au semestre S${unite.semestre.numero} (${await libelle(unite.semestre.niveauId)}) : le parcours « ${p.nom} » doit continuer à couvrir ce niveau.`,
      );
    }
  }

  /** Le niveau existe et le parcours le couvre. */
  private async exigerNiveauCouvert(parcoursId: string, niveauId: string): Promise<{ parcours: ParcoursEntity; niveau: NiveauEntity }> {
    const parcours = await this.trouver(this.parcours, parcoursId, "Parcours introuvable.");
    const niveau = await this.trouver(this.niveaux, niveauId, "Niveau introuvable.");
    if (!(await this.parcoursNiveaux.exists({ where: { parcoursId, niveauId } }))) {
      throw new InvalideException(`Le parcours « ${parcours.nom} » ne couvre pas la ${niveau.libelle} : choisissez un niveau qu'il couvre.`);
    }
    return { parcours, niveau };
  }

  // --- Classes (division de la scolarité) ---
  /** Nom unique dans TOUT l'établissement : l'import de la liste des inscriptions retrouve une classe par son seul nom. */
  async creerClasse(dto: CreerClasseDto) {
    await this.exigerNiveauCouvert(dto.parcoursId, dto.niveauId);
    await this.exigerLibelleLibre(this.classes, "nom", dto.nom, {}, null, (n) => `Une classe « ${n} » existe déjà.`);
    return this.enregistrer(
      () => this.classes.save(this.classes.create({ id: genererId("cls"), nom: dto.nom, parcoursId: dto.parcoursId, niveauId: dto.niveauId, codeMatricule: dto.codeMatricule ?? null })),
      "Cette classe existe déjà.",
    );
  }
  async modifierClasse(id: string, dto: ModifierClasseDto) {
    const c = await this.trouver(this.classes, id, "Classe introuvable.");
    const futur = { parcoursId: dto.parcoursId ?? c.parcoursId, niveauId: dto.niveauId ?? c.niveauId };
    if (futur.parcoursId !== c.parcoursId || futur.niveauId !== c.niveauId) {
      await this.exigerNiveauCouvert(futur.parcoursId, futur.niveauId);
      await this.exigerCreneauxCompatibles({ ...c, ...futur });
    }
    if (dto.nom !== undefined) await this.exigerLibelleLibre(this.classes, "nom", dto.nom, {}, id, (n) => `Une classe « ${n} » existe déjà.`);
    Object.assign(c, sansIndefinis(dto));
    return this.enregistrer(() => this.classes.save(c), "Cette classe existe déjà.");
  }
  async supprimerClasse(id: string) {
    await this.trouver(this.classes, id, "Classe introuvable.");
    await avecContrainteFk(() => this.classes.delete({ id }), "Cette classe est encore référencée (inscriptions, créneaux...).");
  }

  /** Refuse de changer le parcours ou le niveau d'une classe quand l'emploi du temps déjà saisi deviendrait faux : un
   * ECUE de S5 ne peut pas rester programmé pour une classe de Licence 1. */
  private async exigerCreneauxCompatibles(classe: ClasseEntity): Promise<void> {
    const creneaux = await this.creneaux.find({ where: { classeId: classe.id }, relations: { ue: { unite: { semestre: true } } } });
    for (const cr of creneaux) {
      const raison = incoherenceClasseUe(classe, cr.ue.unite, cr.ue.unite.semestre, cr.ue.nom);
      if (raison) throw new ConflitException(`${raison} Retirez d'abord ce créneau de l'emploi du temps, ou gardez le même parcours et le même niveau.`);
    }
  }

  // --- UE (unités d'enseignement, RG3) ---
  /**
   * Une UE appartient à un parcours, une année et un seul semestre. Le semestre est l'un de ceux d'un niveau couvert
   * par le parcours, et il doit être ouvert (daté) dans l'année : c'est de ses dates que l'emploi du temps tire ses
   * séances. Code et nom uniques dans l'année.
   */
  private async exigerUniteCoherente(u: { parcoursId: string; anneeId: string; semestreId: string }): Promise<void> {
    const parcours = await this.trouver(this.parcours, u.parcoursId, "Parcours introuvable.");
    const annee = await this.trouver(this.annees, u.anneeId, "Année académique introuvable.");
    await exigerAnneeOuverte(this.annees.manager, u.anneeId);
    const semestre = await this.semestres.findOne({ where: { id: u.semestreId }, relations: { niveau: true } });
    if (!semestre) throw new IntrouvableException("Semestre introuvable (S1 à S10).");
    if (!(await this.parcoursNiveaux.exists({ where: { parcoursId: u.parcoursId, niveauId: semestre.niveauId } }))) {
      throw new InvalideException(`Le parcours « ${parcours.nom} » ne couvre pas la ${semestre.niveau.libelle} (S${semestre.numero}) : choisissez un semestre d'un niveau qu'il couvre.`);
    }
    if (!(await this.semestresAnnees.exists({ where: { anneeId: u.anneeId, semestreId: u.semestreId } }))) {
      throw new InvalideException(`Le semestre S${semestre.numero} n'est pas encore ouvert dans l'année « ${annee.libelle} » : ajoutez-le d'abord à l'année, avec ses dates.`);
    }
  }

  private async exigerCodeEtNomLibresDansAnnee(anneeId: string, code: string, nom: string, idExclu: string | null): Promise<void> {
    await this.exigerLibelleLibre(this.unites, "code", code, { anneeId }, idExclu, (n) => `Le code d'UE « ${n} » est déjà pris cette année.`);
    await this.exigerLibelleLibre(this.unites, "nom", nom, { anneeId }, idExclu, (n) => `Une UE « ${n} » existe déjà cette année.`);
  }

  async creerUnite(dto: CreerUniteDto) {
    await this.exigerUniteCoherente(dto);
    await this.exigerCodeEtNomLibresDansAnnee(dto.anneeId, dto.code, dto.nom, null);
    return this.enregistrer(
      () =>
        this.unites.save(this.unites.create({ id: genererId("uni"), nom: dto.nom, code: dto.code, parcoursId: dto.parcoursId, anneeId: dto.anneeId, semestreId: dto.semestreId })),
      "Une UE de même code ou de même nom existe déjà cette année.",
    );
  }
  async modifierUnite(id: string, dto: ModifierUniteDto) {
    const u = await this.trouver(this.unites, id, "UE introuvable.");
    await exigerAnneeOuverte(this.unites.manager, u.anneeId);
    const futur = { ...u, ...sansIndefinis(dto) };
    const rattachementChange = futur.parcoursId !== u.parcoursId || futur.anneeId !== u.anneeId || futur.semestreId !== u.semestreId;
    if (rattachementChange) {
      await this.exigerUniteCoherente(futur);
      const programmee = await this.creneaux.createQueryBuilder("edt").innerJoin("edt.ue", "ue").where("ue.uniteId = :id", { id }).getExists();
      if (programmee) {
        throw new ConflitException("Les ECUE de cette UE sont déjà dans l'emploi du temps : son parcours, son année et son semestre ne changent plus (seuls son code et son nom le peuvent).");
      }
    }
    if (dto.code !== undefined || dto.nom !== undefined || futur.anneeId !== u.anneeId) {
      await this.exigerCodeEtNomLibresDansAnnee(futur.anneeId, futur.code, futur.nom, id);
    }
    Object.assign(u, sansIndefinis(dto));
    return this.enregistrer(() => this.unites.save(u), "Une UE de même code ou de même nom existe déjà cette année.");
  }
  async supprimerUnite(id: string) {
    const u = await this.trouver(this.unites, id, "UE introuvable.");
    await exigerAnneeOuverte(this.unites.manager, u.anneeId);
    await avecContrainteFk(() => this.unites.delete({ id }), "Cette UE regroupe encore des ECUE : supprimez-les ou rangez-les d'abord dans une autre UE.");
  }

  // --- ECUE (table technique `ues`) ---
  private async exigerCodeEtNomLibresDansUnite(uniteId: string, code: string, nom: string, idExclu: string | null): Promise<void> {
    await this.exigerLibelleLibre(this.ues, "code", code, { uniteId }, idExclu, (n) => `Cette UE a déjà un ECUE de code « ${n} ».`);
    await this.exigerLibelleLibre(this.ues, "nom", nom, { uniteId }, idExclu, (n) => `Cette UE a déjà un ECUE « ${n} ».`);
  }

  async creerUe(dto: CreerUeDto) {
    const unite = await this.trouver(this.unites, dto.uniteId, "UE introuvable.");
    await exigerAnneeOuverte(this.unites.manager, unite.anneeId);
    if (dto.titulaireId) await this.exigerEnseignant(dto.titulaireId);
    await this.exigerCodeEtNomLibresDansUnite(dto.uniteId, dto.code, dto.nom, null);
    return this.enregistrer(
      () =>
        this.ues.save(
          this.ues.create({ id: genererId("ue"), nom: dto.nom, code: dto.code, volumeHoraire: dto.volumeHoraire, uniteId: dto.uniteId, titulaireId: dto.titulaireId ?? null }),
        ),
      "Cette UE a déjà un ECUE de même code ou de même nom.",
    );
  }
  async modifierUe(id: string, dto: ModifierUeDto) {
    const e = await this.trouver(this.ues, id, "ECUE introuvable.");
    const actuelle = await this.trouver(this.unites, e.uniteId, "UE introuvable.");
    await exigerAnneeOuverte(this.unites.manager, actuelle.anneeId);
    if (dto.uniteId !== undefined && dto.uniteId !== e.uniteId) {
      const nouvelle = await this.trouver(this.unites, dto.uniteId, "UE introuvable.");
      await exigerAnneeOuverte(this.unites.manager, nouvelle.anneeId);
      const memePeriode = nouvelle.anneeId === actuelle.anneeId && nouvelle.semestreId === actuelle.semestreId && nouvelle.parcoursId === actuelle.parcoursId;
      if (!memePeriode && (await this.creneaux.exists({ where: { ueId: id } }))) {
        throw new ConflitException("Cet ECUE est déjà dans l'emploi du temps : il ne change que pour une UE du même parcours, de la même année et du même semestre.");
      }
    }
    if (dto.titulaireId) await this.exigerEnseignant(dto.titulaireId);
    const uniteId = dto.uniteId ?? e.uniteId;
    if (dto.code !== undefined || dto.nom !== undefined || uniteId !== e.uniteId) {
      await this.exigerCodeEtNomLibresDansUnite(uniteId, dto.code ?? e.code, dto.nom ?? e.nom, id);
    }
    if (dto.nom !== undefined) e.nom = dto.nom;
    if (dto.code !== undefined) e.code = dto.code;
    if (dto.volumeHoraire !== undefined) e.volumeHoraire = dto.volumeHoraire;
    if (dto.titulaireId !== undefined) e.titulaireId = dto.titulaireId || null;
    e.uniteId = uniteId;
    return this.enregistrer(() => this.ues.save(e), "Cette UE a déjà un ECUE de même code ou de même nom.");
  }
  async supprimerUe(id: string) {
    const e = await this.trouver(this.ues, id, "ECUE introuvable.");
    const unite = await this.unites.findOne({ where: { id: e.uniteId } });
    await exigerAnneeOuverte(this.unites.manager, unite?.anneeId);
    await avecContrainteFk(() => this.ues.delete({ id }), "Cet ECUE est encore programmé dans l'emploi du temps : retirez d'abord ses créneaux.");
  }

  /** Le titulaire d'un ECUE est forcément un compte enseignant - jamais un étudiant ni un administratif. */
  private async exigerEnseignant(id: string): Promise<void> {
    if (!(await this.enseignants.exists({ where: { id } }))) throw new InvalideException("Le titulaire choisi n'est pas un enseignant de l'établissement.");
  }

  // --- Salles (division de la scolarité) ---
  async creerSalle(dto: CreerSalleDto) {
    await this.exigerLibelleLibre(this.salles, "nom", dto.nom, {}, null, (n) => `Une salle « ${n} » existe déjà.`);
    return this.enregistrer(() => this.salles.save(this.salles.create(Object.assign({ id: genererId("sal") }, dto))), "Cette salle existe déjà.");
  }
  async modifierSalle(id: string, dto: ModifierSalleDto) {
    const s = await this.trouver(this.salles, id, "Salle introuvable.");
    if (dto.nom !== undefined) await this.exigerLibelleLibre(this.salles, "nom", dto.nom, {}, id, (n) => `Une salle « ${n} » existe déjà.`);
    Object.assign(s, sansIndefinis(dto));
    return this.enregistrer(() => this.salles.save(s), "Cette salle existe déjà.");
  }
  async supprimerSalle(id: string) {
    await this.trouver(this.salles, id, "Salle introuvable.");
    await avecContrainteFk(() => this.salles.delete({ id }), "Cette salle est encore utilisée par un créneau.");
  }

  // --- Années académiques et leurs semestres datés ---
  // Libellé unique, fin après le début, jamais deux années qui se chevauchent (sinon « l'année courante » ne
  // désignerait plus une seule année). Les semestres d'une année tiennent dans ses dates, n'y figurent qu'une fois, et
  // pour un même niveau le semestre impair finit avant le début du pair. Contrôles faits sous verrou : deux écritures
  // simultanées sur les années ne peuvent pas passer ensemble.

  /** Vue d'une année avec ses semestres datés (forme `annees[]` du référentiel). */
  private async anneeVue(m: EntityManager, a: AnneeAcademiqueEntity) {
    const catalogue = await catalogueSemestres(m);
    const semestres = (await m.getRepository(SemestreAnneeEntity).find({ where: { anneeId: a.id } }))
      .map((s) => semestreAnneeVue(s, catalogue))
      .sort((x, y) => (x.numero ?? 0) - (y.numero ?? 0));
    return { ...a, semestres };
  }

  async creerAnnee(dto: CreerAnneeDto) {
    this.exigerOrdreDates(dto.dateDebut, dto.dateFin);
    return this.sousVerrou("annees", async (m) => {
      const annee = { id: genererId("ann"), libelle: dto.libelle, dateDebut: dto.dateDebut, dateFin: dto.dateFin };
      await this.exigerAnneeCompatible(m, annee);
      const demandes = dto.semestres ?? [];
      await this.exigerSemestresAnneeCoherents(m, annee, demandes);
      const repo = m.getRepository(AnneeAcademiqueEntity);
      const creee = await repo.save(repo.create(annee));
      const repoSa = m.getRepository(SemestreAnneeEntity);
      if (demandes.length) await repoSa.save(demandes.map((s) => repoSa.create({ id: genererId("sma"), anneeId: creee.id, semestreId: s.semestreId, dateDebut: s.dateDebut, dateFin: s.dateFin })));
      return this.anneeVue(m, creee);
    });
  }
  async modifierAnnee(id: string, dto: ModifierAnneeDto) {
    return this.sousVerrou("annees", async (m) => {
      const repo = m.getRepository(AnneeAcademiqueEntity);
      const a = await repo.findOne({ where: { id } });
      if (!a) throw new IntrouvableException("Année académique introuvable.");
      await exigerAnneeOuverte(m, id);
      // Seuls les champs envoyés comptent : un champ absent du DTO (undefined) ne doit pas effacer la valeur actuelle.
      const changements = sansIndefinis(dto);
      const futur = { ...a, ...changements };
      this.exigerOrdreDates(futur.dateDebut, futur.dateFin);
      await this.exigerAnneeCompatible(m, futur);
      const existants = await m.getRepository(SemestreAnneeEntity).find({ where: { anneeId: id } });
      await this.exigerSemestresAnneeCoherents(m, futur, existants);
      Object.assign(a, changements);
      return this.anneeVue(m, await repo.save(a));
    });
  }
  async supprimerAnnee(id: string) {
    await this.trouver(this.annees, id, "Année académique introuvable.");
    await exigerAnneeOuverte(this.annees.manager, id);
    if (await this.unites.exists({ where: { anneeId: id } })) throw new ConflitException("Cette année académique a encore des UE : supprimez-les d'abord.");
    // Ses semestres datés (et son calendrier) partent avec elle.
    await avecContrainteFk(() => this.annees.delete({ id }), "Cette année académique est encore référencée (UE, inscriptions, bureaux de classe).");
  }

  /** Ajoute à une année l'un des semestres du catalogue, avec ses dates. */
  async ajouterSemestreAnnee(anneeId: string, dto: SemestreAnneeDto) {
    this.exigerOrdreDates(dto.dateDebut, dto.dateFin);
    return this.sousVerrou("annees", async (m) => {
      const annee = await m.getRepository(AnneeAcademiqueEntity).findOne({ where: { id: anneeId } });
      if (!annee) throw new IntrouvableException("Année académique introuvable.");
      await exigerAnneeOuverte(m, anneeId);
      const repo = m.getRepository(SemestreAnneeEntity);
      const existants = await repo.find({ where: { anneeId } });
      // Un semestre déjà tenu par l'année : doublon (409), avant les contrôles de dates (400).
      const doublon = existants.find((e) => e.semestreId === dto.semestreId);
      if (doublon) {
        const numero = (await catalogueSemestres(m)).get(dto.semestreId)?.numero;
        throw new ConflitException(`Le semestre S${numero ?? "?"} figure déjà dans l'année « ${annee.libelle} ».`);
      }
      await this.exigerSemestresAnneeCoherents(m, annee, [...existants, dto]);
      const cree = await repo.save(repo.create({ id: genererId("sma"), anneeId, semestreId: dto.semestreId, dateDebut: dto.dateDebut, dateFin: dto.dateFin }));
      return semestreAnneeVue(cree, await catalogueSemestres(m));
    });
  }

  async modifierSemestreAnnee(id: string, dto: ModifierSemestreAnneeDto) {
    return this.sousVerrou("annees", async (m) => {
      const repo = m.getRepository(SemestreAnneeEntity);
      const s = await repo.findOne({ where: { id } });
      if (!s) throw new IntrouvableException("Semestre de l'année introuvable.");
      await exigerAnneeOuverte(m, s.anneeId);
      const changements = sansIndefinis(dto);
      const futur = { ...s, ...changements };
      this.exigerOrdreDates(futur.dateDebut, futur.dateFin);
      const datesChangent = futur.dateDebut !== s.dateDebut || futur.dateFin !== s.dateFin;
      // Les séances d'un semestre publié ont été générées d'après ses dates : les déplacer laisserait des séances hors période.
      if (datesChangent && (await creneauxDuSemestreAnnee(m, s.anneeId, s.semestreId, "publie").getExists())) {
        throw new ConflitException("Ce semestre est déjà publié : ses séances ont été générées d'après ses dates, qui ne changent plus.");
      }
      const annee = await m.getRepository(AnneeAcademiqueEntity).findOneOrFail({ where: { id: s.anneeId } });
      const autres = (await repo.find({ where: { anneeId: s.anneeId } })).filter((x) => x.id !== id);
      await this.exigerSemestresAnneeCoherents(m, annee, [...autres, futur]);
      Object.assign(s, changements);
      return semestreAnneeVue(await repo.save(s), await catalogueSemestres(m));
    });
  }

  async supprimerSemestreAnnee(id: string) {
    const s = await this.trouver(this.semestresAnnees, id, "Semestre de l'année introuvable.");
    await exigerAnneeOuverte(this.semestresAnnees.manager, s.anneeId);
    if (await this.unites.exists({ where: { anneeId: s.anneeId, semestreId: s.semestreId } })) {
      const numero = (await this.semestres.findOne({ where: { id: s.semestreId } }))?.numero;
      throw new ConflitException(`Des UE de cette année sont rattachées au semestre S${numero ?? "?"} : supprimez-les ou changez leur semestre d'abord.`);
    }
    await avecContrainteFk(() => this.semestresAnnees.delete({ id }), "Ce semestre est encore utilisé.");
  }

  /** Semestres du catalogue connus, et cohérents entre eux et avec l'année (voir `incoherenceSemestresAnnee`). */
  private async exigerSemestresAnneeCoherents(m: EntityManager, annee: { libelle: string; dateDebut: string; dateFin: string }, semestres: { semestreId: string; dateDebut: string; dateFin: string }[]): Promise<void> {
    if (semestres.length === 0) return;
    const catalogue = await catalogueSemestres(m);
    const avecNumero = semestres.map((s) => {
      const c = catalogue.get(s.semestreId);
      if (!c) throw new IntrouvableException(`Semestre inconnu : « ${s.semestreId} » (S1 à S10).`);
      return { ...s, numero: c.numero };
    });
    const raison = incoherenceSemestresAnnee(annee, avecNumero);
    if (raison) throw new InvalideException(raison);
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
