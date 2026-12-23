import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Brackets, DataSource, EntityManager, In, Repository } from "typeorm";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { SessionService } from "../../auth/services/session.service.js";
import { genererId } from "../../common/util/id-generator.js";
import { ajouterJours, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { chevauche, nomComplet, periodesSeRecouvrent, validitesSeRecouvrent } from "../regles.js";
import { cleDuCreneau, cleSemestreAnnee, cleVerrouCreneaux, RELATIONS_PERIODE_CRENEAU, semestresAnneeParCle } from "./semestres-annee.js";

export type DemandeTransfert = {
  remplacantId: string;
  /** Portée : un semestre d'une année (`semestres_annees.id`), ou toute une année académique (tous ses semestres). */
  semestreAnneeId?: string;
  anneeId?: string;
  /** Premier jour où le nouvel enseignant fait cours (au plus tôt demain). */
  aPartirDu: string;
  /** Restreint le transfert à une UE et/ou une classe. */
  ueId?: string;
  classeId?: string;
  /** Le nouvel enseignant devient aussi titulaire des UE concernées. */
  devenirTitulaire?: boolean;
};

export type BilanTransfert = { creneaux: number; seances: number; uesTitulaire: number };

/**
 * Changement d'enseignant sur une année ou un semestre, retrait d'un enseignant, suppression d'un compte sans
 * historique. Règle constante : le passé ne bouge jamais. Les séances déjà faites (ou datées d'avant le changement)
 * restent au nom de l'enseignant qui les a assurées ; seules les séances à venir passent au nouvel enseignant.
 *
 * Pour un créneau publié, le créneau d'origine est borné (`valableAu`) et un créneau jumeau, au nom du nouvel
 * enseignant, prend le relais (`valableDu`) : les séances à venir y sont rattachées telles quelles (même identifiant,
 * même date), et une nouvelle publication du semestre ne régénère rien en double.
 */
@Injectable()
export class AffectationsService {
  constructor(
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    private readonly sessions: SessionService,
    private readonly dataSource: DataSource,
  ) {}

  async transferer(enseignantId: string, demande: DemandeTransfert): Promise<BilanTransfert> {
    return this.dataSource.transaction((manager) => this.transfererDans(manager, enseignantId, demande));
  }

  private async transfererDans(manager: EntityManager, enseignantId: string, demande: DemandeTransfert): Promise<BilanTransfert> {
    const { remplacantId, aPartirDu } = demande;
    if (remplacantId === enseignantId) throw new InvalideException("Choisissez un autre enseignant que celui qui part.");
    if (!(aPartirDu > dateDuJour())) {
      throw new InvalideException("Le changement prend effet au plus tôt demain. Pour une séance d'aujourd'hui, désignez un remplaçant sur la séance elle-même.");
    }
    const repoEnseignants = manager.getRepository(EnseignantEntity);
    if (!(await repoEnseignants.exists({ where: { id: enseignantId } }))) throw new IntrouvableException("Enseignant introuvable.");
    const remplacant = await repoEnseignants.findOne({ where: { id: remplacantId } });
    if (!remplacant) throw new IntrouvableException("Le nouvel enseignant est introuvable.");
    if (remplacant.statutCompte === "suspendu") throw new ConflitException(`Le compte de ${nomComplet(remplacant)} est suspendu.`);

    const semestres = await this.semestresVises(manager, demande);
    if (semestres.length === 0) return { creneaux: 0, seances: 0, uesTitulaire: 0 };
    const visees = new Set(semestres.map((s) => cleSemestreAnnee(s.anneeId, s.semestreId)));

    // Le semestre d'un créneau se lit dans l'UE de son ECUE.
    const repoCreneaux = manager.getRepository(EmploiDuTempsEntity);
    const qb = repoCreneaux
      .createQueryBuilder("c")
      .innerJoinAndSelect("c.ue", "ue")
      .innerJoinAndSelect("ue.unite", "unite")
      .where("c.enseignantId = :enseignantId", { enseignantId })
      .andWhere('(c."valableAu" IS NULL OR c."valableAu" >= :aPartirDu)', { aPartirDu });
    if (demande.ueId) qb.andWhere("c.ueId = :ueId", { ueId: demande.ueId });
    if (demande.classeId) qb.andWhere("c.classeId = :classeId", { classeId: demande.classeId });
    const creneaux = (await qb.getMany()).filter((c) => visees.has(cleDuCreneau(c)));
    const periodes = await semestresAnneeParCle(manager, semestres.map((s) => s.anneeId));

    const repoSeances = manager.getRepository(SeanceEntity);
    let seancesTransferees = 0;
    const uesConcernees = new Set<string>(demande.ueId ? [demande.ueId] : []);

    for (const c of creneaux) {
      uesConcernees.add(c.ueId);
      // Même verrou que la création d'un créneau : deux écritures sur la même année et le même jour sont sérialisées.
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [cleVerrouCreneaux(c.ue.unite.anneeId, c.jour)]);
      const debut = c.valableDu && c.valableDu > aPartirDu ? c.valableDu : aPartirDu;
      await this.verifierDisponibilite(manager, remplacantId, c, periodes, { valableDu: debut, valableAu: c.valableAu });

      if (c.statut === "brouillon") {
        // Pas encore de séances : le créneau change simplement d'enseignant.
        c.enseignantId = remplacantId;
        await repoCreneaux.save(c);
        continue;
      }

      const aDeplacer = await repoSeances
        .createQueryBuilder("s")
        .where("s.emploiDuTempsId = :id", { id: c.id })
        .andWhere("s.date >= :aPartirDu", { aPartirDu })
        .andWhere("s.statut IN ('prevue', 'annulee')")
        .getMany();
      await this.verifierSeancesLibres(manager, remplacantId, aDeplacer);
      const passees = await repoSeances.createQueryBuilder("s").where("s.emploiDuTempsId = :id", { id: c.id }).andWhere("s.id NOT IN (:...ids)", { ids: [...aDeplacer.map((s) => s.id), "__aucune__"] }).getCount();

      let cible = c;
      if (passees === 0) {
        // Rien n'a encore eu lieu sur ce créneau : il change d'enseignant sans être dédoublé.
        c.enseignantId = remplacantId;
        await repoCreneaux.save(c);
      } else {
        const { ue: _ue, ...sansRelation } = c;
        cible = repoCreneaux.create({ ...sansRelation, id: genererId("edt"), enseignantId: remplacantId, valableDu: debut, valableAu: c.valableAu });
        c.valableAu = ajouterJours(debut, -1);
        await repoCreneaux.save(c);
        await repoCreneaux.save(cible);
      }
      for (const s of aDeplacer) {
        s.emploiDuTempsId = cible.id;
        // Le nouvel enseignant était déjà remplaçant de cette séance : il en devient simplement le titulaire.
        if (s.remplacantId === remplacantId) s.remplacantId = null;
      }
      await repoSeances.save(aDeplacer);
      seancesTransferees += aDeplacer.filter((s) => s.statut === "prevue").length;
    }

    let uesTitulaire = 0;
    if (demande.devenirTitulaire && uesConcernees.size > 0) {
      const res = await manager.getRepository(UeEntity).update({ id: In([...uesConcernees]), titulaireId: enseignantId }, { titulaireId: remplacantId });
      uesTitulaire = res.affected ?? 0;
    }
    return { creneaux: creneaux.length, seances: seancesTransferees, uesTitulaire };
  }

  /**
   * Retrait d'un enseignant (départ, fin de contrat) : ses cours à venir passent à un autre enseignant, il perd ses
   * titularisations et son compte est suspendu. Son historique (séances faites, fiches signées) reste intact.
   * Sans successeur, le retrait n'est possible que s'il n'a plus aucune séance à venir.
   */
  async retirer(enseignantId: string, demande: { remplacantId?: string; aPartirDu: string }): Promise<BilanTransfert & { remplacementsLiberes: number }> {
    const bilan = await this.dataSource.transaction(async (manager) => {
      const enseignant = await manager.getRepository(EnseignantEntity).findOne({ where: { id: enseignantId } });
      if (!enseignant) throw new IntrouvableException("Enseignant introuvable.");
      const { aPartirDu } = demande;
      if (!(aPartirDu > dateDuJour())) throw new InvalideException("Le retrait prend effet au plus tôt demain.");

      let transfert: BilanTransfert = { creneaux: 0, seances: 0, uesTitulaire: 0 };
      const semestres = await manager.getRepository(SemestreAnneeEntity).createQueryBuilder("s").where('s."dateFin" >= :aPartirDu', { aPartirDu }).getMany();
      if (demande.remplacantId) {
        for (const s of semestres) {
          const b = await this.transfererDans(manager, enseignantId, { remplacantId: demande.remplacantId, semestreAnneeId: s.id, aPartirDu, devenirTitulaire: true });
          transfert = { creneaux: transfert.creneaux + b.creneaux, seances: transfert.seances + b.seances, uesTitulaire: transfert.uesTitulaire + b.uesTitulaire };
        }
      } else {
        const aVenir = await manager
          .getRepository(SeanceEntity)
          .createQueryBuilder("s")
          .innerJoin("s.emploiDuTemps", "edt")
          .where("edt.enseignantId = :id AND s.remplacantId IS NULL", { id: enseignantId })
          .andWhere("s.date >= :aPartirDu AND s.statut = 'prevue'", { aPartirDu })
          .getCount();
        if (aVenir > 0) {
          throw new ConflitException(`Cet enseignant a encore ${aVenir} séance${aVenir > 1 ? "s" : ""} à venir : choisissez l'enseignant qui reprend ses cours.`);
        }
        // Créneaux encore au brouillon : jamais publiés, ils disparaissent avec lui.
        if (semestres.length > 0) {
          const visees = new Set(semestres.map((s) => cleSemestreAnnee(s.anneeId, s.semestreId)));
          const brouillons = (await manager.getRepository(EmploiDuTempsEntity).find({ where: { enseignantId, statut: "brouillon" }, relations: RELATIONS_PERIODE_CRENEAU }))
            .filter((c) => visees.has(cleDuCreneau(c)));
          if (brouillons.length > 0) await manager.getRepository(EmploiDuTempsEntity).delete({ id: In(brouillons.map((c) => c.id)) });
        }
        const res = await manager.getRepository(UeEntity).update({ titulaireId: enseignantId }, { titulaireId: null });
        transfert.uesTitulaire = res.affected ?? 0;
      }

      // Les séances qu'il devait assurer en remplacement reviennent à leur titulaire.
      const liberes = await manager
        .getRepository(SeanceEntity)
        .createQueryBuilder()
        .update()
        .set({ remplacantId: null })
        .where('"remplacantId" = :id AND "date" >= :aPartirDu AND "statut" = \'prevue\'', { id: enseignantId, aPartirDu })
        .execute();

      enseignant.statutCompte = "suspendu";
      await manager.save(enseignant);
      return { ...transfert, remplacementsLiberes: liberes.affected ?? 0 };
    });
    await this.sessions.supprimerToutesDe(enseignantId);
    return bilan;
  }

  /**
   * Suppression définitive : seulement pour un compte qui n'a laissé aucune trace (créé par erreur, en double). Dès
   * qu'il a un créneau ou une séance faite en remplacement (donc des fiches qu'il a signées), on le retire (compte suspendu) : le
   * supprimer effacerait qui a fait cours.
   */
  async supprimer(enseignantId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      if (!(await manager.getRepository(EnseignantEntity).exists({ where: { id: enseignantId } }))) throw new IntrouvableException("Enseignant introuvable.");
      const traces = await Promise.all([
        manager.getRepository(EmploiDuTempsEntity).count({ where: { enseignantId } }),
        manager.getRepository(SeanceEntity).count({ where: { remplacantId: enseignantId } }),
      ]);
      if (traces.some((n) => n > 0)) {
        throw new ConflitException("Cet enseignant a déjà des cours dans l'emploi du temps ou un historique : retirez-le plutôt (ses cours passent à un autre enseignant et son compte est suspendu).");
      }
      await manager.getRepository(UeEntity).update({ titulaireId: enseignantId }, { titulaireId: null });
      await manager.getRepository(EnseignantEntity).delete({ id: enseignantId });
    });
    await this.sessions.supprimerToutesDe(enseignantId);
  }

  private async semestresVises(manager: EntityManager, demande: DemandeTransfert): Promise<SemestreAnneeEntity[]> {
    const repo = manager.getRepository(SemestreAnneeEntity);
    if (demande.semestreAnneeId) {
      const s = await repo.findOne({ where: { id: demande.semestreAnneeId } });
      if (!s) throw new IntrouvableException("Semestre de l'année introuvable.");
      return s.dateFin >= demande.aPartirDu ? [s] : [];
    }
    if (demande.anneeId) {
      const liste = await repo.find({ where: { anneeId: demande.anneeId } });
      if (liste.length === 0) throw new IntrouvableException("Aucun semestre n'est ouvert dans cette année académique.");
      return liste.filter((s) => s.dateFin >= demande.aPartirDu);
    }
    throw new InvalideException("Précisez l'année ou le semestre concerné.");
  }

  /** Le nouvel enseignant n'a pas déjà un cours à la même heure, le même jour, dans un semestre de la même année qui se
   * déroule en même temps (licence et master compris), sur la même période de validité. */
  private async verifierDisponibilite(
    manager: EntityManager,
    remplacantId: string,
    c: EmploiDuTempsEntity,
    periodes: Map<string, SemestreAnneeEntity>,
    validite: { valableDu: string | null; valableAu: string | null },
  ): Promise<void> {
    const dates = periodes.get(cleDuCreneau(c));
    const siens = (await manager.getRepository(EmploiDuTempsEntity).find({ where: { enseignantId: remplacantId, jour: c.jour }, relations: { classe: true, ...RELATIONS_PERIODE_CRENEAU } }))
      .filter((x) => x.ue.unite.anneeId === c.ue.unite.anneeId);
    const memeMoment = (x: EmploiDuTempsEntity) => {
      const autres = periodes.get(cleDuCreneau(x));
      return !dates || !autres || periodesSeRecouvrent(dates, autres);
    };
    const conflit = siens.find((x) => memeMoment(x) && chevauche(c, x) && validitesSeRecouvrent(validite, x));
    if (conflit) {
      throw new ConflitException(`Le nouvel enseignant a déjà cours le ${c.jour} de ${conflit.heureDebut} à ${conflit.heureFin} (${conflit.classe.nom}) : changez d'abord ce créneau.`);
    }
  }

  /** Aucune des séances transférées ne tombe sur une séance que le nouvel enseignant assure déjà (remplacement compris). */
  private async verifierSeancesLibres(manager: EntityManager, remplacantId: string, seances: SeanceEntity[]): Promise<void> {
    const aFaire = seances.filter((s) => s.statut === "prevue");
    if (aFaire.length === 0) return;
    const occupees = await manager
      .getRepository(SeanceEntity)
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("s.date IN (:...dates)", { dates: [...new Set(aFaire.map((s) => s.date))] })
      .andWhere("s.statut IN ('prevue', 'en_cours')")
      .andWhere("s.id NOT IN (:...ids)", { ids: aFaire.map((s) => s.id) })
      .andWhere(new Brackets((w) => w.where("s.remplacantId = :r", { r: remplacantId }).orWhere("(edt.enseignantId = :r AND s.remplacantId IS NULL)", { r: remplacantId })))
      .getMany();
    const conflit = aFaire.find((s) => occupees.some((o) => o.date === s.date && chevauche(s, o)));
    if (conflit) throw new ConflitException(`Le nouvel enseignant a déjà une séance le ${conflit.date} à ${conflit.heureDebut} : réglez d'abord ce conflit.`);
  }
}
