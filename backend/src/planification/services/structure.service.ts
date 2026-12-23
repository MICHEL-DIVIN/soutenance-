import { Injectable } from "@nestjs/common";
import { sansIndefinis } from "../../common/util/sans-indefinis.js";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, IsNull, Not, Repository, type FindOptionsWhere, type ObjectLiteral } from "typeorm";
import { CycleEntity } from "../entities/cycle.entity.js";
import { FiliereEntity } from "../entities/filiere.entity.js";
import { ParcoursEntity } from "../entities/parcours.entity.js";
import { NiveauEntity } from "../entities/niveau.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { ClasseAnneeEntity } from "../entities/classe-annee.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { UniteEnseignementEntity } from "../entities/unite-enseignement.entity.js";
import { UeAnneeEntity } from "../entities/ue-annee.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { normaliserLibelle } from "../../common/util/texte.js";
import { aujourdhui } from "../../common/util/dates.js";
import { chevauche, incoherenceClasseUe, incoherenceSemestresAnnee, ordreNiveauDuSemestre, periodesSeRecouvrent, typeDuSemestre, validitesSeRecouvrent } from "../regles.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { CreerCycleDto, CreerFiliereDto, CreerParcoursDto, CreerSemestreDto, ModifierCycleDto, ModifierFiliereDto, ModifierParcoursDto, ModifierSemestreDto } from "../dto/structure-lmd.dto.js";
import type { CreerClasseAnneeDto, CreerClasseDto, ModifierClasseAnneeDto, ModifierClasseDto } from "../dto/classe.dto.js";
import type { CreerUeDto, ModifierUeDto } from "../dto/ue.dto.js";
import type { CreerUeAnneeDto, CreerUniteDto, ModifierUeAnneeDto, ModifierUniteDto } from "../dto/unite.dto.js";
import type { CreerSalleDto, ModifierSalleDto } from "../dto/salle.dto.js";
import type { CreerAnneeDto, ModifierAnneeDto, ModifierSemestreAnneeDto, SemestreAnneeDto } from "../dto/annee-semestre.dto.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";
import { catalogueSemestres, creneauxDuSemestreAnnee, groupeDuSemestre, periodesDuCreneau, RELATIONS_PERIODE_CRENEAU, semestreAnneeVue, semestresAnneeParCle } from "./semestres-annee.js";

type Periode = { id: string; libelle: string; dateDebut: string; dateFin: string };
const seChevauchent = (a: { dateDebut: string; dateFin: string }, b: { dateDebut: string; dateFin: string }) => a.dateDebut <= b.dateFin && b.dateDebut <= a.dateFin;
const arrondi = (n: number) => Math.round(n * 100) / 100;

/**
 * CRUD de la structure académique, modèle du mémoire (repris du CFI) : un CATALOGUE (cycles, filières, niveaux,
 * parcours, classes, semestres, UE, ECUE, salles) décliné PAR ANNÉE (années, semestres d'une année, UE d'une année,
 * classes d'une année). Cycles, filières, parcours, semestres, UE, ECUE, années, semestres et UE d'une année : division
 * des affaires pédagogiques (`@Roles("direction")`) ; classes, classes d'une année et salles : division de la
 * scolarité (`@Roles("scolarite")`). Les niveaux (Licence 1 à Master 2) forment un catalogue fixe, en lecture seule.
 *
 * Aucun doublon ne passe : deux libellés sont « le même » s'ils ne diffèrent que par la casse, les accents, les
 * espaces ou la ponctuation (`normaliserLibelle`). Les index uniques de la base restent le dernier mot entre deux
 * requêtes simultanées. Toute référence est vérifiée avant l'écriture : une référence inconnue est un 404, jamais une
 * erreur SQL. Cohérence : le parcours d'un semestre, d'une UE ou d'une classe est de sa filière (et de son cycle quand
 * il en a un) ; filière, cycle et niveau d'une UE sont ceux de son semestre ; le numéro d'un semestre est de son
 * niveau (S2n-1 ou S2n pour le niveau de rang n).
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
    @InjectRepository(ClasseAnneeEntity) private readonly classesAnnees: Repository<ClasseAnneeEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(UniteEnseignementEntity) private readonly unites: Repository<UniteEnseignementEntity>,
    @InjectRepository(UeAnneeEntity) private readonly uesAnnees: Repository<UeAnneeEntity>,
    @InjectRepository(SalleEntity) private readonly salles: Repository<SalleEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    private readonly dataSource: DataSource,
  ) {}

  // --- Cycles ---
  async creerCycle(dto: CreerCycleDto) {
    await this.exigerLibelleLibre(this.cycles, "nom", dto.nom, {}, null, (n) => `Un cycle « ${n} » existe déjà.`);
    await this.exigerLibelleLibre(this.cycles, "code", dto.code, {}, null, (n) => `Le code de cycle « ${n} » est déjà pris.`);
    return this.enregistrer(
      () => this.cycles.save(this.cycles.create({ id: genererId("cyc"), nom: dto.nom, code: dto.code, nbAnnees: dto.nbAnnees, commentaire: dto.commentaire ?? null, actif: dto.actif ?? true })),
      "Ce cycle existe déjà (même code).",
    );
  }
  async modifierCycle(id: string, dto: ModifierCycleDto) {
    const c = await this.trouver(this.cycles, id, "Cycle introuvable.");
    if (dto.nom !== undefined) await this.exigerLibelleLibre(this.cycles, "nom", dto.nom, {}, id, (n) => `Un cycle « ${n} » existe déjà.`);
    if (dto.code !== undefined) await this.exigerLibelleLibre(this.cycles, "code", dto.code, {}, id, (n) => `Le code de cycle « ${n} » est déjà pris.`);
    Object.assign(c, sansIndefinis(dto));
    const enregistre = await this.enregistrer(() => this.cycles.save(c), "Ce cycle existe déjà (même code).");
    if (dto.nom !== undefined) await this.classes.update({ cycleId: id }, { libelleCycle: c.nom });
    return enregistre;
  }
  async supprimerCycle(id: string) {
    await this.trouver(this.cycles, id, "Cycle introuvable.");
    await avecContrainteFk(() => this.cycles.delete({ id }), "Ce cycle est encore celui de semestres ou d'UE : supprimez-les ou rattachez-les d'abord à un autre cycle.");
  }

  // --- Filières ---
  async creerFiliere(dto: CreerFiliereDto) {
    await this.exigerLibelleLibre(this.filieres, "nom", dto.nom, {}, null, (n) => `Une filière « ${n} » existe déjà.`);
    await this.exigerLibelleLibre(this.filieres, "code", dto.code, {}, null, (n) => `Le code de filière « ${n} » est déjà pris.`);
    return this.enregistrer(
      () => this.filieres.save(this.filieres.create({ id: genererId("fil"), nom: dto.nom, code: dto.code, commentaire: dto.commentaire ?? null, actif: dto.actif ?? true })),
      "Cette filière existe déjà (même code).",
    );
  }
  async modifierFiliere(id: string, dto: ModifierFiliereDto) {
    const f = await this.trouver(this.filieres, id, "Filière introuvable.");
    if (dto.nom !== undefined) await this.exigerLibelleLibre(this.filieres, "nom", dto.nom, {}, id, (n) => `Une filière « ${n} » existe déjà.`);
    if (dto.code !== undefined) await this.exigerLibelleLibre(this.filieres, "code", dto.code, {}, id, (n) => `Le code de filière « ${n} » est déjà pris.`);
    Object.assign(f, sansIndefinis(dto));
    const enregistree = await this.enregistrer(() => this.filieres.save(f), "Cette filière existe déjà (même code).");
    if (dto.nom !== undefined) await this.classes.update({ filiereId: id }, { libelleFiliere: f.nom });
    return enregistree;
  }
  async supprimerFiliere(id: string) {
    await this.trouver(this.filieres, id, "Filière introuvable.");
    await avecContrainteFk(() => this.filieres.delete({ id }), "Cette filière a encore des parcours, des semestres ou des UE : supprimez-les d'abord.");
  }

  // --- Parcours ---
  async creerParcours(dto: CreerParcoursDto) {
    await this.trouver(this.filieres, dto.filiereId, "Filière introuvable.");
    if (dto.cycleId) await this.trouver(this.cycles, dto.cycleId, "Cycle introuvable.");
    await this.exigerLibelleLibre(this.parcours, "nom", dto.nom, { filiereId: dto.filiereId }, null, (n) => `Cette filière a déjà un parcours « ${n} ».`);
    await this.exigerLibelleLibre(this.parcours, "code", dto.code, {}, null, (n) => `Le code de parcours « ${n} » est déjà pris.`);
    return this.enregistrer(
      () =>
        this.parcours.save(
          this.parcours.create({
            id: genererId("par"),
            code: dto.code,
            nom: dto.nom,
            troncCommun: dto.troncCommun ?? false,
            filiereId: dto.filiereId,
            cycleId: dto.cycleId ?? null,
            commentaire: dto.commentaire ?? null,
            actif: dto.actif ?? true,
          }),
        ),
      "Ce parcours existe déjà (même code).",
    );
  }

  async modifierParcours(id: string, dto: ModifierParcoursDto) {
    const p = await this.trouver(this.parcours, id, "Parcours introuvable.");
    const futur = { ...p, ...sansIndefinis(dto) };
    if (dto.filiereId !== undefined) await this.trouver(this.filieres, dto.filiereId, "Filière introuvable.");
    if (dto.cycleId) await this.trouver(this.cycles, dto.cycleId, "Cycle introuvable.");
    if (dto.nom !== undefined || futur.filiereId !== p.filiereId) {
      await this.exigerLibelleLibre(this.parcours, "nom", futur.nom, { filiereId: futur.filiereId }, id, (n) => `Cette filière a déjà un parcours « ${n} ».`);
    }
    if (dto.code !== undefined) await this.exigerLibelleLibre(this.parcours, "code", dto.code, {}, id, (n) => `Le code de parcours « ${n} » est déjà pris.`);
    // Les semestres, UE et classes du parcours sont de sa filière (et de son cycle) : ils ne suivent pas un changement.
    if (futur.filiereId !== p.filiereId || (futur.cycleId && futur.cycleId !== p.cycleId)) {
      const utilise =
        (await this.semestres.exists({ where: { parcoursId: id } })) || (await this.unites.exists({ where: { parcoursId: id } })) || (await this.classes.exists({ where: { parcoursId: id } }));
      if (utilise) throw new ConflitException("Ce parcours a déjà des semestres, des UE ou des classes : sa filière et son cycle ne changent plus.");
    }
    Object.assign(p, futur);
    const enregistre = await this.enregistrer(() => this.parcours.save(p), "Ce parcours existe déjà (même code).");
    if (dto.nom !== undefined) await this.classes.update({ parcoursId: id }, { libelleParcours: p.nom });
    return enregistre;
  }

  async supprimerParcours(id: string) {
    await this.trouver(this.parcours, id, "Parcours introuvable.");
    if (await this.semestres.exists({ where: { parcoursId: id } })) throw new ConflitException("Ce parcours a encore des semestres : supprimez-les ou rattachez-les d'abord à la filière.");
    if (await this.unites.exists({ where: { parcoursId: id } })) throw new ConflitException("Ce parcours a encore des UE : supprimez-les d'abord.");
    if (await this.classes.exists({ where: { parcoursId: id } })) throw new ConflitException("Ce parcours est encore celui d'au moins une classe.");
    await avecContrainteFk(() => this.parcours.delete({ id }), "Ce parcours est encore utilisé.");
  }

  /** Le parcours (facultatif) est de la filière, et du cycle quand il en porte un. */
  private async exigerParcoursCompatible(parcoursId: string | null | undefined, filiereId: string | null, cycleId: string | null): Promise<ParcoursEntity | null> {
    if (!parcoursId) return null;
    const p = await this.trouver(this.parcours, parcoursId, "Parcours introuvable.");
    if (filiereId && p.filiereId !== filiereId) throw new InvalideException(`Le parcours « ${p.nom} » n'est pas de cette filière.`);
    if (cycleId && p.cycleId && p.cycleId !== cycleId) throw new InvalideException(`Le parcours « ${p.nom} » relève d'un autre cycle.`);
    return p;
  }

  // --- Semestres du catalogue ---
  async creerSemestre(dto: CreerSemestreDto) {
    const champs = await this.semestreCoherent({ ...dto, parcoursId: dto.parcoursId ?? null });
    const code = dto.code ?? champs.codeParDefaut;
    await this.exigerSemestreLibre(champs, code, null);
    return this.enregistrer(
      () =>
        this.semestres.save(
          this.semestres.create({
            id: genererId("sem"),
            code,
            libelle: dto.libelle ?? `Semestre ${dto.numero}`,
            numero: dto.numero,
            type: typeDuSemestre(dto.numero),
            actif: dto.actif ?? true,
            filiereId: dto.filiereId,
            cycleId: dto.cycleId,
            niveauId: dto.niveauId,
            parcoursId: dto.parcoursId ?? null,
          }),
        ),
      "Ce semestre existe déjà (même code).",
    );
  }

  async modifierSemestre(id: string, dto: ModifierSemestreDto) {
    const s = await this.trouver(this.semestres, id, "Semestre introuvable.");
    const futur = { ...s, ...sansIndefinis(dto) };
    const structureChange = (["filiereId", "cycleId", "niveauId", "parcoursId", "numero"] as const).some((k) => futur[k] !== s[k]);
    if (structureChange) {
      if (await this.unites.exists({ where: { semestreId: id } })) throw new ConflitException("Des UE se déroulent dans ce semestre : seuls son code, son libellé et son état changent.");
      if (await this.semestresAnnees.exists({ where: { semestreId: id } })) throw new ConflitException("Ce semestre est daté dans une année : seuls son code, son libellé et son état changent.");
    }
    const champs = await this.semestreCoherent(futur);
    await this.exigerSemestreLibre(champs, futur.code, id);
    Object.assign(s, futur, { type: typeDuSemestre(futur.numero) });
    return this.enregistrer(() => this.semestres.save(s), "Ce semestre existe déjà (même code).");
  }

  async supprimerSemestre(id: string) {
    await this.trouver(this.semestres, id, "Semestre introuvable.");
    await avecContrainteFk(() => this.semestres.delete({ id }), "Ce semestre est encore utilisé par une UE ou daté dans une année.");
  }

  /** Filière, cycle et niveau existent, le numéro est de ce niveau, le parcours (facultatif) est de la filière. */
  private async semestreCoherent(s: { filiereId: string; cycleId: string; niveauId: string; parcoursId: string | null; numero: number }) {
    const filiere = await this.trouver(this.filieres, s.filiereId, "Filière introuvable.");
    const cycle = await this.trouver(this.cycles, s.cycleId, "Cycle introuvable.");
    const niveau = await this.trouver(this.niveaux, s.niveauId, "Niveau introuvable.");
    if (ordreNiveauDuSemestre(s.numero) !== niveau.ordre) {
      throw new InvalideException(`Le semestre S${s.numero} n'est pas un semestre de la ${niveau.libelle} (S${niveau.ordre * 2 - 1} ou S${niveau.ordre * 2}).`);
    }
    const parcours = await this.exigerParcoursCompatible(s.parcoursId, s.filiereId, s.cycleId);
    return { ...s, codeParDefaut: `${parcours ? parcours.code : `${filiere.code}-${cycle.code}`}-S${s.numero}` };
  }

  /** Un seul semestre de même numéro pour une même filière, un même cycle et un même parcours ; code unique. */
  private async exigerSemestreLibre(s: { filiereId: string; cycleId: string; parcoursId: string | null; numero: number }, code: string, idExclu: string | null) {
    await this.exigerLibelleLibre(this.semestres, "code", code, {}, idExclu, (n) => `Le code de semestre « ${n} » est déjà pris.`);
    const meme = await this.semestres.findOne({
      where: { filiereId: s.filiereId, cycleId: s.cycleId, numero: s.numero, parcoursId: s.parcoursId ?? IsNull(), ...(idExclu ? { id: Not(idExclu) } : {}) },
    });
    if (meme) throw new ConflitException(`Le semestre S${s.numero} existe déjà pour cette filière${s.parcoursId ? " et ce parcours" : ""} (${meme.code}).`);
  }

  // --- Classes du catalogue (division de la scolarité) ---
  /** Nom unique dans TOUT l'établissement : l'import de la liste des inscriptions retrouve une classe par son seul nom.
   * Filière, cycle, niveau et parcours sont facultatifs ; un parcours seul donne sa filière (et son cycle). */
  async creerClasse(dto: CreerClasseDto) {
    await this.exigerLibelleLibre(this.classes, "nom", dto.nom, {}, null, (n) => `Une classe « ${n} » existe déjà.`);
    const refs = await this.referencesClasse({ filiereId: dto.filiereId ?? null, cycleId: dto.cycleId ?? null, niveauId: dto.niveauId ?? null, parcoursId: dto.parcoursId ?? null });
    return this.enregistrer(
      () =>
        this.classes.save(
          this.classes.create({ id: genererId("cls"), nom: dto.nom, codeMatricule: dto.codeMatricule ?? null, commentaire: dto.commentaire ?? null, actif: dto.actif ?? true, ...refs }),
        ),
      "Cette classe existe déjà.",
    );
  }
  async modifierClasse(id: string, dto: ModifierClasseDto) {
    const c = await this.trouver(this.classes, id, "Classe introuvable.");
    const changements = sansIndefinis(dto);
    const futur = { ...c, ...changements };
    if (dto.nom !== undefined) await this.exigerLibelleLibre(this.classes, "nom", dto.nom, {}, id, (n) => `Une classe « ${n} » existe déjà.`);
    const refs = await this.referencesClasse({ filiereId: futur.filiereId, cycleId: futur.cycleId, niveauId: futur.niveauId, parcoursId: futur.parcoursId });
    if ((["filiereId", "cycleId", "niveauId", "parcoursId"] as const).some((k) => refs[k] !== c[k])) await this.exigerCreneauxCompatibles({ ...futur, ...refs });
    Object.assign(c, changements, refs);
    return this.enregistrer(() => this.classes.save(c), "Cette classe existe déjà.");
  }
  async supprimerClasse(id: string) {
    await this.trouver(this.classes, id, "Classe introuvable.");
    await avecContrainteFk(() => this.classes.delete({ id }), "Cette classe est encore ouverte pour une année (classe de l'année) : supprimez d'abord ses classes d'année.");
  }

  /** Références d'une classe vérifiées, complétées par le parcours (filière, cycle) et leurs libellés recopiés. */
  private async referencesClasse(r: { filiereId: string | null; cycleId: string | null; niveauId: string | null; parcoursId: string | null }) {
    let { filiereId, cycleId } = r;
    let parcours: ParcoursEntity | null = null;
    if (r.parcoursId) {
      parcours = await this.trouver(this.parcours, r.parcoursId, "Parcours introuvable.");
      filiereId ??= parcours.filiereId;
      cycleId ??= parcours.cycleId;
      await this.exigerParcoursCompatible(r.parcoursId, filiereId, cycleId);
    }
    const filiere = filiereId ? await this.trouver(this.filieres, filiereId, "Filière introuvable.") : null;
    const cycle = cycleId ? await this.trouver(this.cycles, cycleId, "Cycle introuvable.") : null;
    const niveau = r.niveauId ? await this.trouver(this.niveaux, r.niveauId, "Niveau introuvable.") : null;
    return {
      filiereId: filiereId ?? null,
      cycleId: cycleId ?? null,
      niveauId: r.niveauId ?? null,
      parcoursId: r.parcoursId ?? null,
      libelleFiliere: filiere?.nom ?? null,
      libelleCycle: cycle?.nom ?? null,
      libelleNiveau: niveau?.libelle ?? null,
      libelleParcours: parcours?.nom ?? null,
    };
  }

  /** Refuse de changer la filière, le cycle, le niveau ou le parcours d'une classe quand l'emploi du temps déjà saisi
   * deviendrait faux : un ECUE de S5 ne peut pas rester programmé pour une classe de Licence 1. */
  private async exigerCreneauxCompatibles(classe: Pick<ClasseEntity, "id" | "nom" | "filiereId" | "cycleId" | "niveauId" | "parcoursId">): Promise<void> {
    const creneaux = await this.creneaux.find({ where: { classeAnnee: { classeId: classe.id } }, relations: { ue: { unite: true } } });
    for (const cr of creneaux) {
      const raison = incoherenceClasseUe(classe, cr.ue.unite, cr.ue.nom);
      if (raison) throw new ConflitException(`${raison} Retirez d'abord ce créneau de l'emploi du temps, ou gardez la même filière, le même niveau et le même parcours.`);
    }
  }

  // --- Classes d'une année (division de la scolarité) ---
  async creerClasseAnnee(dto: CreerClasseAnneeDto) {
    const classe = await this.trouver(this.classes, dto.classeId, "Classe introuvable.");
    const annee = await this.trouver(this.annees, dto.anneeId, "Année académique introuvable.");
    await exigerAnneeOuverte(this.annees.manager, annee.id);
    const salle = dto.salleId ? await this.trouver(this.salles, dto.salleId, "Salle introuvable.") : null;
    if (await this.classesAnnees.exists({ where: { classeId: classe.id, anneeId: annee.id } })) {
      throw new ConflitException(`La classe ${classe.nom} est déjà ouverte pour l'année « ${annee.libelle} ».`);
    }
    return this.enregistrer(
      () =>
        this.classesAnnees.save(
          this.classesAnnees.create({
            id: genererId("cla"),
            classeId: classe.id,
            anneeId: annee.id,
            salleId: salle?.id ?? null,
            libelle: dto.libelle ?? classe.nom,
            effectifMax: dto.effectifMax ?? salle?.capacite ?? 0,
            itinerante: dto.itinerante ?? !salle,
            actif: dto.actif ?? true,
          }),
        ),
      "Cette classe est déjà ouverte pour cette année.",
    );
  }
  async modifierClasseAnnee(id: string, dto: ModifierClasseAnneeDto) {
    const ca = await this.trouver(this.classesAnnees, id, "Classe de l'année introuvable.");
    await exigerAnneeOuverte(this.annees.manager, ca.anneeId);
    if ((dto.classeId !== undefined && dto.classeId !== ca.classeId) || (dto.anneeId !== undefined && dto.anneeId !== ca.anneeId)) {
      throw new InvalideException("La classe et l'année d'une classe de l'année ne changent pas : ouvrez la classe pour l'autre année.");
    }
    const { classeId: _c, anneeId: _a, ...changements } = sansIndefinis(dto);
    if (dto.salleId && dto.salleId !== ca.salleId) {
      await this.trouver(this.salles, dto.salleId, "Salle introuvable.");
      await this.exigerSalleLibre(ca, dto.salleId);
    }
    Object.assign(ca, changements);
    if (dto.salleId === null && dto.itinerante === undefined) ca.itinerante = true;
    return this.enregistrer(() => this.classesAnnees.save(ca), "Cette classe est déjà ouverte pour cette année.");
  }
  async supprimerClasseAnnee(id: string) {
    const ca = await this.trouver(this.classesAnnees, id, "Classe de l'année introuvable.");
    await exigerAnneeOuverte(this.annees.manager, ca.anneeId);
    await avecContrainteFk(() => this.classesAnnees.delete({ id }), "Cette classe de l'année a encore des inscriptions, des créneaux ou un bureau.");
  }

  /** Une nouvelle salle pour la classe de l'année : aucun de ses créneaux ne doit tomber en même temps qu'un créneau
   * d'une autre classe qui occupe déjà cette salle la même année (même jour, mêmes heures, périodes qui se recouvrent). */
  private async exigerSalleLibre(ca: ClasseAnneeEntity, salleId: string): Promise<void> {
    const m = this.dataSource.manager;
    const siens = await m.getRepository(EmploiDuTempsEntity).find({ where: { classeAnneeId: ca.id }, relations: RELATIONS_PERIODE_CRENEAU });
    if (siens.length === 0) return;
    const autres = await m.getRepository(EmploiDuTempsEntity).find({ where: { classeAnnee: { salleId, anneeId: ca.anneeId, id: Not(ca.id) } }, relations: RELATIONS_PERIODE_CRENEAU });
    const periodes = await semestresAnneeParCle(m, [ca.anneeId]);
    for (const a of siens) {
      const pa = periodesDuCreneau(a, periodes);
      const conflit = autres.find(
        (b) => b.jour === a.jour && chevauche(a, b) && validitesSeRecouvrent(a, b) && periodesDuCreneau(b, periodes).some((pb) => pa.some((x) => periodesSeRecouvrent(x, pb))),
      );
      if (conflit) {
        throw new ConflitException(`Cette salle est déjà occupée par la classe ${conflit.classeAnnee.libelle} le ${conflit.jour} de ${conflit.heureDebut} à ${conflit.heureFin}.`);
      }
    }
  }

  // --- UE du catalogue ---
  /** Vue d'une UE, avec les années où elle est ouverte. */
  private async uniteVue(u: UniteEnseignementEntity) {
    const annees = await this.uesAnnees.find({ where: { uniteId: u.id } });
    return { ...u, anneeIds: annees.map((a) => a.anneeId) };
  }

  /** Une UE a UN semestre, qui donne sa filière, son cycle et son niveau ; son parcours est celui du semestre, ou (si le
   * semestre est commun à la filière) un parcours facultatif de la filière. */
  private async uniteCoherente(semestreId: string, parcoursId: string | null | undefined) {
    const semestre = await this.trouver(this.semestres, semestreId, "Semestre introuvable.");
    let parcours = parcoursId === undefined ? semestre.parcoursId : parcoursId;
    if (semestre.parcoursId && parcours !== semestre.parcoursId) {
      throw new InvalideException(`Le semestre ${semestre.code} est propre à un parcours : l'UE est de ce parcours.`);
    }
    if (parcours) await this.exigerParcoursCompatible(parcours, semestre.filiereId, semestre.cycleId);
    parcours ??= null;
    return { semestre, champs: { semestreId: semestre.id, filiereId: semestre.filiereId, cycleId: semestre.cycleId, niveauId: semestre.niveauId, parcoursId: parcours } };
  }

  async creerUnite(dto: CreerUniteDto) {
    const { champs } = await this.uniteCoherente(dto.semestreId, dto.parcoursId);
    await this.exigerLibelleLibre(this.unites, "code", dto.code, {}, null, (n) => `Le code d'UE « ${n} » est déjà pris.`);
    await this.exigerLibelleLibre(this.unites, "nom", dto.nom, { semestreId: dto.semestreId }, null, (n) => `Une UE « ${n} » existe déjà dans ce semestre.`);
    if (dto.anneeId) await this.exigerUeOuvrable(dto.anneeId, champs.semestreId);
    const id = genererId("uni");
    const nbCredits = dto.nbCredits ?? 0;
    await this.enregistrer(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(UniteEnseignementEntity).save(
            m.getRepository(UniteEnseignementEntity).create({ id, code: dto.code, nom: dto.nom, nbCredits, creditsDisponibles: nbCredits, commentaire: dto.commentaire ?? null, actif: dto.actif ?? true, ...champs }),
          );
          if (dto.anneeId) {
            await m.getRepository(UeAnneeEntity).save({ id: genererId("uea"), uniteId: id, anneeId: dto.anneeId, nbCredits, creditsDisponibles: nbCredits, reconduite: false, ajustements: null });
          }
        }),
      "Une UE de même code existe déjà.",
    );
    return this.uniteVue(await this.trouver(this.unites, id, "UE introuvable."));
  }
  async modifierUnite(id: string, dto: ModifierUniteDto) {
    const u = await this.trouver(this.unites, id, "UE introuvable.");
    const { anneeId, ...reste } = sansIndefinis(dto);
    const futurSemestre = reste.semestreId ?? u.semestreId;
    const rattachementChange = futurSemestre !== u.semestreId || (dto.parcoursId !== undefined && dto.parcoursId !== u.parcoursId);
    let champs = {};
    if (rattachementChange) {
      champs = (await this.uniteCoherente(futurSemestre, dto.parcoursId !== undefined ? dto.parcoursId : u.parcoursId)).champs;
      const programmee = await this.creneaux.createQueryBuilder("edt").innerJoin("edt.ue", "ue").where("ue.uniteId = :id", { id }).getExists();
      if (programmee) throw new ConflitException("Les ECUE de cette UE sont déjà dans l'emploi du temps : son semestre et son parcours ne changent plus (seuls son code, son nom et ses crédits le peuvent).");
      for (const ua of await this.uesAnnees.find({ where: { uniteId: id } })) await this.exigerUeOuvrable(ua.anneeId, futurSemestre);
    }
    if (reste.code !== undefined) await this.exigerLibelleLibre(this.unites, "code", reste.code, {}, id, (n) => `Le code d'UE « ${n} » est déjà pris.`);
    if (reste.nom !== undefined || rattachementChange) {
      await this.exigerLibelleLibre(this.unites, "nom", reste.nom ?? u.nom, { semestreId: futurSemestre }, id, (n) => `Une UE « ${n} » existe déjà dans ce semestre.`);
    }
    const { semestreId: _s, parcoursId: _p, nbCredits, ...simples } = reste;
    Object.assign(u, simples, champs);
    if (nbCredits !== undefined) {
      const repartis = await this.creditsRepartis(id);
      if (nbCredits < repartis) throw new InvalideException(`Les ECUE de cette UE totalisent déjà ${repartis} crédits : l'UE ne peut pas en compter moins.`);
      u.nbCredits = nbCredits;
      u.creditsDisponibles = arrondi(nbCredits - repartis);
    }
    await this.enregistrer(() => this.unites.save(u), "Une UE de même code existe déjà.");
    if (anneeId && !(await this.uesAnnees.exists({ where: { uniteId: id, anneeId } }))) await this.creerUeAnnee({ uniteId: id, anneeId });
    return this.uniteVue(u);
  }
  async supprimerUnite(id: string) {
    await this.trouver(this.unites, id, "UE introuvable.");
    if (await this.ues.exists({ where: { uniteId: id } })) throw new ConflitException("Cette UE regroupe encore des ECUE : supprimez-les ou rangez-les d'abord dans une autre UE.");
    for (const o of await this.uesAnnees.find({ where: { uniteId: id } })) await exigerAnneeOuverte(this.annees.manager, o.anneeId);
    await avecContrainteFk(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(UeAnneeEntity).delete({ uniteId: id });
          await m.getRepository(UniteEnseignementEntity).delete({ id });
        }),
      "Cette UE est encore utilisée.",
    );
  }

  /** Une UE ne s'ouvre pour une année que si son semestre y est daté : c'est de ses dates que l'emploi du temps tire
   * ses séances. */
  private async exigerUeOuvrable(anneeId: string, semestreId: string): Promise<void> {
    const annee = await this.trouver(this.annees, anneeId, "Année académique introuvable.");
    await exigerAnneeOuverte(this.annees.manager, anneeId);
    if (!(await this.semestresAnnees.exists({ where: { anneeId, semestreId } }))) {
      const s = await this.semestres.findOne({ where: { id: semestreId } });
      throw new InvalideException(`Le semestre S${s?.numero ?? "?"} n'est pas encore ouvert dans l'année « ${annee.libelle} » : ajoutez-le d'abord à l'année, avec ses dates.`);
    }
  }

  private async creditsRepartis(uniteId: string, m: EntityManager = this.dataSource.manager): Promise<number> {
    const [{ total }] = (await m.query(`SELECT COALESCE(SUM("nbCredits"), 0) AS total FROM "ues" WHERE "uniteId" = $1`, [uniteId])) as { total: string }[];
    return arrondi(Number(total));
  }

  /** Recalcule les crédits encore disponibles de l'UE et de ses ouvertures annuelles après un changement d'ECUE. */
  private async recalculerCredits(m: EntityManager, uniteId: string): Promise<void> {
    const repartis = await this.creditsRepartis(uniteId, m);
    await m.query(`UPDATE "unites_enseignement" SET "creditsDisponibles" = GREATEST(0, "nbCredits" - $2) WHERE "id" = $1`, [uniteId, repartis]);
    await m.query(`UPDATE "ues_annees" SET "creditsDisponibles" = GREATEST(0, "nbCredits" - $2) WHERE "uniteId" = $1`, [uniteId, repartis]);
  }

  // --- UE d'une année ---
  async creerUeAnnee(dto: CreerUeAnneeDto) {
    const u = await this.trouver(this.unites, dto.uniteId, "UE introuvable.");
    await this.exigerUeOuvrable(dto.anneeId, u.semestreId);
    if (await this.uesAnnees.exists({ where: { uniteId: u.id, anneeId: dto.anneeId } })) throw new ConflitException(`L'UE ${u.code} est déjà ouverte pour cette année.`);
    const nbCredits = dto.nbCredits ?? u.nbCredits;
    const repartis = await this.creditsRepartis(u.id);
    return this.enregistrer(
      () =>
        this.uesAnnees.save(
          this.uesAnnees.create({
            id: genererId("uea"),
            uniteId: u.id,
            anneeId: dto.anneeId,
            nbCredits,
            creditsDisponibles: Math.max(0, arrondi(nbCredits - repartis)),
            reconduite: dto.reconduite ?? false,
            ajustements: dto.ajustements ?? null,
          }),
        ),
      "Cette UE est déjà ouverte pour cette année.",
    );
  }
  async modifierUeAnnee(id: string, dto: ModifierUeAnneeDto) {
    const ua = await this.trouver(this.uesAnnees, id, "UE de l'année introuvable.");
    await exigerAnneeOuverte(this.annees.manager, ua.anneeId);
    Object.assign(ua, sansIndefinis(dto));
    if (dto.nbCredits !== undefined) ua.creditsDisponibles = Math.max(0, arrondi(dto.nbCredits - (await this.creditsRepartis(ua.uniteId))));
    return this.uesAnnees.save(ua);
  }
  async supprimerUeAnnee(id: string) {
    const ua = await this.trouver(this.uesAnnees, id, "UE de l'année introuvable.");
    await exigerAnneeOuverte(this.annees.manager, ua.anneeId);
    const programmee = await this.creneaux
      .createQueryBuilder("edt")
      .innerJoin("edt.ue", "ue")
      .innerJoin("edt.classeAnnee", "ca")
      .where("ue.uniteId = :u AND ca.anneeId = :a", { u: ua.uniteId, a: ua.anneeId })
      .getExists();
    if (programmee) throw new ConflitException("Des ECUE de cette UE sont programmés cette année : retirez d'abord leurs créneaux.");
    await this.uesAnnees.delete({ id });
  }

  // --- ECUE (table technique `ues`) ---
  private async exigerCodeLibreDansUnite(uniteId: string, code: string, idExclu: string | null): Promise<void> {
    await this.exigerLibelleLibre(this.ues, "code", code, { uniteId }, idExclu, (n) => `Cette UE a déjà un ECUE de code « ${n} ».`);
  }

  /** Les crédits des ECUE d'une UE ne dépassent pas ceux de l'UE. */
  private async exigerCreditsDisponibles(uniteId: string, credits: number, idExclu: string | null): Promise<void> {
    if (credits === 0) return;
    const unite = await this.trouver(this.unites, uniteId, "UE introuvable.");
    const actuel = idExclu ? Number((await this.ues.findOne({ where: { id: idExclu, uniteId } }))?.nbCredits ?? 0) : 0;
    const autres = arrondi((await this.creditsRepartis(uniteId)) - actuel);
    if (autres + credits > unite.nbCredits) {
      throw new InvalideException(`L'UE ${unite.code} compte ${unite.nbCredits} crédits, dont ${arrondi(unite.nbCredits - autres)} encore disponibles : l'ECUE ne peut pas en avoir ${credits}.`);
    }
  }

  async creerUe(dto: CreerUeDto) {
    await this.trouver(this.unites, dto.uniteId, "UE introuvable.");
    if (dto.titulaireId) await this.exigerEnseignant(dto.titulaireId);
    await this.exigerCodeLibreDansUnite(dto.uniteId, dto.code, null);
    await this.exigerCreditsDisponibles(dto.uniteId, dto.nbCredits ?? 0, null);
    const id = genererId("ue");
    await this.enregistrer(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(UeEntity).save(
            m.getRepository(UeEntity).create({
              id,
              nom: dto.nom,
              code: dto.code,
              volumeHoraire: dto.volumeHoraire,
              uniteId: dto.uniteId,
              titulaireId: dto.titulaireId ?? null,
              nbCredits: dto.nbCredits ?? 0,
              coef: dto.coef ?? 1,
              notePlancher: dto.notePlancher ?? null,
              commentaire: dto.commentaire ?? null,
              actif: dto.actif ?? true,
            }),
          );
          await this.recalculerCredits(m, dto.uniteId);
        }),
      "Cette UE a déjà un ECUE de même code.",
    );
    return this.trouver(this.ues, id, "ECUE introuvable.");
  }
  async modifierUe(id: string, dto: ModifierUeDto) {
    const e = await this.trouver(this.ues, id, "ECUE introuvable.");
    const ancienneUnite = e.uniteId;
    if (dto.uniteId !== undefined && dto.uniteId !== e.uniteId) {
      const nouvelle = await this.trouver(this.unites, dto.uniteId, "UE introuvable.");
      const actuelle = await this.trouver(this.unites, e.uniteId, "UE introuvable.");
      const memePeriode = nouvelle.semestreId === actuelle.semestreId && nouvelle.parcoursId === actuelle.parcoursId;
      if (!memePeriode && (await this.creneaux.exists({ where: { ueId: id } }))) {
        throw new ConflitException("Cet ECUE est déjà dans l'emploi du temps : il ne change que pour une UE du même semestre et du même parcours.");
      }
    }
    if (dto.titulaireId) await this.exigerEnseignant(dto.titulaireId);
    const uniteId = dto.uniteId ?? e.uniteId;
    if (dto.code !== undefined || uniteId !== e.uniteId) await this.exigerCodeLibreDansUnite(uniteId, dto.code ?? e.code, id);
    const credits = dto.nbCredits ?? e.nbCredits;
    if (dto.nbCredits !== undefined || uniteId !== e.uniteId) await this.exigerCreditsDisponibles(uniteId, credits, uniteId === e.uniteId ? id : null);
    const { titulaireId: _t, ...reste } = sansIndefinis(dto);
    Object.assign(e, reste);
    if (dto.titulaireId !== undefined) e.titulaireId = dto.titulaireId || null;
    e.uniteId = uniteId;
    await this.enregistrer(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(UeEntity).save(e);
          await this.recalculerCredits(m, uniteId);
          if (ancienneUnite !== uniteId) await this.recalculerCredits(m, ancienneUnite);
        }),
      "Cette UE a déjà un ECUE de même code.",
    );
    return this.trouver(this.ues, id, "ECUE introuvable.");
  }
  async supprimerUe(id: string) {
    const e = await this.trouver(this.ues, id, "ECUE introuvable.");
    await avecContrainteFk(
      () =>
        this.dataSource.transaction(async (m) => {
          await m.getRepository(UeEntity).delete({ id });
          await this.recalculerCredits(m, e.uniteId);
        }),
      "Cet ECUE est encore programmé dans l'emploi du temps : retirez d'abord ses créneaux.",
    );
  }

  /** Le titulaire d'un ECUE est forcément un compte enseignant - jamais un étudiant ni un administratif. */
  private async exigerEnseignant(id: string): Promise<void> {
    if (!(await this.enseignants.exists({ where: { id } }))) throw new InvalideException("Le titulaire choisi n'est pas un enseignant de l'établissement.");
  }

  // --- Salles (division de la scolarité) ---
  async creerSalle(dto: CreerSalleDto) {
    const code = dto.code ?? dto.nom.toUpperCase();
    await this.exigerLibelleLibre(this.salles, "nom", dto.nom, {}, null, (n) => `Une salle « ${n} » existe déjà.`);
    await this.exigerLibelleLibre(this.salles, "code", code, {}, null, (n) => `Le code de salle « ${n} » est déjà pris.`);
    return this.enregistrer(
      () => this.salles.save(this.salles.create({ id: genererId("sal"), code, nom: dto.nom, capacite: dto.capacite, commentaire: dto.commentaire ?? null, actif: dto.actif ?? true })),
      "Cette salle existe déjà (même code).",
    );
  }
  async modifierSalle(id: string, dto: ModifierSalleDto) {
    const s = await this.trouver(this.salles, id, "Salle introuvable.");
    if (dto.nom !== undefined) await this.exigerLibelleLibre(this.salles, "nom", dto.nom, {}, id, (n) => `Une salle « ${n} » existe déjà.`);
    if (dto.code !== undefined) await this.exigerLibelleLibre(this.salles, "code", dto.code, {}, id, (n) => `Le code de salle « ${n} » est déjà pris.`);
    Object.assign(s, sansIndefinis(dto));
    return this.enregistrer(() => this.salles.save(s), "Cette salle existe déjà (même code).");
  }
  async supprimerSalle(id: string) {
    await this.trouver(this.salles, id, "Salle introuvable.");
    // La base rendrait la classe de l'année itinérante (SET NULL) : on préfère que la scolarité choisisse sa nouvelle salle.
    if (await this.classesAnnees.exists({ where: { salleId: id } })) {
      throw new ConflitException("Cette salle est encore la salle d'une classe pour une année : attribuez d'abord une autre salle à cette classe.");
    }
    await avecContrainteFk(() => this.salles.delete({ id }), "Cette salle est encore utilisée.");
  }

  // --- Années académiques et leurs semestres datés ---
  // Libellé unique, fin après le début, jamais deux années qui se chevauchent. Une seule année en cours. Les semestres
  // d'une année tiennent dans ses dates, n'y figurent qu'une fois, et pour un même niveau (même filière, même cycle,
  // même parcours) le semestre impair finit avant le début du pair. Contrôles faits sous verrou.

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
      const repo = m.getRepository(AnneeAcademiqueEntity);
      const jour = aujourdhui();
      const enCours = dto.enCours ?? (dto.dateDebut <= jour && jour <= dto.dateFin && !(await repo.exists({ where: { enCours: true } })));
      const annee = { id: genererId("ann"), libelle: dto.libelle, dateDebut: dto.dateDebut, dateFin: dto.dateFin, enCours, reconductible: dto.reconductible ?? false };
      await this.exigerAnneeCompatible(m, annee);
      const demandes = await this.developperSemestres(m, dto.semestres ?? []);
      await this.exigerSemestresAnneeCoherents(m, annee, demandes);
      if (enCours) await repo.update({ enCours: true }, { enCours: false });
      const creee = await repo.save(repo.create(annee));
      const repoSa = m.getRepository(SemestreAnneeEntity);
      if (demandes.length) await repoSa.save(demandes.map((s) => repoSa.create({ id: genererId("sma"), anneeId: creee.id, semestreId: s.semestreId, dateDebut: s.dateDebut, dateFin: s.dateFin, ouvert: true })));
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
      if (dto.enCours === true) await repo.update({ enCours: true, id: Not(id) }, { enCours: false });
      Object.assign(a, changements);
      return this.anneeVue(m, await repo.save(a));
    });
  }
  async supprimerAnnee(id: string) {
    await this.trouver(this.annees, id, "Année académique introuvable.");
    await exigerAnneeOuverte(this.annees.manager, id);
    if (await this.uesAnnees.exists({ where: { anneeId: id } })) throw new ConflitException("Cette année académique a encore des UE ouvertes : retirez-les d'abord.");
    if (await this.classesAnnees.exists({ where: { anneeId: id } })) throw new ConflitException("Cette année académique a encore des classes ouvertes : retirez-les d'abord.");
    // Ses semestres datés partent avec elle.
    await avecContrainteFk(() => this.annees.delete({ id }), "Cette année académique est encore référencée.");
  }

  /**
   * Remplace chaque demande par numéro (`numero`) par une demande par semestre, pour chaque semestre du catalogue qui a
   * ce numéro. Un numéro qu'aucun semestre n'a est refusé.
   */
  private async developperSemestres(m: EntityManager, demandes: SemestreAnneeDto[], dejaDansLAnnee: string[] = []): Promise<{ semestreId: string; dateDebut: string; dateFin: string }[]> {
    const resultat: { semestreId: string; dateDebut: string; dateFin: string }[] = [];
    for (const d of demandes) {
      if (d.semestreId) {
        resultat.push({ semestreId: d.semestreId, dateDebut: d.dateDebut, dateFin: d.dateFin });
        continue;
      }
      const semestres = await m.getRepository(SemestreEntity).find({ where: { numero: d.numero } });
      if (semestres.length === 0) throw new IntrouvableException(`Aucun semestre S${d.numero} n'existe dans le catalogue.`);
      for (const s of semestres) if (!dejaDansLAnnee.includes(s.id)) resultat.push({ semestreId: s.id, dateDebut: d.dateDebut, dateFin: d.dateFin });
    }
    return resultat;
  }

  /**
   * Ajoute à une année un semestre du catalogue (`semestreId`), avec ses dates, et renvoie le semestre daté créé.
   * Avec `numero` à la place de `semestreId`, ajoute tous les semestres de ce numéro qui ne sont pas encore dans
   * l'année, et renvoie la liste des semestres datés créés.
   */
  async ajouterSemestreAnnee(anneeId: string, dto: SemestreAnneeDto) {
    this.exigerOrdreDates(dto.dateDebut, dto.dateFin);
    return this.sousVerrou("annees", async (m) => {
      const annee = await m.getRepository(AnneeAcademiqueEntity).findOne({ where: { id: anneeId } });
      if (!annee) throw new IntrouvableException("Année académique introuvable.");
      await exigerAnneeOuverte(m, anneeId);
      const repo = m.getRepository(SemestreAnneeEntity);
      const existants = await repo.find({ where: { anneeId } });
      if (dto.semestreId) {
        const doublon = existants.find((e) => e.semestreId === dto.semestreId);
        if (doublon) {
          const s = (await catalogueSemestres(m)).get(dto.semestreId);
          throw new ConflitException(`Le semestre S${s?.numero ?? "?"} (${s?.code ?? "?"}) figure déjà dans l'année « ${annee.libelle} ».`);
        }
      }
      const demandes = await this.developperSemestres(m, [dto], existants.map((e) => e.semestreId));
      if (demandes.length === 0) throw new ConflitException(`Tous les semestres S${dto.numero} figurent déjà dans l'année « ${annee.libelle} ».`);
      await this.exigerSemestresAnneeCoherents(m, annee, [...existants, ...demandes]);
      const crees = await repo.save(demandes.map((d) => repo.create({ id: genererId("sma"), anneeId, semestreId: d.semestreId, dateDebut: d.dateDebut, dateFin: d.dateFin, ouvert: true })));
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
    if (await this.uesAnnees.exists({ where: { anneeId: s.anneeId, unite: { semestreId: s.semestreId } } })) {
      const numero = (await this.semestres.findOne({ where: { id: s.semestreId } }))?.numero;
      throw new ConflitException(`Des UE ouvertes cette année se déroulent au semestre S${numero ?? "?"} : retirez-les de l'année d'abord.`);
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
      return { ...s, numero: c.numero, groupe: groupeDuSemestre(c) };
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
