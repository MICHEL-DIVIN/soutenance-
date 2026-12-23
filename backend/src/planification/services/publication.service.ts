import { Injectable } from "@nestjs/common";
import { DataSource, In } from "typeorm";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { EvenementAcademiqueEntity } from "../entities/evenement-academique.entity.js";
import { suspendLesCours } from "../entities/enums.js";
import { genererId } from "../../common/util/id-generator.js";
import { IntrouvableException } from "../../common/exceptions/domain-exception.js";
import { exigerAnneeOuverte } from "../../systeme/annee-ouverte.js";
import { compteDansLeVolume, dansValidite, datesDesSeances, dureeEnHeures, evenementConcerneSemestre, plafonnerAuVolume } from "../regles.js";
import { catalogueSemestres } from "./semestres-annee.js";

export type BilanPublication = { creneauxPublies: number; seancesCreees: number; datesSuspendues: number; horsVolume: number; libelle: string };

/**
 * Semestre.publier() : publication de l'emploi du temps d'un semestre d'une année (`semestres_annees`). Les créneaux
 * concernés sont ceux dont l'ECUE appartient à une UE de cette année et de ce semestre (RG3 : le créneau ne porte pas
 * de semestre, il se lit dans l'UE). Publie les créneaux au brouillon puis matérialise les séances manquantes de TOUS
 * ces créneaux entre les dates du semestre - idempotent, ne régénère jamais une date existante.
 *
 * Saute les dates couvertes par un congé ou une session d'examens/de rattrapage du calendrier académique qui concerne
 * la parité du semestre (ou tout le monde). Plafonnée au volume horaire : pour un ECUE et une classe, la génération
 * s'arrête dès que les séances prévues ou faites couvrent le volume de l'ECUE ; les dates restantes sont comptées dans
 * `horsVolume`.
 */
@Injectable()
export class PublicationService {
  constructor(private readonly dataSource: DataSource) {}

  async publier(semestreAnneeId: string): Promise<BilanPublication> {
    return this.dataSource.transaction(async (manager) => {
      const periode = await manager.getRepository(SemestreAnneeEntity).findOne({ where: { id: semestreAnneeId } });
      if (!periode) throw new IntrouvableException("Semestre de l'année introuvable.");
      await exigerAnneeOuverte(manager, periode.anneeId);
      const numero = (await catalogueSemestres(manager)).get(periode.semestreId)?.numero ?? 0;
      const annee = await manager.getRepository(AnneeAcademiqueEntity).findOne({ where: { id: periode.anneeId } });
      const libelle = `S${numero} ${annee?.libelle ?? ""}`.trim();

      const repoCreneaux = manager.getRepository(EmploiDuTempsEntity);
      const tousLesCreneaux = await repoCreneaux
        .createQueryBuilder("edt")
        .innerJoin("edt.ue", "ue")
        .innerJoin("ue.unite", "unite")
        .where("unite.anneeId = :anneeId", { anneeId: periode.anneeId })
        .andWhere("unite.semestreId = :semestreId", { semestreId: periode.semestreId })
        .getMany();
      const aPublier = tousLesCreneaux.filter((c) => c.statut === "brouillon").map((c) => c.id);
      if (aPublier.length) await repoCreneaux.update({ id: In(aPublier) }, { statut: "publie" });

      const repoSeances = manager.getRepository(SeanceEntity);
      const evenementsSuspendants = (await manager.getRepository(EvenementAcademiqueEntity).find({ where: { anneeId: periode.anneeId } }))
        .filter((e) => suspendLesCours(e.type) && evenementConcerneSemestre(e.semestresConcernes, numero));
      const suspendueA = (date: string) => evenementsSuspendants.some((e) => e.dateDebut <= date && date <= e.dateFin);

      const ueIds = [...new Set(tousLesCreneaux.map((c) => c.ueId))];
      const volumeParUe = new Map((ueIds.length ? await manager.getRepository(UeEntity).find({ where: { id: In(ueIds) } }) : []).map((u) => [u.id, u.volumeHoraire]));
      const seancesExistantes = tousLesCreneaux.length
        ? await repoSeances.find({ where: { emploiDuTempsId: In(tousLesCreneaux.map((c) => c.id)) }, select: { emploiDuTempsId: true, date: true, heureDebut: true, heureFin: true, statut: true } })
        : [];

      let seancesCreees = 0;
      let datesSuspendues = 0;
      let horsVolume = 0;

      // Le volume horaire se consomme par ECUE et par classe, tous créneaux confondus (deux cours par semaine,
      // changement d'enseignant) : on regroupe les créneaux avant de plafonner.
      const groupes = new Map<string, EmploiDuTempsEntity[]>();
      for (const creneau of tousLesCreneaux) {
        const cle = `${creneau.ueId}|${creneau.classeId}`;
        groupes.set(cle, [...(groupes.get(cle) ?? []), creneau]);
      }

      const maintenant = new Date();
      for (const creneaux of groupes.values()) {
        const idsDuGroupe = new Set(creneaux.map((c) => c.id));
        const dejaPlanifiees = seancesExistantes
          .filter((s) => idsDuGroupe.has(s.emploiDuTempsId) && compteDansLeVolume(s, maintenant))
          .reduce((t, s) => t + dureeEnHeures(s.heureDebut, s.heureFin), 0);

        const candidates: { creneau: EmploiDuTempsEntity; date: string; heureDebut: string; heureFin: string }[] = [];
        for (const creneau of creneaux) {
          const datesExistantes = new Set(seancesExistantes.filter((s) => s.emploiDuTempsId === creneau.id).map((s) => s.date));
          // Un créneau borné (changement d'enseignant) ne produit des séances que sur sa période de validité.
          for (const date of datesDesSeances(creneau.jour, periode.dateDebut, periode.dateFin)) {
            if (datesExistantes.has(date) || !dansValidite(creneau, date)) continue;
            if (suspendueA(date)) {
              datesSuspendues++;
              continue;
            }
            candidates.push({ creneau, date, heureDebut: creneau.heureDebut, heureFin: creneau.heureFin });
          }
        }

        const retenues = plafonnerAuVolume(candidates, dejaPlanifiees, volumeParUe.get(creneaux[0].ueId) ?? 0);
        horsVolume += candidates.length - retenues.length;
        for (const { creneau, date } of retenues) {
          await repoSeances.save(
            repoSeances.create({ id: genererId("sea"), emploiDuTempsId: creneau.id, date, heureDebut: creneau.heureDebut, heureFin: creneau.heureFin, statut: "prevue" }),
          );
          seancesCreees++;
        }
      }

      return { creneauxPublies: aPublier.length, seancesCreees, datesSuspendues, horsVolume, libelle };
    });
  }
}
