import { Injectable } from "@nestjs/common";
import { sansIndefinis } from "../../common/util/sans-indefinis.js";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Not, Repository, type FindOptionsWhere, type ObjectLiteral } from "typeorm";
import { CycleEntity } from "../entities/cycle.entity.js";
import { FiliereEntity } from "../entities/filiere.entity.js";
import { ParcoursEntity } from "../entities/parcours.entity.js";
import { UniteEnseignementSemestreEntity } from "../entities/unite-enseignement-semestre.entity.js";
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
import { chevauche, incoherenceClasseUe, incoherenceSemestresAnnee, ordreNiveauDuSemestre, periodesSeRecouvrent, typeDuSemestre, validitesSeRecouvrent } from "../regles.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { CreerCycleDto, CreerFiliereDto, CreerParcoursDto, ModifierCycleDto, ModifierFiliereDto, ModifierParcoursDto } from "../dto/structure-lmd.dto.js";
import type { CreerClasseDto, ModifierClasseDto } from "../dto/classe.dto.js";
import type { CreerUeDto, ModifierUeDto } from "../dto/ue.dto.js";
import type { CreerUniteDto, ModifierUniteDto } from "../dto/unite.dto.js";
import type { CreerSalleDto, ModifierSalleDto } from "../dto/salle.dto.js";
import type { CreerAnneeDto, ModifierAnneeDto, ModifierSemestreAnneeDto, SemestreAnneeDto } from "../dto/annee-semestre.dto.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";
import { catalogueSemestres, creneauxDuSemestreAnnee, periodesDuCreneau, RELATIONS_PERIODE_CRENEAU, semestreAnneeVue, semestresAnneeParCle } from "./semestres-annee.js";

type Periode = { id: string; libelle: string; dateDebut: string; dateFin: string };
const seChevauchent = (a: { dateDebut: string; dateFin: string }, b: { dateDebut: string; dateFin: string }) => a.dateDebut <= b.dateFin && b.dateDebut <= a.dateFin;

/**
 * CRUD de la structure académique LMD. Cycles, filières, parcours, UE, ECUE, années et semestres d'année : division
 * des affaires pédagogiques (`@Roles("direction")`) ; classes et salles : division de la scolarité (`@Roles("scolarite")`).
 * Les niveaux (Licence 1 à Master 2) forment un catalogue fixe, en lecture seule ; les semestres appartiennent à un
 * parcours (deux par niveau, S2n-1 et S2n), créés et retirés avec les niveaux du parcours.
 *
 * Aucun doublon ne passe : deux libellés sont « le même » s'ils ne diffèrent que par la casse, les accents, les
 * espaces ou la ponctuation (`normaliserLibelle`). Les index uniques de la base restent le dernier mot entre deux
 * requêtes simultanées. Toute référence est vérifiée avant l'écriture : une référence inconnue est un 404, jamais une
 * erreur SQL. Cohérence LMD : une classe ne se rattache à un parcours que sur un niveau dont il a les semestres ; une
 * UE se déroule dans un ou plusieurs semestres de son parcours, et un ECUE dans les semestres de son UE.
 */
@Injectable()
export class StructureService {
  constructor(
    @InjectRepository(CycleEntity) private readonly cycles: Repository<CycleEntity>,
    @InjectRepository(FiliereEntity) private readonly filieres: Repository<FiliereEntity>,
    @InjectRepository(ParcoursEntity) private readonly parcours: Repository<ParcoursEntity>,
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

  // --- Parcours (et leurs semestres) ---
  /** Numéros des semestres des niveaux demandés : S2n-1 et S2n pour le niveau d'ordre n. */
  private numerosDesNiveaux(niveaux: NiveauEntity[]): number[] {
    return niveaux.flatMap((n) => [n.ordre * 2 - 1, n.ordre * 2]).sort((a, b) => a - b);
  }

  /** Vue d'un parcours avec ses semestres, et les niveaux qu'ils couvrent (forme du référentiel). */
  private async parcoursVue(p: ParcoursEntity, m: EntityManager = this.parcours.manager) {
    const semestres = await m.getRepository(SemestreEntity).find({ where: { parcoursId: p.id }, order: { numero: "ASC" } });
    const ordres = new Set(semestres.map((s) => ordreNiveauDuSemestre(s.numero)));
    const niveauIds = (await this.niveaux.find({ order: { ordre: "ASC" } })).filter((n) => ordres.has(n.ordre)).map((n) => n.id);
    return {
      id: p.id,
      nom: p.nom,
      troncCommun: p.troncCommun,
      filiereId: p.filiereId,
      niveauIds,
      semestres: semestres.map((s) => ({ id: s.id, numero: s.numero, type: s.type, parcoursId: s.parcoursId })),
    };
  }

  async creerParcours(dto: CreerParcoursDto) {
    await this.trouver(this.filieres, dto.filiereId, "Filière introuvable.");
    await this.exigerLibelleLibre(this.parcours, "nom", dto.nom, { filiereId: dto.filiereId }, null, (n) => `Cette filière a déjà un parcours « ${n} ».`);
    const niveaux = await this.exigerNiveaux(dto.niveauIds);
    const id = genererId("par");
    await this.enregistrer(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(ParcoursEntity).save(m.getRepository(ParcoursEntity).create({ id, nom: dto.nom, troncCommun: dto.troncCommun ?? false, filiereId: dto.filiereId }));
          await this.creerSemestres(m, id, this.numerosDesNiveaux(niveaux));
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
    let aCreer: number[] = [];
    let aRetirer: SemestreEntity[] = [];
    if (dto.niveauIds !== undefined) {
      const voulus = this.numerosDesNiveaux(await this.exigerNiveaux(dto.niveauIds));
      const actuels = await this.semestres.find({ where: { parcoursId: id } });
      aCreer = voulus.filter((n) => !actuels.some((s) => s.numero === n));
      aRetirer = actuels.filter((s) => !voulus.includes(s.numero));
      await this.exigerSemestresLibres(p, aRetirer);
    }
    if (dto.nom !== undefined) p.nom = dto.nom;
    if (dto.troncCommun !== undefined) p.troncCommun = dto.troncCommun;
    p.filiereId = filiereId;
    await this.enregistrer(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(ParcoursEntity).save(p);
          if (aRetirer.length) await m.getRepository(SemestreEntity).delete({ id: In(aRetirer.map((s) => s.id)) });
          await this.creerSemestres(m, id, aCreer);
        }),
      "Cette filière a déjà un parcours de ce nom, ou l'un de ses semestres est encore utilisé.",
    );
    return this.parcoursVue(p);
  }

  async supprimerParcours(id: string) {
    await this.trouver(this.parcours, id, "Parcours introuvable.");
    const message = "Ce parcours est encore utilisé par au moins une classe, une UE ou un semestre daté d'une année.";
    await avecContrainteFk(
      () =>
        this.dataSource.transaction(async (m) => {
          // Ses semestres partent avec lui, sauf s'ils sont encore utilisés (UE, semestre daté) : RESTRICT.
          await m.getRepository(SemestreEntity).delete({ parcoursId: id });
          await m.getRepository(ParcoursEntity).delete({ id });
        }),
      message,
    );
  }

  private async creerSemestres(m: EntityManager, parcoursId: string, numeros: number[]): Promise<void> {
    if (numeros.length === 0) return;
    const repo = m.getRepository(SemestreEntity);
    await repo.save(numeros.map((numero) => repo.create({ id: genererId("sem"), parcoursId, numero, type: typeDuSemestre(numero) })));
  }

  /** Tous les niveaux demandés existent dans le catalogue (Licence 1 à Master 2). */
  private async exigerNiveaux(niveauIds: string[]): Promise<NiveauEntity[]> {
    if (niveauIds.length === 0) throw new InvalideException("Un parcours couvre au moins un niveau.");
    const connus = await this.niveaux.find({ where: { id: In(niveauIds) } });
    const inconnu = niveauIds.find((n) => !connus.some((c) => c.id === n));
    if (inconnu) throw new IntrouvableException(`Niveau inconnu : « ${inconnu} ».`);
    return connus;
  }

  /** Un parcours ne perd pas un semestre tant qu'une de ses classes est à ce niveau, qu'une UE s'y déroule ou qu'une
   * année l'a daté. */
  private async exigerSemestresLibres(p: ParcoursEntity, aRetirer: SemestreEntity[]): Promise<void> {
    if (aRetirer.length === 0) return;
    const ordres = [...new Set(aRetirer.map((s) => ordreNiveauDuSemestre(s.numero)))];
    const classe = await this.classes.findOne({ where: { parcoursId: p.id, niveau: { ordre: In(ordres) } }, relations: { niveau: true } });
    if (classe) {
      throw new ConflitException(`La classe ${classe.nom} est en ${classe.niveau.libelle} : le parcours « ${p.nom} » doit garder les semestres de ce niveau.`);
    }
    const ids = aRetirer.map((s) => s.id);
    const lien = await this.dataSource.getRepository(UniteEnseignementSemestreEntity).findOne({ where: { semestreId: In(ids) }, relations: { unite: true, semestre: true } });
    if (lien) throw new ConflitException(`L'UE ${lien.unite.code} se déroule en S${lien.semestre.numero} : le parcours « ${p.nom} » doit garder ce semestre.`);
    const date = await this.semestresAnnees.findOne({ where: { semestreId: In(ids) } });
    if (date) {
      const numero = aRetirer.find((s) => s.id === date.semestreId)?.numero;
      throw new ConflitException(`Le semestre S${numero} du parcours « ${p.nom} » est daté dans une année : retirez-le d'abord de cette année.`);
    }
  }

  /** Le niveau existe et le parcours a des semestres à ce niveau. */
  private async exigerNiveauCouvert(parcoursId: string, niveauId: string): Promise<{ parcours: ParcoursEntity; niveau: NiveauEntity }> {
    const parcours = await this.trouver(this.parcours, parcoursId, "Parcours introuvable.");
    const niveau = await this.trouver(this.niveaux, niveauId, "Niveau introuvable.");
    if (!(await this.semestres.exists({ where: { parcoursId, numero: In([niveau.ordre * 2 - 1, niveau.ordre * 2]) } }))) {
      throw new InvalideException(`Le parcours « ${parcours.nom} » ne couvre pas la ${niveau.libelle} : choisissez un niveau dont il a les semestres.`);
    }
    return { parcours, niveau };
  }

  // --- Classes (division de la scolarité) ---
  /** Nom unique dans TOUT l'établissement : l'import de la liste des inscriptions retrouve une classe par son seul nom.
   * La classe a sa salle attitrée (obligatoire), où ont lieu toutes ses séances. */
  async creerClasse(dto: CreerClasseDto) {
    await this.exigerNiveauCouvert(dto.parcoursId, dto.niveauId);
    await this.trouver(this.salles, dto.salleId, "Salle introuvable.");
    await this.exigerLibelleLibre(this.classes, "nom", dto.nom, {}, null, (n) => `Une classe « ${n} » existe déjà.`);
    return this.enregistrer(
      () =>
        this.classes.save(
          this.classes.create({ id: genererId("cls"), nom: dto.nom, parcoursId: dto.parcoursId, niveauId: dto.niveauId, salleId: dto.salleId, codeMatricule: dto.codeMatricule ?? null }),
        ),
      "Cette classe existe déjà.",
    );
  }
  async modifierClasse(id: string, dto: ModifierClasseDto) {
    const c = await this.trouver(this.classes, id, "Classe introuvable.");
    const futur = { parcoursId: dto.parcoursId ?? c.parcoursId, niveauId: dto.niveauId ?? c.niveauId };
    if (futur.parcoursId !== c.parcoursId || futur.niveauId !== c.niveauId) {
      const { niveau } = await this.exigerNiveauCouvert(futur.parcoursId, futur.niveauId);
      await this.exigerCreneauxCompatibles({ ...c, ...futur }, niveau);
    }
    if (dto.salleId !== undefined && dto.salleId !== c.salleId) {
      await this.trouver(this.salles, dto.salleId, "Salle introuvable.");
      await this.exigerSalleLibre(c, dto.salleId);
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
  private async exigerCreneauxCompatibles(classe: ClasseEntity, niveau: NiveauEntity): Promise<void> {
    const creneaux = await this.creneaux.find({ where: { classeId: classe.id }, relations: { ue: { unite: { semestres: { semestre: true } } } } });
    for (const cr of creneaux) {
      const semestres = (cr.ue.unite.semestres ?? []).map((us) => us.semestre);
      const raison = incoherenceClasseUe({ nom: classe.nom, parcoursId: classe.parcoursId, ordreNiveau: niveau.ordre }, cr.ue.unite, semestres, cr.ue.nom, { niveauClasse: niveau.libelle });
      if (raison) throw new ConflitException(`${raison} Retirez d'abord ce créneau de l'emploi du temps, ou gardez le même parcours et le même niveau.`);
    }
  }

  /** Une nouvelle salle pour la classe : aucun de ses créneaux ne doit tomber en même temps qu'un créneau d'une autre
   * classe qui occupe déjà cette salle (même jour, mêmes heures, périodes qui se recouvrent). */
  private async exigerSalleLibre(classe: ClasseEntity, salleId: string): Promise<void> {
    const m = this.dataSource.manager;
    const siens = await m.getRepository(EmploiDuTempsEntity).find({ where: { classeId: classe.id }, relations: RELATIONS_PERIODE_CRENEAU });
    if (siens.length === 0) return;
    const autres = await m.getRepository(EmploiDuTempsEntity).find({ where: { classe: { salleId, id: Not(classe.id) } }, relations: RELATIONS_PERIODE_CRENEAU });
    const periodes = await semestresAnneeParCle(m, [...new Set([...siens, ...autres].map((c) => c.ue.unite.anneeId))]);
    for (const a of siens) {
      const pa = periodesDuCreneau(a, periodes);
      const conflit = autres.find(
        (b) =>
          b.jour === a.jour &&
          b.ue.unite.anneeId === a.ue.unite.anneeId &&
          chevauche(a, b) &&
          validitesSeRecouvrent(a, b) &&
          periodesDuCreneau(b, periodes).some((pb) => pa.some((x) => periodesSeRecouvrent(x, pb))),
      );
      if (conflit) {
        throw new ConflitException(`Cette salle est déjà occupée par la classe ${conflit.classe.nom} le ${conflit.jour} de ${conflit.heureDebut} à ${conflit.heureFin}.`);
      }
    }
  }

  // --- UE (unités d'enseignement) ---
  /** Semestres demandés pour une UE : `semestreIds`, ou l'ancienne forme `semestreId` (un seul). */
  private semestresDemandes(dto: { semestreIds?: string[]; semestreId?: string }): string[] | undefined {
    if (dto.semestreIds !== undefined) return dto.semestreIds;
    return dto.semestreId !== undefined ? [dto.semestreId] : undefined;
  }

  /** Vue d'une UE, avec ses semestres (`semestreIds`, triés par numéro). */
  private async uniteVue(u: UniteEnseignementEntity) {
    const liens = await this.dataSource.getRepository(UniteEnseignementSemestreEntity).find({ where: { uniteId: u.id }, relations: { semestre: true } });
    const { semestres: _semestres, ...champs } = u;
    return { ...champs, semestreIds: liens.sort((a, b) => a.semestre.numero - b.semestre.numero).map((l) => l.semestreId) };
  }

  /**
   * Une UE appartient à un parcours et une année, et se déroule dans un ou plusieurs semestres de ce parcours. Chacun
   * doit être ouvert (daté) dans l'année : c'est de ses dates que l'emploi du temps tire ses séances. Code et nom
   * uniques dans l'année.
   */
  private async exigerUniteCoherente(u: { parcoursId: string; anneeId: string; semestreIds: string[] }): Promise<void> {
    const parcours = await this.trouver(this.parcours, u.parcoursId, "Parcours introuvable.");
    const annee = await this.trouver(this.annees, u.anneeId, "Année académique introuvable.");
    await exigerAnneeOuverte(this.annees.manager, u.anneeId);
    if (u.semestreIds.length === 0) throw new InvalideException("Choisissez au moins un semestre pour l'UE.");
    const semestres = await this.semestres.find({ where: { id: In(u.semestreIds) } });
    for (const id of u.semestreIds) {
      const semestre = semestres.find((s) => s.id === id);
      if (!semestre) throw new IntrouvableException(`Semestre introuvable : « ${id} ».`);
      if (semestre.parcoursId !== u.parcoursId) {
        throw new InvalideException(`Le semestre S${semestre.numero} choisi n'est pas un semestre du parcours « ${parcours.nom} » : choisissez parmi les semestres de ce parcours.`);
      }
      if (!(await this.semestresAnnees.exists({ where: { anneeId: u.anneeId, semestreId: id } }))) {
        throw new InvalideException(`Le semestre S${semestre.numero} n'est pas encore ouvert dans l'année « ${annee.libelle} » : ajoutez-le d'abord à l'année, avec ses dates.`);
      }
    }
  }

  private async exigerCodeEtNomLibresDansAnnee(anneeId: string, code: string, nom: string, idExclu: string | null): Promise<void> {
    await this.exigerLibelleLibre(this.unites, "code", code, { anneeId }, idExclu, (n) => `Le code d'UE « ${n} » est déjà pris cette année.`);
    await this.exigerLibelleLibre(this.unites, "nom", nom, { anneeId }, idExclu, (n) => `Une UE « ${n} » existe déjà cette année.`);
  }

  private async semestresDeLUnite(uniteId: string): Promise<string[]> {
    return (await this.dataSource.getRepository(UniteEnseignementSemestreEntity).find({ where: { uniteId } })).map((l) => l.semestreId).sort();
  }

  async creerUnite(dto: CreerUniteDto) {
    const semestreIds = this.semestresDemandes(dto);
    if (!semestreIds) throw new InvalideException("Choisissez au moins un semestre pour l'UE.");
    await this.exigerUniteCoherente({ ...dto, semestreIds });
    await this.exigerCodeEtNomLibresDansAnnee(dto.anneeId, dto.code, dto.nom, null);
    const id = genererId("uni");
    await this.enregistrer(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(UniteEnseignementEntity).save(m.getRepository(UniteEnseignementEntity).create({ id, nom: dto.nom, code: dto.code, parcoursId: dto.parcoursId, anneeId: dto.anneeId }));
          await m.getRepository(UniteEnseignementSemestreEntity).save(semestreIds.map((semestreId) => ({ uniteId: id, semestreId })));
        }),
      "Une UE de même code ou de même nom existe déjà cette année.",
    );
    return this.uniteVue(await this.trouver(this.unites, id, "UE introuvable."));
  }
  async modifierUnite(id: string, dto: ModifierUniteDto) {
    const u = await this.trouver(this.unites, id, "UE introuvable.");
    await exigerAnneeOuverte(this.unites.manager, u.anneeId);
    const { semestreIds: _a, semestreId: _b, ...champs } = sansIndefinis(dto);
    const actuels = await this.semestresDeLUnite(id);
    const demandes = this.semestresDemandes(dto);
    const futur = { ...u, ...champs, semestreIds: demandes ?? actuels };
    const semestresChangent = demandes !== undefined && [...demandes].sort().join("|") !== actuels.join("|");
    const rattachementChange = futur.parcoursId !== u.parcoursId || futur.anneeId !== u.anneeId || semestresChangent;
    if (rattachementChange) {
      await this.exigerUniteCoherente(futur);
      const programmee = await this.creneaux.createQueryBuilder("edt").innerJoin("edt.ue", "ue").where("ue.uniteId = :id", { id }).getExists();
      if (programmee) {
        throw new ConflitException("Les ECUE de cette UE sont déjà dans l'emploi du temps : son parcours, son année et ses semestres ne changent plus (seuls son code et son nom le peuvent).");
      }
    }
    if (dto.code !== undefined || dto.nom !== undefined || futur.anneeId !== u.anneeId) {
      await this.exigerCodeEtNomLibresDansAnnee(futur.anneeId, futur.code, futur.nom, id);
    }
    Object.assign(u, champs);
    await this.enregistrer(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(UniteEnseignementEntity).save(u);
          if (semestresChangent) {
            const repo = m.getRepository(UniteEnseignementSemestreEntity);
            await repo.delete({ uniteId: id });
            await repo.save(futur.semestreIds.map((semestreId) => ({ uniteId: id, semestreId })));
          }
        }),
      "Une UE de même code ou de même nom existe déjà cette année.",
    );
    return this.uniteVue(u);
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
      const memePeriode =
        nouvelle.anneeId === actuelle.anneeId &&
        nouvelle.parcoursId === actuelle.parcoursId &&
        (await this.semestresDeLUnite(nouvelle.id)).join("|") === (await this.semestresDeLUnite(actuelle.id)).join("|");
      if (!memePeriode && (await this.creneaux.exists({ where: { ueId: id } }))) {
        throw new ConflitException("Cet ECUE est déjà dans l'emploi du temps : il ne change que pour une UE du même parcours, de la même année et des mêmes semestres.");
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
    await avecContrainteFk(() => this.salles.delete({ id }), "Cette salle est encore la salle d'une classe : attribuez d'abord une autre salle à cette classe.");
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
      const demandes = await this.developperSemestres(m, dto.semestres ?? []);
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

  /**
   * Remplace chaque demande par numéro (`numero`) par une demande par semestre, pour chaque parcours qui a ce numéro
   * de semestre. Un numéro qu'aucun parcours n'a est refusé.
   */
  private async developperSemestres(m: EntityManager, demandes: SemestreAnneeDto[], dejaDansLAnnee: string[] = []): Promise<{ semestreId: string; dateDebut: string; dateFin: string }[]> {
    const resultat: { semestreId: string; dateDebut: string; dateFin: string }[] = [];
    for (const d of demandes) {
      if (d.semestreId) {
        resultat.push({ semestreId: d.semestreId, dateDebut: d.dateDebut, dateFin: d.dateFin });
        continue;
      }
      const semestres = await m.getRepository(SemestreEntity).find({ where: { numero: d.numero } });
      if (semestres.length === 0) throw new IntrouvableException(`Aucun parcours n'a de semestre S${d.numero}.`);
      for (const s of semestres) if (!dejaDansLAnnee.includes(s.id)) resultat.push({ semestreId: s.id, dateDebut: d.dateDebut, dateFin: d.dateFin });
    }
    return resultat;
  }

  /**
   * Ajoute à une année un semestre d'un parcours (`semestreId`), avec ses dates, et renvoie le semestre daté créé.
   * Avec `numero` à la place de `semestreId`, ajoute ce semestre pour tous les parcours qui l'ont et ne l'ont pas encore
   * dans l'année, et renvoie la liste des semestres datés créés.
   */
  async ajouterSemestreAnnee(anneeId: string, dto: SemestreAnneeDto) {
    this.exigerOrdreDates(dto.dateDebut, dto.dateFin);
    return this.sousVerrou("annees", async (m) => {
      const annee = await m.getRepository(AnneeAcademiqueEntity).findOne({ where: { id: anneeId } });
      if (!annee) throw new IntrouvableException("Année académique introuvable.");
      await exigerAnneeOuverte(m, anneeId);
      const repo = m.getRepository(SemestreAnneeEntity);
      const existants = await repo.find({ where: { anneeId } });
      // Un semestre déjà tenu par l'année : doublon (409), avant les contrôles de dates (400).
      if (dto.semestreId) {
        const doublon = existants.find((e) => e.semestreId === dto.semestreId);
        if (doublon) {
          const numero = (await catalogueSemestres(m)).get(dto.semestreId)?.numero;
          throw new ConflitException(`Le semestre S${numero ?? "?"} de ce parcours figure déjà dans l'année « ${annee.libelle} ».`);
        }
      }
      const demandes = await this.developperSemestres(m, [dto], existants.map((e) => e.semestreId));
      if (demandes.length === 0) throw new ConflitException(`Le semestre S${dto.numero} figure déjà dans l'année « ${annee.libelle} » pour tous les parcours qui l'ont.`);
      await this.exigerSemestresAnneeCoherents(m, annee, [...existants, ...demandes]);
      const crees = await repo.save(demandes.map((d) => repo.create({ id: genererId("sma"), anneeId, semestreId: d.semestreId, dateDebut: d.dateDebut, dateFin: d.dateFin })));
      const catalogue = await catalogueSemestres(m);
      const vues = crees.map((c) => semestreAnneeVue(c, catalogue));
      return dto.semestreId ? vues[0] : vues;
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
    if (await this.unites.exists({ where: { anneeId: s.anneeId, semestres: { semestreId: s.semestreId } } })) {
      const numero = (await this.semestres.findOne({ where: { id: s.semestreId } }))?.numero;
      throw new ConflitException(`Des UE de cette année se déroulent au semestre S${numero ?? "?"} : supprimez-les ou changez leurs semestres d'abord.`);
    }
    await avecContrainteFk(() => this.semestresAnnees.delete({ id }), "Ce semestre est encore utilisé.");
  }

  /** Semestres connus, et cohérents entre eux et avec l'année (voir `incoherenceSemestresAnnee`). */
  private async exigerSemestresAnneeCoherents(m: EntityManager, annee: { libelle: string; dateDebut: string; dateFin: string }, semestres: { semestreId: string; dateDebut: string; dateFin: string }[]): Promise<void> {
    if (semestres.length === 0) return;
    const catalogue = await catalogueSemestres(m);
    const avecNumero = semestres.map((s) => {
      const c = catalogue.get(s.semestreId);
      if (!c) throw new IntrouvableException(`Semestre inconnu : « ${s.semestreId} ».`);
      return { ...s, numero: c.numero, parcoursId: c.parcoursId };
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
