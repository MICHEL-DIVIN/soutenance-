import { AvisPushService } from "../../push/avis-push.service.js";
import { mandatActif as mandatActifDossier } from "../../dossier/mandat.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { FicheDeCoursEntity } from "../entities/fiche-de-cours.entity.js";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { ContenuNotionnelEntity } from "../../planification/entities/contenu-notionnel.entity.js";
import { UeEntity } from "../../planification/entities/ue.entity.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";
import { EmploiDuTempsEntity } from "../../planification/entities/emploi-du-temps.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { BureauDeClasseEntity } from "../../dossier/entities/bureau-de-classe.entity.js";
import { InscriptionsService } from "../../dossier/services/inscriptions.service.js";
import { genererId } from "../../common/util/id-generator.js";
import { aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { InterditException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { empreinteSignature, erreurSignature, referenceSignature, signatureNettoyee, type SignatureManuscrite } from "../signature.js";
import { anneeCourante, nomComplet } from "../../planification/regles.js";
import { DELAI_REDACTION_FICHE_JOURS, NB_MAX_SOUMISSIONS_FICHE, redactionFicheOuverte } from "../../pointage/regles.js";
import { RELATIONS_SEANCE_VUE, SeanceVueService } from "../../planification/services/seance-vue.service.js";
import type { SoumettreFicheDto } from "../dto/fiche.dto.js";
import { CONSIGNE_MODELE, CONSIGNE_MODELE_DIVISION, cibleAvecContexte, cibleUnique, decrire, donneesPourModele, repondre, validerReponseModele, type DetailModele, type LigneAssistant, type ReponseAssistant } from "../assistant.js";
import { ModeleLangageService } from "../modele-langage.service.js";
import { CONSIGNE_SUGGESTION, suggererParMotsCles, validerSuggestionModele } from "../suggestion.js";
import {
  CONDITION_SIGNATAIRE_SQL,
  composerContenuTraite,
  contenusCites,
  contenusDecoupes,
  contenusTraites as traitesDuProgramme,
  feuilles,
  ordonnerEnArbre,
  dureeHeures,
  enseignantSignataire,
  tauxContenus,
  tauxHoraire,
  texteLibre,
} from "../contenus.js";

/** Un contenu notionnel est traité (une fiche signée le cite) ou ne l'est pas encore. */
export type StatutProgression = "non_commence" | "termine";
export type ContenuProgression = {
  id: string;
  /** Contenu dont celui-ci est un sous-contenu ; `null` au premier niveau. */
  contenuParentId: string | null;
  /** Profondeur dans le programme (0 au premier niveau). */
  niveau: number;
  /** Vrai si le contenu a des sous-contenus : il est traité quand tous le sont, il ne se coche pas. */
  decoupe: boolean;
  titre: string;
  objectifPedagogique: string;
  ordre: number;
  statut: StatutProgression;
  traite: boolean;
  /** Fiches signées qui citent ce contenu. */
  fiches: { id: string; date: string; classe: string }[];
};

/** Relations qu'une `FicheDeCoursEntity` doit porter avant `versFichesVues` (le rédacteur et les contenus sont lus à
 * part, par colonnes : voir `redacteursDe` et `contenusParEcue`). */
const RELATIONS_FICHE_VUE = { seance: RELATIONS_SEANCE_VUE } as const;

type Redacteur = { id: string; nom: string; role: string; mandatId: string };

const arrondi1 = (n: number) => Math.round(n * 10) / 10;

@Injectable()
export class SuiviService {
  constructor(
    @InjectRepository(FicheDeCoursEntity) private readonly fiches: Repository<FicheDeCoursEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    private readonly inscriptions: InscriptionsService,
    private readonly seanceVues: SeanceVueService,
    private readonly avis: AvisPushService,
    private readonly modele: ModeleLangageService,
  ) {}

  // Dépôts lus par le gestionnaire d'entités : le service est aussi fourni par RestitutionModule, qui n'a pas à les
  // déclarer (les entités sont chargées par autoLoadEntities).
  private get contenus(): Repository<ContenuNotionnelEntity> {
    return this.fiches.manager.getRepository(ContenuNotionnelEntity);
  }
  private get etudiants(): Repository<EtudiantEntity> {
    return this.fiches.manager.getRepository(EtudiantEntity);
  }

  private async anneeCouranteId(): Promise<string | null> {
    const annees = await this.annees.find();
    return anneeCourante(annees, dateDuJour())?.id ?? null;
  }

  private async chargerSeance(id: string): Promise<SeanceEntity> {
    const seance = await this.seances.findOne({ where: { id }, relations: { emploiDuTemps: true } });
    if (!seance) throw new IntrouvableException("Séance introuvable.");
    return seance;
  }

  /**
   * Le mandat en exercice (délégué ou sous-délégué) de l'étudiant dans cette classe de l'année, ou `null`.
   * « En exercice » = l'élection la plus récente pour (classe de l'année, rôle) ; l'élu est l'étudiant du mandat
   * (bureaux_de_classe.etudiantId).
   */
  async mandatActif(etudiantId: string, classeAnneeId: string): Promise<string | null> {
    return (await mandatActifDossier(this.fiches.manager, etudiantId, classeAnneeId))?.id ?? null;
  }

  /** Le mandat au titre duquel l'étudiant rédige la fiche de cette séance (année courante, classe de la séance) ;
   * lève 403 s'il n'en a pas. */
  private async exigerMandatPour(etudiantId: string, seance: SeanceEntity): Promise<string> {
    const anneeId = await this.anneeCouranteId();
    if (!anneeId) throw new InterditException("Aucune année académique en cours.");
    const classeActuelle = await this.inscriptions.classeActuelle(etudiantId, anneeId);
    if (classeActuelle !== seance.emploiDuTemps.classeAnneeId) throw new InterditException();
    const mandatId = await this.mandatActif(etudiantId, seance.emploiDuTemps.classeAnneeId);
    if (!mandatId) throw new InterditException();
    return mandatId;
  }

  /** Rédacteurs (l'étudiant élu derrière chaque mandat), par id de mandat. */
  private async redacteursDe(mandatIds: string[]): Promise<Map<string, Redacteur>> {
    const ids = [...new Set(mandatIds)];
    if (ids.length === 0) return new Map();
    const lignes = await this.fiches.manager
      .createQueryBuilder()
      .from(BureauDeClasseEntity, "b")
      .where(`"b"."id" IN (:...ids)`, { ids })
      .select(`"b"."id"`, "mandatId")
      .addSelect(`"b"."role"`, "role")
      .addSelect(`"b"."etudiantId"`, "etudiantId")
      .getRawMany<{ mandatId: string; role: string; etudiantId: string }>();
    // Noms chiffrés en base : lus par le dépôt (transformateur), jamais en SQL brut.
    const etudiants = lignes.length ? await this.etudiants.find({ where: { id: In([...new Set(lignes.map((l) => l.etudiantId))]) } }) : [];
    const parId = new Map(etudiants.map((e) => [e.id, e]));
    return new Map(
      lignes.map((l) => {
        const e = parId.get(l.etudiantId);
        return [l.mandatId, { id: l.etudiantId, nom: e ? nomComplet(e) : "-", role: l.role, mandatId: l.mandatId }];
      }),
    );
  }

  /** Contenus notionnels des ECUE, dans l'ordre du programme (chaque contenu suivi de ses sous-contenus). */
  private async contenusParEcue(ecueIds: string[]): Promise<Map<string, (ContenuNotionnelEntity & { niveau: number })[]>> {
    const ids = [...new Set(ecueIds)];
    const tous = ids.length ? await this.contenus.find({ where: { ecueId: In(ids) }, order: { ordre: "ASC", titre: "ASC" } }) : [];
    const parEcue = new Map<string, ContenuNotionnelEntity[]>(ids.map((id) => [id, []]));
    for (const c of tous) parEcue.get(c.ecueId)!.push(c);
    return new Map([...parEcue].map(([id, liste]) => [id, ordonnerEnArbre(liste)]));
  }

  /** Numéro du semestre (1 à 10) de chaque ECUE, lu dans le semestre de son UE. */
  private async semestresLmd(ecueIds: string[]): Promise<Map<string, number | null>> {
    const ids = [...new Set(ecueIds)];
    if (ids.length === 0) return new Map();
    const lignes: { ueId: string; numero: number }[] = await this.ues.manager.query(
      `SELECT ue."id" AS "ueId", s."numero" AS "numero"
         FROM "ues" ue
         JOIN "unites_enseignement" u ON u."id" = ue."uniteId"
         JOIN "semestres" s ON s."id" = u."semestreId"
        WHERE ue."id" = ANY($1)`,
      [ids],
    );
    return new Map(lignes.map((l) => [l.ueId, l.numero === null || l.numero === undefined ? null : Number(l.numero)]));
  }

  private async vueEcue(ue: UeEntity) {
    const semestre = (await this.semestresLmd([ue.id])).get(ue.id) ?? null;
    return { id: ue.id, code: ue.code, nom: ue.nom, volumeHoraire: ue.volumeHoraire, semestreLmd: semestre };
  }

  /** Vues des fiches (chargées avec `RELATIONS_FICHE_VUE`), en lot. */
  private async versFichesVues(fiches: FicheDeCoursEntity[]) {
    if (fiches.length === 0) return [];
    const [seances, redacteurs, contenus] = await Promise.all([
      this.seanceVues.construire(fiches.map((f) => f.seance)),
      this.redacteursDe(fiches.map((f) => f.redacteurId)),
      this.contenusParEcue(fiches.map((f) => f.seance.emploiDuTemps.ueId)),
    ]);
    const seanceVue = new Map(seances.map((s) => [s.id, s]));
    return fiches.map((fiche) => {
      const duProgramme = contenus.get(fiche.seance.emploiDuTemps.ueId) ?? [];
      const cites = contenusCites(fiche.contenuTraite, duProgramme);
      const enseignant = fiche.seance.emploiDuTemps.enseignant;
      return {
        id: fiche.id,
        seance: seanceVue.get(fiche.seance.id)!,
        redacteur: redacteurs.get(fiche.redacteurId) ?? { id: "", nom: "-", role: "", mandatId: fiche.redacteurId },
        /** L'enseignant qui a fait la séance, seul à pouvoir signer (déduit, jamais stocké). */
        signataire: { id: enseignantSignataire(fiche.seance), nom: enseignant ? nomComplet(enseignant) : "-" },
        contenuTraite: fiche.contenuTraite,
        /** Le texte libre seul, sans les lignes « • titre » : pour rouvrir le formulaire. */
        texteLibre: texteLibre(fiche.contenuTraite, duProgramme),
        remarques: fiche.remarques,
        dateSaisie: fiche.dateSaisie.toISOString(),
        dateSignature: fiche.dateSignature ? fiche.dateSignature.toISOString() : null,
        statutSignature: fiche.statutSignature,
        motifContestation: fiche.motifContestation,
        contenuIds: cites.map((c) => c.id),
        contenus: cites.map((c) => ({ id: c.id, titre: c.titre })),
        signature: fiche.signature ?? null,
        referenceSignature: fiche.empreinteSignature ? referenceSignature(fiche.empreinteSignature) : null,
        soumissionsRestantes: Math.max(0, NB_MAX_SOUMISSIONS_FICHE - fiche.nbSoumissions),
      };
    });
  }

  private async versFicheVue(fiche: FicheDeCoursEntity) {
    return (await this.versFichesVues([fiche]))[0];
  }

  private async rechargerVue(ficheId: string) {
    return this.versFicheVue((await this.fiches.findOne({ where: { id: ficheId }, relations: RELATIONS_FICHE_VUE }))!);
  }

  // --- CU2 ---
  async delegueSeances(etudiantId: string) {
    const anneeId = await this.anneeCouranteId();
    if (!anneeId) return [];
    const classeAnneeId = await this.inscriptions.classeActuelle(etudiantId, anneeId);
    if (!classeAnneeId || !(await this.mandatActif(etudiantId, classeAnneeId))) return [];

    const ids = await this.seances
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("edt.classeAnneeId = :classeAnneeId", { classeAnneeId })
      .andWhere("s.statut IN (:...statuts)", { statuts: ["effectuee", "en_cours"] })
      .select("s.id", "id")
      .getRawMany<{ id: string }>();
    if (ids.length === 0) return [];
    const seances = await this.seances.find({ where: { id: In(ids.map((r) => r.id)) }, relations: RELATIONS_SEANCE_VUE });
    seances.sort((a, b) => b.date.localeCompare(a.date));
    // Une séance sans fiche dont le délai de rédaction est passé n'est plus proposée au délégué.
    const jour = dateDuJour();
    return (await this.seanceVues.construire(seances)).filter((s) => s.fiche || redactionFicheOuverte(s.date, jour));
  }

  async ficheDeSeance(seanceId: string) {
    const fiche = await this.fiches.findOne({ where: { seanceId }, relations: RELATIONS_FICHE_VUE });
    return fiche ? this.versFicheVue(fiche) : null;
  }

  async soumettreFiche(seanceId: string, etudiantId: string, dto: SoumettreFicheDto) {
    const seance = await this.chargerSeance(seanceId);
    const mandatId = await this.exigerMandatPour(etudiantId, seance);
    if (seance.statut !== "effectuee" && seance.statut !== "en_cours") {
      throw new InvalideException("La fiche ne peut être rédigée qu'une fois la séance commencée.");
    }

    // La fiche doit contenir au moins un contenu coché ou un texte libre (un ECUE peut ne pas avoir encore de
    // contenus saisis). Chaque contenu coché devient une ligne
    // « • titre » en tête du contenu traité : c'est elle qui compte dans l'avancement une fois la fiche signée.
    const contenuIds = [...new Set(dto.contenuIds ?? [])];
    if (!dto.contenuTraite.trim() && contenuIds.length === 0) {
      throw new InvalideException("Cochez les contenus traités ou décrivez le contenu réellement traité pendant la séance.");
    }
    const coches = contenuIds.length ? await this.contenus.find({ where: { id: In(contenuIds) }, order: { ordre: "ASC", titre: "ASC" } }) : [];
    if (coches.length !== contenuIds.length) throw new InvalideException("Un ou plusieurs contenus notionnels sont introuvables.");
    if (coches.some((c) => c.ecueId !== seance.emploiDuTemps.ueId)) {
      throw new InvalideException("Les contenus notionnels cochés doivent appartenir à l'ECUE de la séance.");
    }
    if (coches.length) {
      // Un contenu découpé est traité quand tous ses sous-contenus le sont : ce sont eux que l'on coche.
      const decoupes = contenusDecoupes(await this.contenus.find({ where: { ecueId: seance.emploiDuTemps.ueId }, select: { id: true, contenuParentId: true } }));
      if (coches.some((c) => decoupes.has(c.id))) {
        throw new InvalideException("Un contenu découpé en sous-contenus ne se coche pas : cochez ses sous-contenus traités.");
      }
    }

    let fiche = await this.fiches.findOne({ where: { seanceId } });
    if (fiche?.statutSignature === "signe") {
      throw new InvalideException("Cette fiche est déjà signée, elle n'est plus modifiable.");
    }
    // Une fiche contestée reste corrigeable après le délai : la correction répond à une demande de l'enseignant.
    if (fiche?.statutSignature !== "conteste" && !redactionFicheOuverte(seance.date, dateDuJour())) {
      throw new InvalideException(`Le délai de ${DELAI_REDACTION_FICHE_JOURS} jours après la séance pour rédiger cette fiche est dépassé.`);
    }
    if (fiche && fiche.nbSoumissions >= NB_MAX_SOUMISSIONS_FICHE) {
      throw new InvalideException(`Cette fiche a déjà été soumise ${NB_MAX_SOUMISSIONS_FICHE} fois : elle n'est plus modifiable, l'enseignant doit la signer.`);
    }

    if (!fiche) fiche = this.fiches.create({ id: genererId("fic"), seanceId, dateSaisie: new Date() });
    fiche.redacteurId = mandatId;
    fiche.contenuTraite = composerContenuTraite(
      coches.map((c) => c.titre),
      dto.contenuTraite,
    );
    fiche.remarques = dto.remarques;
    fiche.statutSignature = "en_attente"; // toute (re)soumission relance le circuit de signature
    fiche.nbSoumissions = (fiche.nbSoumissions ?? 0) + 1;
    fiche.motifContestation = null;
    fiche.signature = null;
    fiche.empreinteSignature = null;
    fiche.dateSignature = null;
    // L'index unique sur la séance tranche entre deux soumissions simultanées (délégué et sous-délégué) : la
    // seconde reçoit un 409 au lieu de créer une deuxième fiche pour la même séance.
    const aSauver = fiche;
    const sauvegardee = await avecContrainteFk(() => this.fiches.save(aSauver), "Une fiche vient d'être soumise pour cette séance : rechargez-la avant de la modifier.");
    void this.avis.ficheASigner(sauvegardee.id);
    return this.rechargerVue(sauvegardee.id);
  }

  /**
   * CU2 - Contenus notionnels proposés au délégué d'après le texte libre de sa fiche (cases pré-cochées, à vérifier).
   * Réservé au délégué ou sous-délégué de la classe de la séance. Le modèle de langage choisit parmi les contenus de
   * l'ECUE ; sans modèle (ou s'il ne répond pas), rapprochement par mots-clés.
   */
  async suggererContenus(seanceId: string, etudiantId: string, texte: string): Promise<{ contenuIds: string[]; source: "modele" | "calcul" }> {
    const seance = await this.chargerSeance(seanceId);
    await this.exigerMandatPour(etudiantId, seance);
    const programme = (await this.contenusParEcue([seance.emploiDuTemps.ueId])).get(seance.emploiDuTemps.ueId) ?? [];
    // Seuls les contenus sans sous-contenus se cochent : ce sont les seuls proposés.
    const contenus = feuilles(programme).map((c) => ({ id: c.id, titre: c.titre, objectifPedagogique: c.objectifPedagogique }));
    if (!texte.trim() || contenus.length === 0) return { contenuIds: [], source: "calcul" };
    if (this.modele.disponible) {
      const ids = validerSuggestionModele(await this.modele.generer(CONSIGNE_SUGGESTION, JSON.stringify({ texte: texte.trim(), contenus })), contenus);
      if (ids) return { contenuIds: ids, source: "modele" };
    }
    return { contenuIds: suggererParMotsCles(texte, contenus), source: "calcul" };
  }

  // --- CU3 ---
  /** Fiches des séances que l'enseignant a faites (remplaçant, sinon enseignant du créneau). */
  async fichesASigner(enseignantId: string, statut?: "en_attente" | "signe" | "conteste" | "toutes") {
    const qb = this.fiches
      .createQueryBuilder("f")
      .innerJoin("f.seance", "s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where(CONDITION_SIGNATAIRE_SQL, { enseignantId })
      .select("f.id", "id");
    if (statut && statut !== "toutes") qb.andWhere("f.statutSignature = :statut", { statut });
    const ids = (await qb.getRawMany<{ id: string }>()).map((r) => r.id);
    if (ids.length === 0) return [];
    const fiches = await this.fiches.find({ where: { id: In(ids) }, relations: RELATIONS_FICHE_VUE });
    const vues = await this.versFichesVues(fiches);
    return vues.sort((a, b) => (a.statutSignature === "en_attente" ? -1 : 0) - (b.statutSignature === "en_attente" ? -1 : 0) || b.seance.date.localeCompare(a.seance.date));
  }

  private async chargerFichePourEnseignant(ficheId: string, enseignantId: string): Promise<FicheDeCoursEntity> {
    const fiche = await this.fiches.findOne({ where: { id: ficheId }, relations: RELATIONS_FICHE_VUE });
    if (!fiche) throw new IntrouvableException("Fiche introuvable.");
    if (enseignantSignataire(fiche.seance) !== enseignantId) throw new InterditException("Seul l'enseignant qui a fait la séance signe sa fiche.");
    return fiche;
  }

  async signer(ficheId: string, enseignantId: string, signatureBrute: SignatureManuscrite) {
    const fiche = await this.chargerFichePourEnseignant(ficheId, enseignantId);
    if (fiche.statutSignature === "signe") throw new InvalideException("Cette fiche est déjà signée.");

    const erreur = erreurSignature(signatureBrute);
    if (erreur) throw new InvalideException(erreur);

    const signature = signatureNettoyee(signatureBrute);
    const dateSignature = new Date();
    fiche.signature = signature;
    fiche.empreinteSignature = empreinteSignature(
      { id: fiche.id, seanceId: fiche.seanceId, redacteurId: fiche.redacteurId, signataireId: enseignantId, contenuTraite: fiche.contenuTraite, remarques: fiche.remarques },
      signature,
      dateSignature.toISOString(),
    );
    fiche.dateSignature = dateSignature;
    fiche.statutSignature = "signe";
    fiche.motifContestation = null;
    await this.fiches.save(fiche);
    return this.versFicheVue(fiche);
  }

  async contester(ficheId: string, enseignantId: string, motif: string) {
    const fiche = await this.chargerFichePourEnseignant(ficheId, enseignantId);
    if (fiche.statutSignature !== "en_attente") throw new InvalideException("Seule une fiche en attente de signature peut être contestée.");
    if (fiche.nbSoumissions >= NB_MAX_SOUMISSIONS_FICHE) {
      throw new InvalideException(`Cette fiche a déjà été soumise ${NB_MAX_SOUMISSIONS_FICHE} fois : elle ne peut plus être contestée, il reste à la signer.`);
    }

    fiche.statutSignature = "conteste";
    fiche.motifContestation = motif;
    await this.fiches.save(fiche);
    void this.avis.ficheContestee(fiche.id);
    return this.versFicheVue(fiche);
  }

  // --- CU21 : ECUE assurés par l'enseignant (titulaire, ou enseignant d'un créneau de cet ECUE) ---
  private async uesEnseignees(enseignantId: string): Promise<UeEntity[]> {
    const titulaire = await this.ues.find({ where: { titulaireId: enseignantId } });
    const depuisSeances = await this.seances
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("edt.enseignantId = :id", { id: enseignantId })
      .select("DISTINCT edt.ueId", "ueId")
      .getRawMany<{ ueId: string }>();
    const ids = new Set([...titulaire.map((u) => u.id), ...depuisSeances.map((r) => r.ueId)]);
    if (ids.size === 0) return [];
    return this.ues.find({ where: { id: In([...ids]) } });
  }

  async mesUEs(enseignantId: string) {
    const ues = await this.uesEnseignees(enseignantId);
    if (ues.length === 0) return [];
    const [creneaux, semestres] = await Promise.all([
      this.creneaux.find({ where: { ueId: In(ues.map((u) => u.id)), statut: "publie" }, relations: { classeAnnee: true } }),
      this.semestresLmd(ues.map((u) => u.id)),
    ]);
    const classesParUe = new Map<string, Map<string, string>>();
    for (const c of creneaux) {
      if (!classesParUe.has(c.ueId)) classesParUe.set(c.ueId, new Map());
      classesParUe.get(c.ueId)!.set(c.classeAnnee.classeId, c.classeAnnee.libelle);
    }
    return ues.map((ue) => ({
      ue: { id: ue.id, code: ue.code, nom: ue.nom, volumeHoraire: ue.volumeHoraire, semestreLmd: semestres.get(ue.id) ?? null },
      titulaire: ue.titulaireId === enseignantId,
      classes: [...(classesParUe.get(ue.id)?.entries() ?? [])].map(([id, nom]) => ({ id, nom })),
    }));
  }

  // --- CU21, CU23 : avancement d'un ECUE (ECUE.avancement()), dérivé des seules fiches signées, jamais saisi ---
  /**
   * Avancement horaire (`taux`) = heures des séances dont la fiche est signée / volume horaire (plafonné à 100 %).
   * Un contenu notionnel sans sous-contenus est traité si une fiche signée de l'ECUE (dans le périmètre) contient sa
   * ligne « • titre » ; un contenu découpé l'est quand tous ses sous-contenus le sont. La part des contenus traités
   * (`tauxContenus`) se calcule sur les contenus sans sous-contenus.
   */
  private async calculerProgression(ueId: string, perimetre: { classeIds?: string[]; classeAnneeIds?: string[]; du?: string; au?: string }) {
    const ue = await this.ues.findOne({ where: { id: ueId } });
    if (!ue) throw new IntrouvableException("ECUE introuvable.");

    const qb = this.seances
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.emploiDuTemps", "edt")
      .leftJoinAndSelect("edt.classeAnnee", "ca")
      .where("edt.ueId = :ueId", { ueId })
      .andWhere("edt.statut = 'publie'");
    if (perimetre.classeIds?.length) qb.andWhere('ca."classeId" IN (:...classeIds)', { classeIds: perimetre.classeIds });
    if (perimetre.classeAnneeIds?.length) qb.andWhere("edt.classeAnneeId IN (:...classeAnneeIds)", { classeAnneeIds: perimetre.classeAnneeIds });
    if (perimetre.du) qb.andWhere("s.date >= :du", { du: perimetre.du });
    if (perimetre.au) qb.andWhere("s.date <= :au", { au: perimetre.au });
    const seancesDuPerimetre = await qb.getMany();
    const seanceParId = new Map(seancesDuPerimetre.map((s) => [s.id, s]));

    const effectuees = seancesDuPerimetre.filter((s) => s.statut === "effectuee");
    const idsSeances = seancesDuPerimetre.map((s) => s.id);
    const fiches = idsSeances.length ? await this.fiches.find({ where: { seanceId: In(idsSeances) } }) : [];
    const signees = fiches.filter((f) => f.statutSignature === "signe");
    const heuresSignees = signees.reduce((t, f) => t + (seanceParId.has(f.seanceId) ? dureeHeures(seanceParId.get(f.seanceId)!) : 0), 0);

    const programme = (await this.contenusParEcue([ueId])).get(ueId) ?? [];
    const citations = new Map<string, FicheDeCoursEntity[]>();
    for (const fiche of signees) {
      for (const c of contenusCites(fiche.contenuTraite, programme)) citations.set(c.id, [...(citations.get(c.id) ?? []), fiche]);
    }
    const decoupes = contenusDecoupes(programme);
    const traites = traitesDuProgramme(programme, new Set([...citations.keys()].filter((id) => !decoupes.has(id))));
    const contenus: ContenuProgression[] = programme.map((c) => {
      const traite = traites.has(c.id);
      return {
        id: c.id,
        contenuParentId: c.contenuParentId ?? null,
        niveau: c.niveau,
        decoupe: decoupes.has(c.id),
        titre: c.titre,
        objectifPedagogique: c.objectifPedagogique,
        ordre: c.ordre,
        statut: traite ? "termine" : "non_commence",
        traite,
        fiches: (citations.get(c.id) ?? []).map((f) => {
          const s = seanceParId.get(f.seanceId);
          return { id: f.id, date: s?.date ?? "", classe: s?.emploiDuTemps.classeAnnee.libelle ?? "" };
        }),
      };
    });
    const aCocher = contenus.filter((c) => !c.decoupe);
    const contenusTraites = aCocher.filter((c) => c.traite).length;
    const classesPresentes = new Map(seancesDuPerimetre.map((s) => [s.emploiDuTemps.classeAnnee.classeId, s.emploiDuTemps.classeAnnee.libelle]));

    return {
      ue: await this.vueEcue(ue),
      classes: [...classesPresentes.entries()].map(([id, nom]) => ({ id, nom })),
      contenus,
      /** Avancement horaire, en % du volume horaire. */
      taux: tauxHoraire(heuresSignees, ue.volumeHoraire),
      /** Part des contenus notionnels traités, en %. */
      tauxContenus: tauxContenus(contenusTraites, aCocher.length),
      heuresSignees: arrondi1(heuresSignees),
      /** Contenus sans sous-contenus traités, et leur nombre total. */
      contenusTraites,
      contenusTotal: aCocher.length,
      seancesEffectuees: effectuees.length,
      heuresEffectuees: arrondi1(effectuees.reduce((t, s) => t + dureeHeures(s), 0)),
      fichesSignees: signees.length,
      fichesEnAttente: fiches.filter((f) => f.statutSignature === "en_attente").length,
      fichesContestees: fiches.filter((f) => f.statutSignature === "conteste").length,
      seancesNonDocumentees: effectuees.filter((s) => !fiches.some((f) => f.seanceId === s.id)).length,
    };
  }

  async progression(ueId: string, appelant: { enseignantId: string; estDirection: boolean }, classeId?: string, classeAnneeId?: string) {
    const ue = await this.ues.findOne({ where: { id: ueId } });
    if (!ue) throw new IntrouvableException("ECUE introuvable.");
    if (!appelant.estDirection && !(await this.uesEnseignees(appelant.enseignantId)).some((u) => u.id === ueId)) {
      throw new InterditException("Vous n'assurez pas cet ECUE.");
    }
    return this.calculerProgression(ueId, { classeIds: classeId ? [classeId] : undefined, classeAnneeIds: classeAnneeId ? [classeAnneeId] : undefined });
  }

  // --- CU6 : cahier de texte de la classe ---
  async cahierDeTexte(etudiantId: string, filtres: { ueId?: string; du?: string; au?: string }) {
    const anneeId = await this.anneeCouranteId();
    if (!anneeId) return [];
    const classeAnneeId = await this.inscriptions.classeActuelle(etudiantId, anneeId);
    if (!classeAnneeId) return [];
    const annee = await this.annees.findOne({ where: { id: anneeId } });

    const qb = this.seances
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.emploiDuTemps", "edt")
      .where("edt.classeAnneeId = :classeAnneeId", { classeAnneeId })
      .andWhere("s.statut = 'effectuee'");
    if (annee) qb.andWhere("s.date >= :debut", { debut: annee.dateDebut });
    if (filtres.ueId) qb.andWhere("edt.ueId = :ueId", { ueId: filtres.ueId });
    if (filtres.du) qb.andWhere("s.date >= :du", { du: filtres.du });
    if (filtres.au) qb.andWhere("s.date <= :au", { au: filtres.au });
    const seancesBrutes = await qb.getMany();
    if (seancesBrutes.length === 0) return [];

    const idsSeances = seancesBrutes.map((s) => s.id);
    const [fiches, programmes] = await Promise.all([
      this.fiches.find({ where: { seanceId: In(idsSeances) } }),
      this.contenusParEcue(seancesBrutes.map((s) => s.emploiDuTemps.ueId)),
    ]);
    const ficheParSeance = new Map(fiches.map((f) => [f.seanceId, f]));

    const seancesCompletes = await this.seances.find({ where: { id: In(idsSeances) }, relations: RELATIONS_SEANCE_VUE });
    const seanceVueParId = new Map((await this.seanceVues.construire(seancesCompletes)).map((sv) => [sv.id, sv]));

    return seancesBrutes
      .filter((s) => {
        const f = ficheParSeance.get(s.id);
        return !f || f.statutSignature === "signe"; // seul le contenu validé par l'enseignant est diffusé
      })
      .map((s) => {
        const f = ficheParSeance.get(s.id);
        const cites = f ? contenusCites(f.contenuTraite, programmes.get(s.emploiDuTemps.ueId) ?? []) : [];
        return {
          seance: seanceVueParId.get(s.id)!,
          fiche: f
            ? {
                contenuTraite: f.contenuTraite,
                remarques: f.remarques,
                dateSignature: f.dateSignature ? f.dateSignature.toISOString() : null,
                contenuIds: cites.map((c) => c.id),
                contenus: cites.map((c) => ({ id: c.id, titre: c.titre })),
              }
            : null,
        };
      })
      .sort((a, b) => (b.seance.date + b.seance.heureDebut).localeCompare(a.seance.date + a.seance.heureDebut));
  }

  // --- CU23 : avancement des programmes (direction) ---
  async avancement(filtres: { classeId?: string; classeAnneeId?: string; anneeId?: string; ueId?: string; enseignantId?: string; du?: string; au?: string }) {
    const qb = this.creneaux
      .createQueryBuilder("edt")
      .innerJoinAndSelect("edt.classeAnnee", "ca")
      .innerJoinAndSelect("ca.classe", "classe")
      .where("edt.statut = 'publie'");
    if (filtres.classeId) qb.andWhere('ca."classeId" = :classeId', { classeId: filtres.classeId });
    if (filtres.classeAnneeId) qb.andWhere("edt.classeAnneeId = :classeAnneeId", { classeAnneeId: filtres.classeAnneeId });
    if (filtres.anneeId) qb.andWhere('ca."anneeId" = :anneeId', { anneeId: filtres.anneeId });
    if (filtres.ueId) qb.andWhere("edt.ueId = :ueId", { ueId: filtres.ueId });
    if (filtres.enseignantId) qb.andWhere("edt.enseignantId = :ens", { ens: filtres.enseignantId }); // titulaire de l'ECUE dans la classe
    const creneaux = await qb.getMany();

    // Une ligne par (classe de l'année, ECUE) : l'ECUE appartient au catalogue, une même classe le suit chaque année.
    const paires = new Map<string, { classeAnneeId: string; classeId: string; anneeId: string; ueId: string; enseignantId: string; classeNom: string; classeNiveau: string }>();
    for (const edt of creneaux) {
      const ca = edt.classeAnnee;
      // Niveau court (« L1 », « M2 ») tiré de l'identifiant du catalogue (« niv_L1 ») : l'assistant le reconnaît.
      const niveau = (ca.classe.niveauId ?? "").replace(/^niv_/, "");
      paires.set(`${ca.id}:${edt.ueId}`, { classeAnneeId: ca.id, classeId: ca.classeId, anneeId: ca.anneeId, ueId: edt.ueId, enseignantId: edt.enseignantId, classeNom: ca.libelle, classeNiveau: niveau });
    }

    const lignes = await Promise.all(
      [...paires.values()].map(async ({ classeAnneeId, classeId, anneeId, ueId, enseignantId, classeNom, classeNiveau }) => {
        const p = await this.calculerProgression(ueId, { classeAnneeIds: [classeAnneeId], du: filtres.du, au: filtres.au });
        const enseignant = await this.enseignants.findOne({ where: { id: enseignantId } });
        return {
          classe: { id: classeId, nom: classeNom, niveau: classeNiveau, classeAnneeId, anneeId },
          ue: p.ue,
          enseignant: enseignant ? nomComplet(enseignant) : "-",
          taux: p.taux,
          tauxContenus: p.tauxContenus,
          heuresSignees: p.heuresSignees,
          heuresEffectuees: p.heuresEffectuees,
          contenusTraites: p.contenusTraites,
          contenusNonTraites: p.contenusTotal - p.contenusTraites,
          contenusTotal: p.contenusTotal,
          seancesEffectuees: p.seancesEffectuees,
          seancesNonDocumentees: p.seancesNonDocumentees,
          fichesEnAttente: p.fichesEnAttente,
          fichesContestees: p.fichesContestees,
        };
      }),
    );
    return lignes.sort((a, b) => a.classe.nom.localeCompare(b.classe.nom) || a.ue.code.localeCompare(b.ue.code));
  }

  /** CU23, détail : l'avancement d'un ECUE pour une classe (du catalogue, ou de l'année avec `classeAnneeId`), avec
   * les séances effectuées et leur fiche (si rédigée). */
  async detailAvancement(ueId: string, classeId: string, filtres: { du?: string; au?: string; classeAnneeId?: string }) {
    const perimetre = filtres.classeAnneeId ? { classeAnneeIds: [filtres.classeAnneeId] } : { classeIds: [classeId] };
    const progression = await this.calculerProgression(ueId, { ...perimetre, du: filtres.du, au: filtres.au });

    const qb = this.seances
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.emploiDuTemps", "edt")
      .innerJoin("edt.classeAnnee", "ca")
      .where("edt.ueId = :ueId AND edt.statut = 'publie'", { ueId })
      .andWhere(filtres.classeAnneeId ? "edt.classeAnneeId = :classeAnneeId" : 'ca."classeId" = :classeId', { classeAnneeId: filtres.classeAnneeId, classeId })
      .andWhere("s.statut = 'effectuee'");
    if (filtres.du) qb.andWhere("s.date >= :du", { du: filtres.du });
    if (filtres.au) qb.andWhere("s.date <= :au", { au: filtres.au });
    const seancesBrutes = await qb.orderBy("s.date", "DESC").getMany();
    if (seancesBrutes.length === 0) return { progression, seances: [] };

    const idsSeances = seancesBrutes.map((s) => s.id);
    const fichesTrouvees = await this.fiches.find({ where: { seanceId: In(idsSeances) }, relations: RELATIONS_FICHE_VUE });
    const vues = await this.versFichesVues(fichesTrouvees);
    const vueParSeance = new Map(vues.map((v) => [v.seance.id, v]));
    const seancesCompletes = await this.seances.find({ where: { id: In(idsSeances) }, relations: RELATIONS_SEANCE_VUE });
    const seanceVueParId = new Map((await this.seanceVues.construire(seancesCompletes)).map((sv) => [sv.id, sv]));

    const seances = seancesBrutes.map((s) => ({ seance: seanceVueParId.get(s.id)!, fiche: vueParSeance.get(s.id) ?? null }));
    return { progression, seances };
  }

  // --- CU25 : assistant d'avancement ---
  /** Répond à une question libre sur l'avancement d'un cours, sur l'année en cours : l'enseignant n'interroge que ses
   * propres cours, la division des affaires pédagogiques tous les cours. Le modèle de langage rédige la réponse à
   * partir des chiffres calculés ici ; s'il ne répond pas, ou si sa réponse ne passe pas le contrôle, la réponse
   * calculée est renvoyée telle quelle. Aucun nom de personne n'est transmis au modèle. */
  async assistantAvancement(
    question: string,
    appelant: { enseignantId: string; estDirection: boolean },
    historique: string[] = [],
  ): Promise<ReponseAssistant & { source: "modele" | "calcul" }> {
    const anneeId = await this.anneeCouranteId();
    const annee = anneeId ? await this.annees.findOne({ where: { id: anneeId } }) : null;
    const lignes = await this.avancement({
      ...(appelant.estDirection ? {} : { enseignantId: appelant.enseignantId }),
      ...(annee ? { du: annee.dateDebut, au: annee.dateFin } : {}),
    });

    // Heures de séances encore prévues à l'emploi du temps, d'aujourd'hui à la fin de l'année, par (classe, ECUE).
    const qb = this.seances
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("s.statut = 'prevue'")
      .andWhere("edt.statut = 'publie'")
      .andWhere("s.date >= :jour", { jour: dateDuJour() })
      .select('edt."classeAnneeId"', "classeAnneeId")
      .addSelect("edt.ueId", "ueId")
      .addSelect("s.heureDebut", "heureDebut")
      .addSelect("s.heureFin", "heureFin");
    if (annee) qb.andWhere("s.date <= :fin", { fin: annee.dateFin });
    const prevues = await qb.getRawMany<{ classeAnneeId: string; ueId: string; heureDebut: string; heureFin: string }>();
    const restantes = new Map<string, number>();
    for (const r of prevues) {
      const cle = `${r.classeAnneeId}:${r.ueId}`;
      restantes.set(cle, (restantes.get(cle) ?? 0) + dureeHeures(r));
    }

    const completes: LigneAssistant[] = lignes.map((l) => ({ ...l, heuresRestantesPrevues: arrondi1(restantes.get(`${l.classe.classeAnneeId}:${l.ue.id}`) ?? 0) }));
    let calcul = repondre(question, completes, appelant.estDirection);
    // Question de suite de la division (« et en L2 ? ») : sans modèle aussi, le cours repris du fil est décrit.
    if (appelant.estDirection && historique.length && !cibleUnique(question, completes)) {
      const suite = cibleAvecContexte(question, historique.filter((_, i) => i % 2 === 0), completes);
      if (suite) calcul = { paragraphes: decrire(suite, true), suggestions: calcul.suggestions };
    }
    // Une question déjà posée dans la conversation n'est plus proposée en suggestion.
    const cleQuestion = (t: string) => t.trim().toLocaleLowerCase("fr").replace(/\s+/g, " ");
    const dejaPosees = new Set([question, ...historique.filter((_, i) => i % 2 === 0)].map(cleQuestion));
    calcul = { ...calcul, suggestions: calcul.suggestions.filter((q) => !dejaPosees.has(cleQuestion(q))) };
    // Ouverture du panneau (« ? ») : l'assistant se présente avec le texte prévu, sans passer par le modèle, qui
    // prenait ce signe pour une question hors sujet.
    if (!/[\p{L}\p{N}]/u.test(question)) return { ...calcul, source: "calcul" };
    if (!this.modele.disponible || completes.length === 0) return { ...calcul, source: "calcul" };

    // Division des affaires pédagogiques : réponses plus complètes (synthèses par classe et par enseignant, séances
    // sans fiche, prochaines séances, sous-contenus) et questions de suite comprises grâce à l'historique.
    const division = appelant.estDirection;
    const questionsPassees = historique.filter((_, i) => i % 2 === 0);
    const cible = division ? cibleAvecContexte(question, questionsPassees, completes) : cibleUnique(question, completes);
    const detail = cible
      ? await this.detailPourModele(cible.ue.id, cible.classe.classeAnneeId ?? cible.classe.id, annee ? { du: annee.dateDebut, au: annee.dateFin } : {}, division)
      : null;
    const donnees = donneesPourModele(question, completes, cible, detail, division ? { historique } : undefined);
    const paragraphes = validerReponseModele(await this.modele.generer(division ? CONSIGNE_MODELE_DIVISION : CONSIGNE_MODELE, donnees), donnees);
    return paragraphes ? { paragraphes, suggestions: calcul.suggestions, source: "modele" } : { ...calcul, source: "calcul" };
  }

  /** Programme (contenus notionnels et statut) et fiches signées d'un cours dans une classe, pour le modèle : ni nom,
   * ni remarque. */
  private async detailPourModele(ueId: string, classeAnneeId: string, periode: { du?: string; au?: string }, division = false): Promise<DetailModele> {
    const progression = await this.calculerProgression(ueId, { classeAnneeIds: [classeAnneeId], ...periode });
    const programme = progression.contenus.map((c) => ({ titre: c.titre }));

    const qb = this.seances
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("edt.ueId = :ueId AND edt.classeAnneeId = :classeAnneeId", { ueId, classeAnneeId })
      .select(["s.id", "s.date"]);
    if (periode.du) qb.andWhere("s.date >= :du", { du: periode.du });
    if (periode.au) qb.andWhere("s.date <= :au", { au: periode.au });
    const seances = await qb.getMany();
    const dateDe = new Map(seances.map((x) => [x.id, x.date]));
    const fiches = seances.length ? await this.fiches.find({ where: { seanceId: In(seances.map((x) => x.id)), statutSignature: "signe" } }) : [];
    const titreDe = new Map(progression.contenus.map((c) => [c.id, c.titre]));
    let prochainesSeances: string[] | undefined;
    if (division) {
      const prochaines = await this.seances
        .createQueryBuilder("s")
        .innerJoin("s.emploiDuTemps", "edt")
        .where("edt.ueId = :ueId AND edt.classeAnneeId = :classeAnneeId", { ueId, classeAnneeId })
        .andWhere("s.statut = 'prevue'")
        .andWhere("s.date >= :jour", { jour: dateDuJour() })
        .orderBy("s.date", "ASC")
        .select(["s.id", "s.date", "s.heureDebut", "s.heureFin"])
        .take(5)
        .getMany();
      prochainesSeances = prochaines.map((x) => `${x.date} ${x.heureDebut}-${x.heureFin}`);
    }
    return {
      ...(prochainesSeances ? { prochainesSeances } : {}),
      contenus: progression.contenus.map((c) => ({
        titre: c.titre,
        statut: c.statut,
        niveau: c.niveau,
        sousContenuDe: c.contenuParentId ? (titreDe.get(c.contenuParentId) ?? null) : null,
      })),
      fiches: fiches
        .map((f) => ({ date: dateDe.get(f.seanceId) ?? "", contenu: texteLibre(f.contenuTraite, programme), contenus: contenusCites(f.contenuTraite, programme).map((c) => c.titre) }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    };
  }
}
