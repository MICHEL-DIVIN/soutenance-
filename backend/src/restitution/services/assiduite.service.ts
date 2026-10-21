import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { SemestreEntity } from "../../planification/entities/semestre.entity.js";
import { PresenceEntity } from "../../pointage/entities/presence.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { ajouterJours, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { periodeCourante } from "../../planification/regles.js";
import { SeanceVueService } from "../../planification/services/seance-vue.service.js";
import type { StatutPresence, ModeValidation, StatutJustificatif } from "../../pointage/entities/enums.js";

const taux = (presents: number, total: number) => (total ? Math.round((presents / total) * 100) : 100);

export type FiltresAssiduite = { du?: string; au?: string; classeId?: string; ueId?: string };

/** Porte `calculerAssiduiteCours` de `lib/server/modules/restitution.ts` (CU27) : historique nominatif des
 * présences, limité aux séances que l'enseignant a assurées (titulaire ou remplaçant). */
@Injectable()
export class AssiduiteService {
  constructor(
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
    private readonly seanceVues: SeanceVueService,
  ) {}

  async assiduiteCours(enseignantId: string, filtres: FiltresAssiduite = {}) {
    const aujourdhui = dateDuJour();
    const semestreCourant = periodeCourante(await this.semestres.find(), aujourdhui);
    const du = filtres.du ?? semestreCourant?.dateDebut ?? ajouterJours(aujourdhui, -30);
    const au = filtres.au ?? aujourdhui;

    const qb = this.seances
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
      .where("s.statut = 'effectuee'")
      .andWhere("s.date >= :du AND s.date <= :au", { du, au })
      .andWhere("(edt.enseignantId = :moi OR s.remplacantId = :moi)", { moi: enseignantId })
      .orderBy("s.date", "ASC")
      .addOrderBy("s.heureDebut", "ASC");
    if (filtres.classeId) qb.andWhere("edt.classeId = :classeId", { classeId: filtres.classeId });
    if (filtres.ueId) qb.andWhere("edt.ueId = :ueId", { ueId: filtres.ueId });

    const seances = await qb.getMany();
    const seanceIds = seances.map((s) => s.id);
    const presences = seanceIds.length ? await this.presences.find({ where: { seanceId: In(seanceIds) } }) : [];
    const etudiantIds = [...new Set(presences.map((p) => p.etudiantId))];
    const etudiantsRef = etudiantIds.length ? await this.etudiants.find({ where: { id: In(etudiantIds) } }) : [];

    const etudiants = etudiantIds
      .map((id) => {
        const u = etudiantsRef.find((x) => x.id === id)!;
        const cellules: Record<string, { statut: StatutPresence; mode: ModeValidation; sansTelephone: boolean; justificatif: StatutJustificatif | null } | null> = {};
        let presents = 0;
        let total = 0;
        for (const s of seances) {
          const p = presences.find((x) => x.seanceId === s.id && x.etudiantId === id);
          cellules[s.id] = p ? { statut: p.statut, mode: p.modeValidation, sansTelephone: p.sansTelephone, justificatif: p.statutValidationJustificatif } : null;
          if (p) {
            total++;
            if (p.statut === "present") presents++;
          }
        }
        return { id, nom: u.nom, prenom: u.prenom, matricule: u.matricule, cellules, taux: taux(presents, total) };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom));

    return { seances: await this.seanceVues.construire(seances), etudiants };
  }
}
