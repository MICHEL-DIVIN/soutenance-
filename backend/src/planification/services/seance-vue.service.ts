import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { SeanceEntity } from "../entities/seance.entity.js";
import { PresenceEntity } from "../../pointage/entities/presence.entity.js";
import { FicheDeCoursEntity } from "../../suivi/entities/fiche-de-cours.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { estNonAssuree, finDeSeance, nomComplet } from "../regles.js";

/** Relations qu'un `SeanceEntity` doit porter avant d'être passé à `construire`/`une` - sans elles, la vue
 * serait incomplète silencieusement plutôt que de planter, d'où cette constante partagée par les appelants.
 * L'année, la classe et la salle de la séance se lisent dans la classe de l'année du créneau
 * (`emploiDuTemps.classeAnnee`), son enseignant dans le créneau. */
export const RELATIONS_SEANCE_VUE = {
  emploiDuTemps: { ue: { unite: true }, classeAnnee: { salle: true }, enseignant: true },
} as const;

/**
 * Reconstruit `SeanceVue` (lib/api-types.ts) à partir d'entités déjà chargées avec `RELATIONS_SEANCE_VUE` -
 * porte `seanceVue` de `lib/server/vues.ts`. Fonctionne en LOT pour éviter le N+1 sur les listes (comptage
 * des présences, fiche associée, effectif inscrit) : à réserver aux endroits qui affichent plusieurs
 * séances à la fois (listes), `une()` restant un raccourci pratique pour un seul enregistrement.
 */
@Injectable()
export class SeanceVueService {
  constructor(
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
    @InjectRepository(FicheDeCoursEntity) private readonly fiches: Repository<FicheDeCoursEntity>,
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
  ) {}

  async une(seance: SeanceEntity) {
    return (await this.construire([seance]))[0];
  }

  async construire(seances: SeanceEntity[]) {
    if (seances.length === 0) return [];
    const ids = seances.map((s) => s.id);
    const [comptes, fichesDesSeances, inscritsParClasse] = await Promise.all([
      this.presences
        .createQueryBuilder("p")
        .select("p.seanceId", "seanceId")
        .addSelect("COUNT(*) FILTER (WHERE p.statut = 'present')", "presents")
        .addSelect("COUNT(*) FILTER (WHERE p.statut != 'present')", "absents")
        .where("p.seanceId IN (:...ids)", { ids })
        .groupBy("p.seanceId")
        .getRawMany<{ seanceId: string; presents: string; absents: string }>(),
      this.fiches.find({ where: { seanceId: In(ids) } }),
      this.inscritsParClasseDe(seances),
    ]);

    const comptesParSeance = new Map(comptes.map((c) => [c.seanceId, { presents: Number(c.presents), absents: Number(c.absents) }]));
    const ficheParSeanceId = new Map(fichesDesSeances.map((f) => [f.seanceId, f]));

    return seances.map((seance) => {
      const edt = seance.emploiDuTemps;
      const enseignant = edt.enseignant;
      const salle = edt.classeAnnee.salle;
      const fiche = ficheParSeanceId.get(seance.id) ?? null;
      const compte = comptesParSeance.get(seance.id) ?? { presents: 0, absents: 0 };

      return {
        id: seance.id,
        emploiDuTempsId: edt.id,
        date: seance.date,
        heureDebut: seance.heureDebut,
        heureFin: seance.heureFin,
        statut: seance.statut,
        nonAssuree: estNonAssuree(seance),
        ue: { id: edt.ue.id, code: edt.ue.code, nom: edt.ue.nom },
        classe: { id: edt.classeAnnee.classeId, nom: edt.classeAnnee.libelle, classeAnneeId: edt.classeAnneeId },
        anneeId: edt.classeAnnee.anneeId,
        salle: salle ? { id: salle.id, nom: salle.nom } : null,
        enseignant: { id: enseignant.id, nom: nomComplet(enseignant) },
        titulaire: { id: edt.enseignant.id, nom: nomComplet(edt.enseignant) },
        horodatageDemarrage: seance.horodatageDemarrage ? seance.horodatageDemarrage.toISOString() : null,
        horodatageCloture: seance.horodatageCloture ? seance.horodatageCloture.toISOString() : null,
        clotureAutomatique: seance.horodatageCloture !== null && seance.horodatageCloture.getTime() === finDeSeance(seance).getTime(),
        fiche: fiche ? { id: fiche.id, statut: fiche.statutSignature } : null,
        nbInscrits: inscritsParClasse.get(edt.classeAnneeId) ?? 0,
        nbPresents: compte.presents,
        nbAbsents: compte.absents,
      };
    });
  }

  /** Inscrits actifs (actif ou redoublant) de chaque classe de l'année des séances, en une requête. */
  private async inscritsParClasseDe(seances: SeanceEntity[]): Promise<Map<string, number>> {
    const ids = [...new Set(seances.map((s) => s.emploiDuTemps.classeAnneeId))];
    const lignes = await this.inscriptions
      .createQueryBuilder("i")
      .select("i.classeAnneeId", "classeAnneeId")
      .addSelect("COUNT(*)", "n")
      .where("i.classeAnneeId IN (:...ids)", { ids })
      .andWhere("i.statut IN ('actif', 'redoublant')")
      .groupBy("i.classeAnneeId")
      .getRawMany<{ classeAnneeId: string; n: string }>();
    return new Map(lignes.map((l) => [l.classeAnneeId, Number(l.n)]));
  }
}
