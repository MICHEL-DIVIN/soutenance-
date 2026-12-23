import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { PresenceEntity } from "../../pointage/entities/presence.entity.js";
import { ClasseEntity } from "../../planification/entities/classe.entity.js";
import { UeEntity } from "../../planification/entities/ue.entity.js";
import { SemestreAnneeEntity } from "../../planification/entities/semestre-annee.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { ajouterJours, lundiDe, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { periodeCourante } from "../../planification/regles.js";

const taux = (presents: number, total: number) => (total ? Math.round((presents / total) * 100) : 100);

/** `enseignantId` : les séances qu'il a assurées (titulaire du créneau, ou remplaçant désigné). */
export type FiltresTableauDeBord = { du?: string; au?: string; classeId?: string; ueId?: string; enseignantId?: string };

/** Porte `calculerTableauDeBord` de `lib/server/modules/restitution.ts` (CU22) - tableau de bord des présences,
 * Scolarité et Direction, filtrable par période/classe/UE. */
@Injectable()
export class TableauDeBordService {
  constructor(
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(SemestreAnneeEntity) private readonly semestres: Repository<SemestreAnneeEntity>,
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
  ) {}

  async obtenir(filtres: FiltresTableauDeBord = {}) {
    const aujourdhui = dateDuJour();
    const semestres = await this.semestres.find();
    const semestreCourant = periodeCourante(semestres, aujourdhui);
    const du = filtres.du ?? semestreCourant?.dateDebut ?? ajouterJours(aujourdhui, -30);
    const au = filtres.au ?? aujourdhui;
    const { classeId, ueId } = filtres;

    const qb = this.seances
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.emploiDuTemps", "edt")
      .leftJoinAndSelect("edt.classeAnnee", "ca")
      .where("s.statut = :statut", { statut: "effectuee" })
      .andWhere("s.date >= :du AND s.date <= :au", { du, au });
    if (classeId) qb.andWhere('ca."classeId" = :classeId', { classeId });
    if (ueId) qb.andWhere("edt.ueId = :ueId", { ueId });
    if (filtres.enseignantId) qb.andWhere("edt.enseignantId = :ens", { ens: filtres.enseignantId });
    const seances = await qb.getMany();

    const seanceParId = new Map(seances.map((s) => [s.id, s]));
    const seanceIds = seances.map((s) => s.id);
    const presences = seanceIds.length ? await this.presences.find({ where: { seanceId: In(seanceIds) } }) : [];

    const presents = presences.filter((p) => p.statut === "present").length;
    const nonJustifiees = presences.filter((p) => p.statut === "absent");

    const semaines = new Map<string, { p: number; t: number }>();
    for (const p of presences) {
      const seance = seanceParId.get(p.seanceId)!;
      const cle = lundiDe(seance.date);
      const cumul = semaines.get(cle) ?? { p: 0, t: 0 };
      cumul.t++;
      if (p.statut === "present") cumul.p++;
      semaines.set(cle, cumul);
    }

    const groupe = (cle: (seanceId: string) => string) => {
      const m = new Map<string, { p: number; t: number; nj: number }>();
      for (const p of presences) {
        const k = cle(p.seanceId);
        const c = m.get(k) ?? { p: 0, t: 0, nj: 0 };
        c.t++;
        if (p.statut === "present") c.p++;
        if (p.statut === "absent") c.nj++;
        m.set(k, c);
      }
      return m;
    };
    const parClasseMap = groupe((id) => seanceParId.get(id)!.emploiDuTemps.classeAnnee.classeId);
    const parUeMap = groupe((id) => seanceParId.get(id)!.emploiDuTemps.ueId);

    const absencesParEtudiant = new Map<string, number>();
    for (const p of nonJustifiees) absencesParEtudiant.set(p.etudiantId, (absencesParEtudiant.get(p.etudiantId) ?? 0) + 1);

    const [classesRef, uesRef] = await Promise.all([this.classes.find(), this.ues.find()]);

    const topAbsenceIds = [...absencesParEtudiant.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const etudiantIds = topAbsenceIds.map(([id]) => id);
    const [etudiantsRef, inscriptionsRef] = etudiantIds.length
      ? await Promise.all([this.etudiants.find({ where: { id: In(etudiantIds) } }), this.inscriptions.find({ where: { etudiantId: In(etudiantIds) }, relations: { classeAnnee: true }, order: { dateInscription: "DESC" } })])
      : [[], []];

    return {
      perimetre: { du, au, classeId: classeId ?? null, ueId: ueId ?? null },
      seancesEffectuees: seances.length,
      presences: presents,
      absences: presences.length - presents,
      absencesNonJustifiees: nonJustifiees.length,
      justificatifsEnAttente: presences.filter((p) => p.statutValidationJustificatif === "en_attente").length,
      taux: taux(presents, presences.length),
      tendance: [...semaines.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([semaine, c]) => ({ semaine, taux: taux(c.p, c.t) })),
      parClasse: [...parClasseMap.entries()]
        .map(([id, c]) => ({ id, nom: classesRef.find((k) => k.id === id)?.nom ?? "", taux: taux(c.p, c.t), absencesNonJustifiees: c.nj }))
        .sort((a, b) => a.nom.localeCompare(b.nom)),
      parUE: [...parUeMap.entries()]
        .map(([id, c]) => {
          const ue = uesRef.find((u) => u.id === id);
          return { id, code: ue?.code ?? "", nom: ue?.nom ?? "", taux: taux(c.p, c.t) };
        })
        .sort((a, b) => a.taux - b.taux),
      topAbsences: topAbsenceIds.map(([etudiantId, n]) => {
        const u = etudiantsRef.find((x) => x.id === etudiantId);
        const inscription = inscriptionsRef.find((i) => i.etudiantId === etudiantId);
        return {
          etudiantId,
          nom: u ? `${u.prenom} ${u.nom}` : "",
          classe: inscription?.classeAnnee.libelle ?? "",
          absencesNonJustifiees: n,
        };
      }),
    };
  }
}
