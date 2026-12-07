import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { PushService, type MessagePush } from "./push.service.js";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { SalleEntity } from "../planification/entities/salle.entity.js";
import { InscriptionEntity } from "../dossier/entities/inscription.entity.js";
import { PresenceEntity } from "../pointage/entities/presence.entity.js";
import { FicheDeCoursEntity } from "../suivi/entities/fiche-de-cours.entity.js";
import { BureauDeClasseEntity } from "../dossier/entities/bureau-de-classe.entity.js";
import { aujourdhui } from "../common/util/dates.js";

const RELATIONS = { emploiDuTemps: { ue: true, classe: true, semestre: true } } as const;

/** « lundi 20 octobre » - la date d'une séance telle qu'un étudiant la dit. */
function jour(dateIso: string): string {
  const [a, m, j] = dateIso.split("-").map(Number);
  return new Date(a, m - 1, j).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

function tronquer(texte: string, max = 120): string {
  return texte.length > max ? `${texte.slice(0, max - 1)}…` : texte;
}

/**
 * Traduit les événements qui comptent pour un étudiant ou un enseignant en notifications push : qui prévenir,
 * avec quel texte, et quel écran ouvrir au toucher. Chaque méthode s'appelle sans attendre (`void`) juste après
 * l'action qui la déclenche ; elle ne lève jamais d'erreur, l'action est déjà enregistrée.
 *
 * La Scolarité et la Direction ne sont pas concernées : elles travaillent sur le site web, sans application.
 */
/** Un motif trop long pour une notification est coupé proprement ; il reste lisible en entier dans l'application. */
function extrait(texte: string, max = 120): string {
  return texte.length <= max ? texte : `${texte.slice(0, max - 1).trimEnd()}…`;
}

@Injectable()
export class AvisPushService {
  private readonly logger = new Logger(AvisPushService.name);

  constructor(
    private readonly push: PushService,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(SalleEntity) private readonly salles: Repository<SalleEntity>,
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
    @InjectRepository(FicheDeCoursEntity) private readonly fiches: Repository<FicheDeCoursEntity>,
    @InjectRepository(BureauDeClasseEntity) private readonly bureaux: Repository<BureauDeClasseEntity>,
  ) {}

  /** CU14 : la Scolarité a validé ou refusé le justificatif d'une absence. */
  justificatifDecide(presenceId: string): Promise<void> {
    return this.sansErreur("justificatif", async () => {
      const p = await this.presences.findOne({ where: { id: presenceId }, relations: { seance: RELATIONS } });
      if (!p) return;
      const quoi = `${jour(p.seance.date)} en ${p.seance.emploiDuTemps.ue.nom}`;
      const valide = p.statutValidationJustificatif === "valide";
      await this.envoyer([p.etudiantId], {
        titre: valide ? "Justificatif validé" : "Justificatif refusé",
        corps: valide
          ? `Votre absence du ${quoi} est maintenant justifiée.`
          : `Votre justificatif pour l'absence du ${quoi} a été refusé${p.motifRefusJustificatif ? ` : « ${extrait(p.motifRefusJustificatif)} »` : "."}`,
        lien: "/etudiant/presences",
        type: "JUSTIFICATIF",
      });
    });
  }

  /** CU19/CU28/CU6 : une absence vient d'être enregistrée (clôture ou saisie de secours). */
  absenceEnregistree(presenceId: string): Promise<void> {
    return this.sansErreur("absence", async () => {
      const p = await this.presences.findOne({ where: { id: presenceId }, relations: { seance: RELATIONS } });
      if (!p || p.statut !== "absent") return;
      await this.envoyer([p.etudiantId], {
        titre: "Absence enregistrée",
        corps: `Vous êtes noté absent à la séance de ${p.seance.emploiDuTemps.ue.nom} du ${jour(p.seance.date)} (${p.seance.heureDebut}). Vous pouvez déposer un justificatif.`,
        lien: "/etudiant/presences",
        type: "ABSENCE",
      });
    });
  }

  /** CU5 : le délégué a soumis (ou corrigé) la fiche de cours d'une séance. */
  ficheASigner(ficheId: string): Promise<void> {
    return this.sansErreur("fiche à signer", async () => {
      const f = await this.fiches.findOne({ where: { id: ficheId }, relations: { seance: RELATIONS } });
      if (!f) return;
      const edt = f.seance.emploiDuTemps;
      await this.envoyer([f.signataireId], {
        titre: "Fiche de cours à signer",
        corps: `Le délégué de ${edt.classe.nom} a rédigé la fiche de ${edt.ue.nom} du ${jour(f.seance.date)}.`,
        lien: "/enseignant/fiches",
        type: "FICHE_A_SIGNER",
      });
    });
  }

  /** CU7 : l'enseignant a contesté la fiche ; le délégué qui l'a rédigée doit la corriger. */
  ficheContestee(ficheId: string): Promise<void> {
    return this.sansErreur("fiche contestée", async () => {
      const f = await this.fiches.findOne({ where: { id: ficheId }, relations: { seance: RELATIONS } });
      if (!f) return;
      const motif = f.motifContestation ? ` : « ${tronquer(f.motifContestation)} »` : ".";
      await this.envoyer([f.redacteurId], {
        titre: "Fiche de cours contestée",
        corps: `La fiche de ${f.seance.emploiDuTemps.ue.nom} du ${jour(f.seance.date)} est à corriger${motif}`,
        lien: "/etudiant/fiches-de-cours",
        type: "FICHE_CONTESTEE",
      });
    });
  }

  /** CU28 : la séance a été clôturée par le serveur à l'heure de fin, faute de clôture par l'enseignant. */
  clotureAutomatique(seanceId: string): Promise<void> {
    return this.sansErreur("clôture automatique", async () => {
      const s = await this.charger(seanceId);
      if (!s) return;
      await this.envoyer([s.remplacantId ?? s.emploiDuTemps.enseignantId], {
        titre: "Séance clôturée automatiquement",
        corps: `${s.emploiDuTemps.ue.nom}, ${s.emploiDuTemps.classe.nom}, ${jour(s.date)} : vérifiez les absences.`,
        lien: `/enseignant/seances/${s.id}`,
        type: "CLOTURE_AUTOMATIQUE",
      });
    });
  }

  /** Rappel automatique : la séance commence dans `minutes` minutes. Un seul rappel par personne (clé de l'avis). */
  rappelSeance(seanceId: string, minutes: number): Promise<void> {
    return this.sansErreur("rappel de séance", async () => {
      const s = await this.charger(seanceId);
      if (!s || s.statut !== "prevue") return;
      const salle = s.salleId ? await this.salles.findOne({ where: { id: s.salleId } }) : null;
      const message = {
        titre: `Prochain cours dans ${minutes} min`,
        corps: `${s.emploiDuTemps.ue.nom}, ${s.emploiDuTemps.classe.nom} à ${s.heureDebut}${salle ? `, salle ${salle.nom}` : ""}.`,
        type: "RAPPEL_SEANCE",
        cle: `rappel:${s.id}`,
      };
      await Promise.all([
        this.envoyer(await this.etudiantsDe(s), { ...message, lien: "/etudiant/emploi-du-temps" }),
        this.envoyer(this.enseignantsDe(s), { ...message, lien: `/enseignant/seances/${s.id}` }),
      ]);
    });
  }

  /** CU12 : séance annulée - la classe et l'enseignant sont prévenus. */
  seanceAnnulee(seanceId: string): Promise<void> {
    return this.sansErreur("séance annulée", async () => {
      const s = await this.charger(seanceId);
      if (!s) return;
      await this.prevenirSeance(s, "SEANCE_ANNULEE", "Séance annulée", `${s.emploiDuTemps.ue.nom} du ${jour(s.date)} (${s.heureDebut}-${s.heureFin}) n'aura pas lieu.`);
    });
  }

  /** CU12 : séance reportée à une autre date. */
  seanceReportee(origineId: string, nouvelleId: string): Promise<void> {
    return this.sansErreur("séance reportée", async () => {
      const [origine, nouvelle] = await Promise.all([this.charger(origineId), this.charger(nouvelleId)]);
      if (!origine || !nouvelle) return;
      // L'origine encore « prévue » est une séance non assurée : la nouvelle séance en est le rattrapage.
      const rattrapage = origine.statut === "prevue";
      await this.prevenirSeance(
        nouvelle,
        "SEANCE_REPORTEE",
        rattrapage ? "Séance de rattrapage" : "Séance reportée",
        rattrapage
          ? `${nouvelle.emploiDuTemps.ue.nom} du ${jour(origine.date)}, non assurée, est rattrapée le ${jour(nouvelle.date)} (${nouvelle.heureDebut}-${nouvelle.heureFin}).`
          : `${nouvelle.emploiDuTemps.ue.nom} du ${jour(origine.date)} est reportée au ${jour(nouvelle.date)} (${nouvelle.heureDebut}-${nouvelle.heureFin}).`,
      );
    });
  }

  /** CU13 : la séance change de salle. */
  salleChangee(seanceId: string): Promise<void> {
    return this.sansErreur("salle changée", async () => {
      const s = await this.charger(seanceId);
      if (!s?.salleId || s.date < aujourdhui()) return;
      const salle = await this.salles.findOne({ where: { id: s.salleId } });
      if (!salle) return;
      await this.prevenirSeance(s, "SALLE_CHANGEE", "Changement de salle", `${s.emploiDuTemps.ue.nom} du ${jour(s.date)} (${s.heureDebut}) aura lieu en salle ${salle.nom}.`);
    });
  }

  /** CU13 : un enseignant est désigné remplaçant d'une séance. */
  remplacantDesigne(seanceId: string): Promise<void> {
    return this.sansErreur("remplaçant désigné", async () => {
      const s = await this.charger(seanceId);
      if (!s?.remplacantId) return;
      await this.envoyer([s.remplacantId], {
        titre: "Séance à assurer",
        corps: `Vous assurez ${s.emploiDuTemps.ue.nom} pour ${s.emploiDuTemps.classe.nom}, le ${jour(s.date)} (${s.heureDebut}-${s.heureFin}).`,
        lien: `/enseignant/seances/${s.id}`,
        type: "REMPLACEMENT",
      });
    });
  }

  /** CU37 : un congé ou une session d'examens a annulé des séances déjà générées - un seul message par personne. */
  seancesSuspendues(seanceIds: string[], libelleEvenement: string): Promise<void> {
    return this.sansErreur("séances suspendues", async () => {
      if (seanceIds.length === 0) return;
      const seances = await this.seances.find({ where: { id: In(seanceIds) }, relations: RELATIONS });
      const parPersonne = new Map<string, { nombre: number; lien: string }>();
      const compter = (id: string, lien: string) => parPersonne.set(id, { nombre: (parPersonne.get(id)?.nombre ?? 0) + 1, lien });
      for (const s of seances) {
        for (const e of await this.etudiantsDe(s)) compter(e, "/etudiant/emploi-du-temps");
        for (const e of this.enseignantsDe(s)) compter(e, "/enseignant/seances");
      }
      await Promise.all(
        [...parPersonne].map(([id, { nombre, lien }]) =>
          this.envoyer([id], {
            titre: "Séances annulées",
            corps: `${libelleEvenement} : ${nombre} séance${nombre > 1 ? "s" : ""} de votre emploi du temps ${nombre > 1 ? "sont annulées" : "est annulée"}.`,
            lien,
            type: "SEANCES_SUSPENDUES",
          }),
        ),
      );
    });
  }

  // --- Rappels du soir (voir RappelsService) ---

  /** Au délégué et au sous-délégué en exercice : les séances effectuées aujourd'hui dans leur classe qui n'ont
   * pas encore de fiche de cours. Un seul rappel par personne et par jour (clé de l'avis). La rédaction n'a pas
   * d'heure limite : c'est un rappel, jamais une contrainte. */
  rappelerFichesDuJour(jour: string): Promise<void> {
    return this.sansErreur("rappel des fiches", async () => {
      const seances = await this.seances.find({ where: { date: jour, statut: "effectuee" }, relations: RELATIONS });
      if (seances.length === 0) return;
      const avecFiche = new Set((await this.fiches.find({ where: { seanceId: In(seances.map((s) => s.id)) }, select: { seanceId: true } })).map((f) => f.seanceId));
      const parClasse = new Map<string, { anneeId: string; ues: string[] }>();
      for (const s of seances) {
        if (avecFiche.has(s.id)) continue;
        const cle = s.emploiDuTemps.classeId;
        const entree = parClasse.get(cle) ?? { anneeId: s.emploiDuTemps.semestre.anneeId, ues: [] };
        entree.ues.push(s.emploiDuTemps.ue.nom);
        parClasse.set(cle, entree);
      }
      for (const [classeId, { anneeId, ues }] of parClasse) {
        const delegues = await this.deleguesEnExercice(classeId, anneeId);
        const n = ues.length;
        await this.envoyer(delegues, {
          titre: "Fiches de cours à rédiger",
          corps: `${n} séance${n > 1 ? "s" : ""} d'aujourd'hui ${n > 1 ? "attendent" : "attend"} encore sa fiche : ${[...new Set(ues)].join(", ")}. Vous pouvez la rédiger quand vous le souhaitez.`,
          lien: "/etudiant/fiches-de-cours",
          type: "RAPPEL_FICHE",
          cle: `rappel-fiches:${jour}`,
        });
      }
    });
  }

  /** À chaque étudiant noté absent aujourd'hui sans justificatif déposé : il peut en déposer un. Un seul rappel
   * par personne et par jour, toutes ses absences du jour réunies. */
  rappelerJustificatifsDuJour(jour: string): Promise<void> {
    return this.sansErreur("rappel des justificatifs", async () => {
      const absences = await this.presences
        .createQueryBuilder("p")
        .innerJoinAndSelect("p.seance", "s")
        .innerJoinAndSelect("s.emploiDuTemps", "edt")
        .innerJoinAndSelect("edt.ue", "ue")
        .where("s.date = :jour", { jour })
        .andWhere("p.statut = 'absent'")
        .andWhere(`p."statutValidationJustificatif" IS NULL`)
        .getMany();
      const parEtudiant = new Map<string, string[]>();
      for (const p of absences) parEtudiant.set(p.etudiantId, [...(parEtudiant.get(p.etudiantId) ?? []), p.seance.emploiDuTemps.ue.nom]);
      for (const [etudiantId, ues] of parEtudiant) {
        const n = ues.length;
        await this.envoyer([etudiantId], {
          titre: "Absence à justifier",
          corps: `Vous avez été noté absent à ${n} séance${n > 1 ? "s" : ""} aujourd'hui (${[...new Set(ues)].join(", ")}). Si vous aviez un motif, déposez un justificatif.`,
          lien: "/etudiant/presences",
          type: "RAPPEL_JUSTIFICATIF",
          cle: `rappel-justificatif:${jour}`,
        });
      }
    });
  }

  /** Délégué et sous-délégué en exercice : pour chaque rôle, l'élection la plus récente de la classe et de l'année. */
  private async deleguesEnExercice(classeId: string, anneeId: string): Promise<string[]> {
    const mandats = await this.bureaux.find({ where: { classeId, anneeId, role: In(["delegue", "sous_delegue"] as const) }, order: { dateElection: "DESC" } });
    const parRole = new Map<string, string>();
    for (const m of mandats) if (!parRole.has(m.role)) parRole.set(m.role, m.etudiantId);
    return [...parRole.values()];
  }

  // --- outils ---

  private charger(seanceId: string): Promise<SeanceEntity | null> {
    return this.seances.findOne({ where: { id: seanceId }, relations: RELATIONS });
  }

  /** Étudiants inscrits (actifs ou redoublants) dans la classe de la séance, pour l'année de son semestre. */
  private async etudiantsDe(s: SeanceEntity): Promise<string[]> {
    const lignes = await this.inscriptions.find({
      where: { classeId: s.emploiDuTemps.classeId, anneeId: s.emploiDuTemps.semestre.anneeId, statut: In(["actif", "redoublant"]) },
      select: { etudiantId: true },
    });
    return lignes.map((l) => l.etudiantId);
  }

  /** Le titulaire du créneau et, le cas échéant, le remplaçant désigné. */
  private enseignantsDe(s: SeanceEntity): string[] {
    return [s.emploiDuTemps.enseignantId, s.remplacantId].filter((id): id is string => Boolean(id));
  }

  /** Même nouvelle pour toute la classe (vers son emploi du temps) et pour le ou les enseignants (vers la séance). */
  private async prevenirSeance(s: SeanceEntity, type: string, titre: string, corps: string): Promise<void> {
    await Promise.all([
      this.envoyer(await this.etudiantsDe(s), { titre, corps, lien: "/etudiant/emploi-du-temps", type }),
      this.envoyer(this.enseignantsDe(s), { titre, corps, lien: `/enseignant/seances/${s.id}`, type }),
    ]);
  }

  private envoyer(destinataires: string[], message: MessagePush): Promise<void> {
    return this.push.envoyer(destinataires, message);
  }

  private async sansErreur(quoi: string, action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (erreur) {
      this.logger.warn(`Notification push « ${quoi} » non envoyée : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    }
  }
}
