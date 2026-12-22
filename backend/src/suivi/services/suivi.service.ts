import { AvisPushService } from "../../push/avis-push.service.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { FicheDeCoursEntity } from "../entities/fiche-de-cours.entity.js";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { ChapitreEntity } from "../../planification/entities/chapitre.entity.js";
import { UeEntity } from "../../planification/entities/ue.entity.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";
import { EmploiDuTempsEntity } from "../../planification/entities/emploi-du-temps.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { InscriptionsService } from "../../dossier/services/inscriptions.service.js";
import { BureauService } from "../../dossier/services/bureau.service.js";
import { genererId } from "../../common/util/id-generator.js";
import { filtresDefinis } from "../../common/util/filtres.js";
import { minutes, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { InterditException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { empreinteSignature, erreurSignature, referenceSignature, signatureNettoyee, type SignatureManuscrite } from "../signature.js";
import { nomComplet, periodeCourante } from "../../planification/regles.js";
import { NB_MAX_SOUMISSIONS_FICHE } from "../../pointage/regles.js";
import { RELATIONS_SEANCE_VUE, SeanceVueService } from "../../planification/services/seance-vue.service.js";
import type { SoumettreFicheDto } from "../dto/fiche.dto.js";
import { CONSIGNE_MODELE, cibleUnique, donneesPourModele, repondre, validerReponseModele, type DetailModele, type LigneAssistant, type ReponseAssistant } from "../assistant.js";
import { ModeleLangageService } from "../modele-langage.service.js";

export type StatutProgression = "non_commence" | "en_cours" | "termine";
export type ChapitreProgression = {
  id: string;
  titre: string;
  objectifPedagogique: string;
  ordre: number;
  statut: StatutProgression;
  fiches: { id: string; date: string; classe: string }[];
  sousChapitres: ChapitreProgression[];
};

/** Relations qu'une `FicheDeCoursEntity` doit porter avant `versFicheVue`. */
const RELATIONS_FICHE_VUE = { seance: RELATIONS_SEANCE_VUE, redacteur: true, signataire: true, chapitres: true } as const;

@Injectable()
export class SuiviService {
  constructor(
    @InjectRepository(FicheDeCoursEntity) private readonly fiches: Repository<FicheDeCoursEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(ChapitreEntity) private readonly chapitres: Repository<ChapitreEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    private readonly inscriptions: InscriptionsService,
    private readonly bureau: BureauService,
    private readonly seanceVues: SeanceVueService,
    private readonly avis: AvisPushService,
    private readonly modele: ModeleLangageService,
  ) {}

  private async anneeCouranteId(): Promise<string | null> {
    const annees = await this.annees.find();
    return periodeCourante(annees, dateDuJour())?.id ?? null;
  }

  private async chargerSeance(id: string): Promise<SeanceEntity> {
    const seance = await this.seances.findOne({ where: { id }, relations: { emploiDuTemps: true } });
    if (!seance) throw new IntrouvableException("Séance introuvable.");
    return seance;
  }

  /** Vérifie que l'étudiant détient un mandat (délégué/sous-délégué) pour la classe de cette séance,
   * sur l'année académique courante - lève 403 sinon. */
  private async exigerMandatPour(etudiantId: string, seance: SeanceEntity): Promise<void> {
    const anneeId = await this.anneeCouranteId();
    if (!anneeId) throw new InterditException("Aucune année académique en cours.");
    const classeActuelle = await this.inscriptions.classeActuelle(etudiantId, anneeId);
    if (classeActuelle !== seance.emploiDuTemps.classeId) throw new InterditException();
    if (!(await this.bureau.detientUnMandat(etudiantId, seance.emploiDuTemps.classeId, anneeId))) throw new InterditException();
  }

  private async versFicheVue(fiche: FicheDeCoursEntity) {
    const seance = await this.seanceVues.une(fiche.seance);
    return {
      id: fiche.id,
      seance,
      redacteur: { id: fiche.redacteur.id, nom: nomComplet(fiche.redacteur) },
      signataire: { id: fiche.signataire.id, nom: nomComplet(fiche.signataire) },
      contenuTraite: fiche.contenuTraite,
      remarques: fiche.remarques,
      dateSaisie: fiche.dateSaisie.toISOString(),
      dateSignature: fiche.dateSignature ? fiche.dateSignature.toISOString() : null,
      statutSignature: fiche.statutSignature,
      motifContestation: fiche.motifContestation,
      chapitres: fiche.chapitres.map((c) => ({ id: c.id, titre: c.titre })),
      signature: fiche.signature ?? null,
      referenceSignature: fiche.empreinteSignature ? referenceSignature(fiche.empreinteSignature) : null,
      soumissionsRestantes: Math.max(0, NB_MAX_SOUMISSIONS_FICHE - fiche.nbSoumissions),
    };
  }

  // --- CU2 ---
  async delegueSeances(etudiantId: string) {
    const anneeId = await this.anneeCouranteId();
    if (!anneeId) return [];
    const classeId = await this.inscriptions.classeActuelle(etudiantId, anneeId);
    if (!classeId || !(await this.bureau.detientUnMandat(etudiantId, classeId, anneeId))) return [];

    const seances = await this.seances
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.emploiDuTemps", "edt")
      .leftJoinAndSelect("edt.ue", "ue")
      .leftJoinAndSelect("edt.classe", "classe")
      .leftJoinAndSelect("edt.salle", "salleCreneau")
      .leftJoinAndSelect("edt.enseignant", "titulaire")
      .leftJoinAndSelect("edt.semestre", "semestre")
      .leftJoinAndSelect("s.remplacant", "remplacant")
      .leftJoinAndSelect("s.salle", "salle")
      .leftJoinAndSelect("s.reportDe", "reportDe")
      .where("edt.classeId = :classeId", { classeId })
      .andWhere("s.statut IN (:...statuts)", { statuts: ["effectuee", "en_cours"] })
      .orderBy("s.date", "DESC")
      .getMany();
    return this.seanceVues.construire(seances);
  }

  async ficheDeSeance(seanceId: string) {
    const fiche = await this.fiches.findOne({ where: { seanceId }, relations: RELATIONS_FICHE_VUE });
    return fiche ? this.versFicheVue(fiche) : null;
  }

  async soumettreFiche(seanceId: string, etudiantId: string, dto: SoumettreFicheDto) {
    const seance = await this.chargerSeance(seanceId);
    await this.exigerMandatPour(etudiantId, seance);
    if (seance.statut !== "effectuee" && seance.statut !== "en_cours") {
      throw new InvalideException("La fiche ne peut être rédigée qu'une fois la séance commencée.");
    }

    // Le texte rédigé par le délégué est l'élément obligatoire de la fiche ; cocher les chapitres est facultatif
    // (une UE peut ne pas avoir encore de chapitres saisis). Seuls les chapitres cochés comptent dans l'avancement.
    if (!dto.contenuTraite.trim()) throw new InvalideException("Décrivez le contenu réellement traité pendant la séance.");
    const chapitreIds = [...new Set(dto.chapitreIds)];
    const chapitres = chapitreIds.length ? await this.chapitres.find({ where: { id: In(chapitreIds) } }) : [];
    if (chapitres.length !== chapitreIds.length) throw new InvalideException("Un ou plusieurs chapitres sont introuvables.");
    if (chapitres.some((c) => c.ueId !== seance.emploiDuTemps.ueId)) {
      throw new InvalideException("Les chapitres sélectionnés doivent appartenir à l'UE de la séance.");
    }

    let fiche = await this.fiches.findOne({ where: { seanceId } });
    if (fiche?.statutSignature === "signe") {
      throw new InvalideException("Cette fiche est déjà signée, elle n'est plus modifiable.");
    }
    if (fiche && fiche.nbSoumissions >= NB_MAX_SOUMISSIONS_FICHE) {
      throw new InvalideException(`Cette fiche a déjà été soumise ${NB_MAX_SOUMISSIONS_FICHE} fois : elle n'est plus modifiable, l'enseignant doit la signer.`);
    }

    if (!fiche) {
      fiche = this.fiches.create({
        id: genererId("fic"),
        seanceId,
        redacteurId: etudiantId,
        signataireId: seance.remplacantId ?? seance.emploiDuTemps.enseignantId,
        dateSaisie: new Date(),
      });
    }
    fiche.redacteurId = etudiantId;
    fiche.contenuTraite = dto.contenuTraite;
    fiche.remarques = dto.remarques;
    fiche.chapitres = chapitres;
    fiche.statutSignature = "en_attente"; // toute (re)soumission relance le circuit de signature
    fiche.nbSoumissions = (fiche.nbSoumissions ?? 0) + 1;
    fiche.motifContestation = null;
    fiche.signature = null;
    fiche.empreinteSignature = null;
    // L'index unique sur la séance tranche entre deux soumissions simultanées (délégué et sous-délégué) : la
    // seconde reçoit un 409 au lieu de créer une deuxième fiche pour la même séance.
    const sauvegardee = await avecContrainteFk(() => this.fiches.save(fiche), "Une fiche vient d'être soumise pour cette séance : rechargez-la avant de la modifier.");
    void this.avis.ficheASigner(sauvegardee.id);
    return this.versFicheVue((await this.fiches.findOne({ where: { id: sauvegardee.id }, relations: RELATIONS_FICHE_VUE }))!);
  }

  // --- CU3 ---
  async fichesASigner(enseignantId: string, statut?: "en_attente" | "signe" | "conteste" | "toutes") {
    const fiches = await this.fiches.find({
      where: filtresDefinis({ signataireId: enseignantId, statutSignature: statut === "toutes" ? undefined : statut }),
      relations: RELATIONS_FICHE_VUE,
    });
    const vues = await Promise.all(fiches.map((f) => this.versFicheVue(f)));
    return vues.sort((a, b) => (a.statutSignature === "en_attente" ? -1 : 0) - (b.statutSignature === "en_attente" ? -1 : 0) || b.seance.date.localeCompare(a.seance.date));
  }

  async signer(ficheId: string, enseignantId: string, signatureBrute: SignatureManuscrite) {
    const fiche = await this.fiches.findOne({ where: { id: ficheId }, relations: RELATIONS_FICHE_VUE });
    if (!fiche) throw new IntrouvableException("Fiche introuvable.");
    if (fiche.signataireId !== enseignantId) throw new InterditException();
    if (fiche.statutSignature === "signe") throw new InvalideException("Cette fiche est déjà signée.");

    const erreur = erreurSignature(signatureBrute);
    if (erreur) throw new InvalideException(erreur);

    const signature = signatureNettoyee(signatureBrute);
    const dateSignature = new Date();
    fiche.signature = signature;
    fiche.empreinteSignature = empreinteSignature(
      { id: fiche.id, seanceId: fiche.seanceId, signataireId: fiche.signataireId, contenuTraite: fiche.contenuTraite, remarques: fiche.remarques, chapitreIds: fiche.chapitres.map((c) => c.id) },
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
    const fiche = await this.fiches.findOne({ where: { id: ficheId }, relations: RELATIONS_FICHE_VUE });
    if (!fiche) throw new IntrouvableException("Fiche introuvable.");
    if (fiche.signataireId !== enseignantId) throw new InterditException();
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

  // --- CU21 : UE assurées par l'enseignant (titulaire, ou ayant déjà enseigné une séance de cette UE) ---
  private async uesEnseignees(enseignantId: string): Promise<UeEntity[]> {
    const titulaire = await this.ues.find({ where: { titulaireId: enseignantId } });
    const depuisSeances = await this.seances
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("edt.enseignantId = :id OR s.remplacantId = :id", { id: enseignantId })
      .select("DISTINCT edt.ueId", "ueId")
      .getRawMany<{ ueId: string }>();
    const ids = new Set([...titulaire.map((u) => u.id), ...depuisSeances.map((r) => r.ueId)]);
    if (ids.size === 0) return [];
    return this.ues.find({ where: { id: In([...ids]) } });
  }

  async mesUEs(enseignantId: string) {
    const ues = await this.uesEnseignees(enseignantId);
    if (ues.length === 0) return [];
    const creneaux = await this.creneaux.find({ where: { ueId: In(ues.map((u) => u.id)), statut: "publie" }, relations: { classe: true } });
    const classesParUe = new Map<string, Map<string, string>>();
    for (const c of creneaux) {
      if (!classesParUe.has(c.ueId)) classesParUe.set(c.ueId, new Map());
      classesParUe.get(c.ueId)!.set(c.classeId, c.classe.nom);
    }
    return ues.map((ue) => ({
      ue: { id: ue.id, code: ue.code, nom: ue.nom, volumeHoraire: ue.volumeHoraire, semestreLmd: ue.semestreLmd ?? null },
      titulaire: ue.titulaireId === enseignantId,
      classes: [...(classesParUe.get(ue.id)?.entries() ?? [])].map(([id, nom]) => ({ id, nom })),
    }));
  }

  // --- CU21, CU23 : progression dérivée (jamais saisie), même algorithme que lib/server/modules/suivi.ts ---
  private async calculerProgression(ueId: string, perimetre: { classeIds?: string[]; du?: string; au?: string }) {
    const ue = await this.ues.findOne({ where: { id: ueId } });
    if (!ue) throw new IntrouvableException("UE introuvable.");

    const qb = this.seances
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.emploiDuTemps", "edt")
      .leftJoinAndSelect("edt.classe", "classe")
      .where("edt.ueId = :ueId", { ueId })
      .andWhere("edt.statut = 'publie'");
    if (perimetre.classeIds?.length) qb.andWhere("edt.classeId IN (:...classeIds)", { classeIds: perimetre.classeIds });
    if (perimetre.du) qb.andWhere("s.date >= :du", { du: perimetre.du });
    if (perimetre.au) qb.andWhere("s.date <= :au", { au: perimetre.au });
    const seancesDuPerimetre = await qb.getMany();

    const effectuees = seancesDuPerimetre.filter((s) => s.statut === "effectuee");
    const idsSeances = seancesDuPerimetre.map((s) => s.id);
    const fiches = idsSeances.length ? await this.fiches.find({ where: { seanceId: In(idsSeances) }, relations: { chapitres: true } }) : [];
    const signees = fiches.filter((f) => f.statutSignature === "signe");
    const resteAPlanifier = seancesDuPerimetre.some((s) => s.statut === "prevue" || s.statut === "en_cours");

    const tousChapitres = await this.chapitres.find({ where: { ueId }, order: { ordre: "ASC" } });
    const feuilles = (parentId: string | null): ChapitreEntity[] =>
      tousChapitres
        .filter((c) => c.parentId === parentId)
        .sort((a, b) => a.ordre - b.ordre)
        .flatMap((c) => {
          const enfants = feuilles(c.id);
          return enfants.length ? enfants : [c];
        });
    const ordreFeuilles = feuilles(null);

    const referencesPar = new Map<string, FicheDeCoursEntity[]>();
    for (const fiche of signees) {
      for (const chapitre of fiche.chapitres) referencesPar.set(chapitre.id, [...(referencesPar.get(chapitre.id) ?? []), fiche]);
    }
    const positionMax = Math.max(-1, ...ordreFeuilles.map((c, i) => (referencesPar.has(c.id) ? i : -1)));

    const statutFeuille = (c: ChapitreEntity): StatutProgression => {
      const index = ordreFeuilles.findIndex((f) => f.id === c.id);
      if (!referencesPar.has(c.id)) return "non_commence";
      return index < positionMax || !resteAPlanifier ? "termine" : "en_cours";
    };

    const construire = (parentId: string | null): ChapitreProgression[] =>
      tousChapitres
        .filter((c) => c.ueId === ueId && c.parentId === parentId)
        .sort((a, b) => a.ordre - b.ordre)
        .map((c) => {
          const sousChapitres = construire(c.id);
          let statut: StatutProgression;
          if (sousChapitres.length === 0) statut = statutFeuille(c);
          else if (sousChapitres.every((s) => s.statut === "termine")) statut = "termine";
          else if (sousChapitres.some((s) => s.statut !== "non_commence") || referencesPar.has(c.id)) statut = "en_cours";
          else statut = "non_commence";
          return {
            id: c.id,
            titre: c.titre,
            objectifPedagogique: c.objectifPedagogique,
            ordre: c.ordre,
            statut,
            fiches: (referencesPar.get(c.id) ?? []).map((f) => {
              const s = seancesDuPerimetre.find((x) => x.id === f.seanceId);
              return { id: f.id, date: s?.date ?? "", classe: s?.emploiDuTemps.classe.nom ?? "" };
            }),
            sousChapitres,
          };
        });

    const chapitres = construire(null);
    const statutsFeuilles = ordreFeuilles.map(statutFeuille);
    const taux = ordreFeuilles.length
      ? Math.round(((statutsFeuilles.filter((s) => s === "termine").length + statutsFeuilles.filter((s) => s === "en_cours").length * 0.5) / ordreFeuilles.length) * 100)
      : 0;
    const classesPresentes = new Map(seancesDuPerimetre.map((s) => [s.emploiDuTemps.classeId, s.emploiDuTemps.classe.nom]));

    return {
      ue: { id: ue.id, code: ue.code, nom: ue.nom, volumeHoraire: ue.volumeHoraire, semestreLmd: ue.semestreLmd ?? null },
      classes: [...classesPresentes.entries()].map(([id, nom]) => ({ id, nom })),
      chapitres,
      taux,
      seancesEffectuees: effectuees.length,
      heuresEffectuees: Math.round(effectuees.reduce((t, s) => t + (minutes(s.heureFin) - minutes(s.heureDebut)) / 60, 0) * 10) / 10,
      fichesSignees: signees.length,
      fichesEnAttente: fiches.filter((f) => f.statutSignature === "en_attente").length,
      fichesContestees: fiches.filter((f) => f.statutSignature === "conteste").length,
      seancesNonDocumentees: effectuees.filter((s) => !fiches.some((f) => f.seanceId === s.id)).length,
    };
  }

  async progression(ueId: string, appelant: { enseignantId: string; estDirection: boolean }, classeId?: string) {
    const ue = await this.ues.findOne({ where: { id: ueId } });
    if (!ue) throw new IntrouvableException("UE introuvable.");
    if (!appelant.estDirection && !(await this.uesEnseignees(appelant.enseignantId)).some((u) => u.id === ueId)) {
      throw new InterditException("Vous n'assurez pas cette UE.");
    }
    return this.calculerProgression(ueId, { classeIds: classeId ? [classeId] : undefined });
  }

  // --- CU6 : cahier de texte de la classe ---
  async cahierDeTexte(etudiantId: string, filtres: { ueId?: string; du?: string; au?: string }) {
    const anneeId = await this.anneeCouranteId();
    if (!anneeId) return [];
    const classeId = await this.inscriptions.classeActuelle(etudiantId, anneeId);
    if (!classeId) return [];
    const annee = await this.annees.findOne({ where: { id: anneeId } });

    const qb = this.seances
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.emploiDuTemps", "edt")
      .where("edt.classeId = :classeId", { classeId })
      .andWhere("s.statut = 'effectuee'");
    if (annee) qb.andWhere("s.date >= :debut", { debut: annee.dateDebut });
    if (filtres.ueId) qb.andWhere("edt.ueId = :ueId", { ueId: filtres.ueId });
    if (filtres.du) qb.andWhere("s.date >= :du", { du: filtres.du });
    if (filtres.au) qb.andWhere("s.date <= :au", { au: filtres.au });
    const seancesBrutes = await qb.getMany();
    if (seancesBrutes.length === 0) return [];

    const idsSeances = seancesBrutes.map((s) => s.id);
    const fiches = await this.fiches.find({ where: { seanceId: In(idsSeances) }, relations: { chapitres: true } });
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
        return {
          seance: seanceVueParId.get(s.id)!,
          fiche: f ? { contenuTraite: f.contenuTraite, remarques: f.remarques, dateSignature: f.dateSignature ? f.dateSignature.toISOString() : null, chapitres: f.chapitres.map((c) => ({ id: c.id, titre: c.titre })) } : null,
        };
      })
      .sort((a, b) => (b.seance.date + b.seance.heureDebut).localeCompare(a.seance.date + a.seance.heureDebut));
  }

  // --- CU23 : avancement des programmes (direction) ---
  async avancement(filtres: { departementId?: string; classeId?: string; ueId?: string; enseignantId?: string; du?: string; au?: string }) {
    const qb = this.creneaux.createQueryBuilder("edt").leftJoinAndSelect("edt.classe", "classe").leftJoin("edt.ue", "ue_dep").where("edt.statut = 'publie'");
    // Un département voit ses classes ET ses UE enseignées ailleurs (les maths en L3 GL pour le département de maths).
    if (filtres.departementId) qb.andWhere("(classe.departementId = :depId OR ue_dep.departementId = :depId)", { depId: filtres.departementId });
    if (filtres.classeId) qb.andWhere("edt.classeId = :classeId", { classeId: filtres.classeId });
    if (filtres.ueId) qb.andWhere("edt.ueId = :ueId", { ueId: filtres.ueId });
    if (filtres.enseignantId) qb.andWhere("edt.enseignantId = :ens", { ens: filtres.enseignantId }); // titulaire de l'UE dans la classe
    const creneaux = await qb.getMany();

    const paires = new Map<string, { classeId: string; ueId: string; enseignantId: string; classeNom: string; classeNiveau: string }>();
    for (const edt of creneaux) paires.set(`${edt.classeId}:${edt.ueId}`, { classeId: edt.classeId, ueId: edt.ueId, enseignantId: edt.enseignantId, classeNom: edt.classe.nom, classeNiveau: edt.classe.niveau });

    const lignes = await Promise.all(
      [...paires.values()].map(async ({ classeId, ueId, enseignantId, classeNom, classeNiveau }) => {
        const p = await this.calculerProgression(ueId, { classeIds: [classeId], du: filtres.du, au: filtres.au });
        const compter = (liste: ChapitreProgression[]): { total: number; nonTraites: number } =>
          liste.reduce(
            (acc, ch) => {
              if (ch.sousChapitres.length) {
                const sous = compter(ch.sousChapitres);
                return { total: acc.total + sous.total, nonTraites: acc.nonTraites + sous.nonTraites };
              }
              return { total: acc.total + 1, nonTraites: acc.nonTraites + (ch.statut === "non_commence" ? 1 : 0) };
            },
            { total: 0, nonTraites: 0 },
          );
        const { total, nonTraites } = compter(p.chapitres);
        const enseignant = await this.enseignants.findOne({ where: { id: enseignantId } });
        return {
          classe: { id: classeId, nom: classeNom, niveau: classeNiveau },
          ue: p.ue,
          enseignant: enseignant ? nomComplet(enseignant) : "-",
          taux: p.taux,
          heuresEffectuees: p.heuresEffectuees,
          chapitresNonTraites: nonTraites,
          chapitresTotal: total,
          seancesEffectuees: p.seancesEffectuees,
          seancesNonDocumentees: p.seancesNonDocumentees,
          fichesEnAttente: p.fichesEnAttente,
          fichesContestees: p.fichesContestees,
        };
      }),
    );
    return lignes.sort((a, b) => a.classe.nom.localeCompare(b.classe.nom) || a.ue.code.localeCompare(b.ue.code));
  }

  /** CU23, détail : la progression d'une UE pour une classe, accompagnée des séances effectuées et de leur
   * fiche (si rédigée) - vue « drill-down » depuis le tableau d'avancement. */
  async detailAvancement(ueId: string, classeId: string, filtres: { du?: string; au?: string }) {
    const progression = await this.calculerProgression(ueId, { classeIds: [classeId], du: filtres.du, au: filtres.au });

    const qb = this.seances
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.emploiDuTemps", "edt")
      .where("edt.ueId = :ueId AND edt.classeId = :classeId AND edt.statut = 'publie'", { ueId, classeId })
      .andWhere("s.statut = 'effectuee'");
    if (filtres.du) qb.andWhere("s.date >= :du", { du: filtres.du });
    if (filtres.au) qb.andWhere("s.date <= :au", { au: filtres.au });
    const seancesBrutes = await qb.orderBy("s.date", "DESC").getMany();

    const idsSeances = seancesBrutes.map((s) => s.id);
    const fichesTrouvees = idsSeances.length ? await this.fiches.find({ where: { seanceId: In(idsSeances) }, relations: RELATIONS_FICHE_VUE }) : [];
    const ficheParSeance = new Map(fichesTrouvees.map((f) => [f.seanceId, f]));
    const seancesCompletes = await this.seances.find({ where: { id: In(idsSeances) }, relations: RELATIONS_SEANCE_VUE });
    const seanceVueParId = new Map((await this.seanceVues.construire(seancesCompletes)).map((sv) => [sv.id, sv]));

    const seances = await Promise.all(
      seancesBrutes.map(async (s) => {
        const f = ficheParSeance.get(s.id);
        return { seance: seanceVueParId.get(s.id)!, fiche: f ? await this.versFicheVue(f) : null };
      }),
    );
    return { progression, seances };
  }

  // --- CU25 : assistant d'avancement ---
  /** Répond à une question libre sur l'avancement d'un cours, sur l'année en cours : l'enseignant n'interroge que ses
   * propres cours, la division des affaires pédagogiques tous les cours. Le modèle de langage rédige la réponse à
   * partir des chiffres calculés ici ; s'il ne répond pas, ou si sa réponse ne passe pas le contrôle, la réponse
   * calculée est renvoyée telle quelle. Aucun nom de personne n'est transmis au modèle. */
  async assistantAvancement(question: string, appelant: { enseignantId: string; estDirection: boolean }): Promise<ReponseAssistant & { source: "modele" | "calcul" }> {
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
      .select("edt.classeId", "classeId")
      .addSelect("edt.ueId", "ueId")
      .addSelect("s.heureDebut", "heureDebut")
      .addSelect("s.heureFin", "heureFin");
    if (annee) qb.andWhere("s.date <= :fin", { fin: annee.dateFin });
    const prevues = await qb.getRawMany<{ classeId: string; ueId: string; heureDebut: string; heureFin: string }>();
    const restantes = new Map<string, number>();
    for (const r of prevues) {
      const cle = `${r.classeId}:${r.ueId}`;
      restantes.set(cle, (restantes.get(cle) ?? 0) + (minutes(r.heureFin) - minutes(r.heureDebut)) / 60);
    }

    const completes: LigneAssistant[] = lignes.map((l) => ({ ...l, heuresRestantesPrevues: Math.round((restantes.get(`${l.classe.id}:${l.ue.id}`) ?? 0) * 10) / 10 }));
    const calcul = repondre(question, completes, appelant.estDirection);
    if (!this.modele.disponible || completes.length === 0) return { ...calcul, source: "calcul" };

    const cible = cibleUnique(question, completes);
    const detail = cible ? await this.detailPourModele(cible.ue.id, cible.classe.id, annee ? { du: annee.dateDebut, au: annee.dateFin } : {}) : null;
    const donnees = donneesPourModele(question, completes, cible, detail);
    const paragraphes = validerReponseModele(await this.modele.generer(CONSIGNE_MODELE, donnees), donnees);
    return paragraphes ? { paragraphes, suggestions: calcul.suggestions, source: "modele" } : { ...calcul, source: "calcul" };
  }

  /** Programme (chapitres et statut) et fiches signées d'un cours dans une classe, pour le modèle : ni nom, ni remarque. */
  private async detailPourModele(ueId: string, classeId: string, periode: { du?: string; au?: string }): Promise<DetailModele> {
    const progression = await this.calculerProgression(ueId, { classeIds: [classeId], ...periode });
    const aplatir = (liste: ChapitreProgression[]): { titre: string; statut: string }[] =>
      liste.flatMap((c) => [{ titre: c.titre, statut: c.statut }, ...aplatir(c.sousChapitres)]);

    const qb = this.seances
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("edt.ueId = :ueId AND edt.classeId = :classeId", { ueId, classeId })
      .select(["s.id", "s.date"]);
    if (periode.du) qb.andWhere("s.date >= :du", { du: periode.du });
    if (periode.au) qb.andWhere("s.date <= :au", { au: periode.au });
    const seances = await qb.getMany();
    const dateDe = new Map(seances.map((x) => [x.id, x.date]));
    const fiches = seances.length ? await this.fiches.find({ where: { seanceId: In(seances.map((x) => x.id)), statutSignature: "signe" }, relations: { chapitres: true } }) : [];
    return {
      chapitres: aplatir(progression.chapitres),
      fiches: fiches
        .map((f) => ({ date: dateDe.get(f.seanceId) ?? "", contenu: f.contenuTraite, chapitres: f.chapitres.map((c) => c.titre) }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    };
  }
}
