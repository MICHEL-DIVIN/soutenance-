import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { SeanceEntity } from "../entities/seance.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { PresenceEntity } from "../../pointage/entities/presence.entity.js";
import { FicheDeCoursEntity } from "../../suivi/entities/fiche-de-cours.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { estNonAssuree, finDeSeance, nomComplet } from "../regles.js";

/** Relations qu'un `SeanceEntity` doit porter avant d'être passé à `construire`/`une` - sans elles, la vue
 * serait incomplète silencieusement plutôt que de planter, d'où cette constante partagée par les appelants.
 * L'année de la séance se lit dans l'UE de son ECUE (`emploiDuTemps.ue.unite.anneeId`). */
export const RELATIONS_SEANCE_VUE = {
  emploiDuTemps: { ue: { unite: true }, classe: true, salle: true, enseignant: true },
  remplacant: true,
  salle: true,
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
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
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
    const anneeParUe = await this.anneesDesUes(seances);

    const [comptes, fichesDesSeances, inscritsParPaire] = await Promise.all([
      this.presences
        .createQueryBuilder("p")
        .select("p.seanceId", "seanceId")
        .addSelect("COUNT(*) FILTER (WHERE p.statut = 'present')", "presents")
        .addSelect("COUNT(*) FILTER (WHERE p.statut != 'present')", "absents")
        .where("p.seanceId IN (:...ids)", { ids })
        .groupBy("p.seanceId")
        .getRawMany<{ seanceId: string; presents: string; absents: string }>(),
      this.fiches.find({ where: { seanceId: In(ids) } }),
      this.inscritsParPaireDe(seances, anneeParUe),
    ]);

    const comptesParSeance = new Map(comptes.map((c) => [c.seanceId, { presents: Number(c.presents), absents: Number(c.absents) }]));
    const ficheParSeanceId = new Map(fichesDesSeances.map((f) => [f.seanceId, f]));

    return seances.map((seance) => {
      const edt = seance.emploiDuTemps;
      const enseignant = seance.remplacant ?? edt.enseignant;
      const salle = seance.salle ?? edt.salle;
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
        classe: { id: edt.classe.id, nom: edt.classe.nom },
        salle: { id: salle.id, nom: salle.nom, exceptionnelle: seance.salleId !== null },
        enseignant: { id: enseignant.id, nom: nomComplet(enseignant) },
        titulaire: { id: edt.enseignant.id, nom: nomComplet(edt.enseignant) },
        remplacant: seance.remplacant ? { id: seance.remplacant.id, nom: nomComplet(seance.remplacant) } : null,
        horodatageDemarrage: seance.horodatageDemarrage ? seance.horodatageDemarrage.toISOString() : null,
        horodatageCloture: seance.horodatageCloture ? seance.horodatageCloture.toISOString() : null,
        clotureAutomatique: seance.horodatageCloture !== null && seance.horodatageCloture.getTime() === finDeSeance(seance).getTime(),
        fiche: fiche ? { id: fiche.id, statut: fiche.statutSignature } : null,
        nbInscrits: inscritsParPaire.get(`${edt.classeId}:${anneeParUe.get(edt.ueId) ?? ""}`) ?? 0,
        nbPresents: compte.presents,
        nbAbsents: compte.absents,
      };
    });
  }

  /** Année de chaque ECUE (celle de son UE). Lue sur les relations déjà chargées ; à défaut, en une seule requête. */
  private async anneesDesUes(seances: SeanceEntity[]): Promise<Map<string, string>> {
    const resultat = new Map<string, string>();
    const manquantes = new Set<string>();
    for (const s of seances) {
      const ue = s.emploiDuTemps.ue;
      if (ue?.unite) resultat.set(ue.id, ue.unite.anneeId);
      else manquantes.add(s.emploiDuTemps.ueId);
    }
    if (manquantes.size > 0) {
      for (const ue of await this.ues.find({ where: { id: In([...manquantes]) }, relations: { unite: true } })) resultat.set(ue.id, ue.unite.anneeId);
    }
    return resultat;
  }

  private async inscritsParPaireDe(seances: SeanceEntity[], anneeParUe: Map<string, string>): Promise<Map<string, number>> {
    const paires = new Map<string, { classeId: string; anneeId: string }>();
    for (const s of seances) {
      const anneeId = anneeParUe.get(s.emploiDuTemps.ueId);
      if (anneeId) paires.set(`${s.emploiDuTemps.classeId}:${anneeId}`, { classeId: s.emploiDuTemps.classeId, anneeId });
    }
    const resultat = new Map<string, number>();
    for (const [cle, { classeId, anneeId }] of paires) {
      const lignes = await this.inscriptions.find({ where: { classeId, anneeId }, select: { statut: true } });
      resultat.set(cle, lignes.filter((l) => l.statut === "actif" || l.statut === "redoublant").length);
    }
    return resultat;
  }
}
