import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { UeAnneeEntity } from "../entities/ue-annee.entity.js";
import { minutes, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { IntrouvableException } from "../../common/exceptions/domain-exception.js";
import { creneauVue, RELATIONS_CRENEAU_VUE } from "./creneau-vue.js";
import { anneeDuCreneau, cleSemestreAnnee, periodesDuCreneau } from "./semestres-annee.js";

/** `ordre` : 1 = période des semestres impairs (S1, S3…), 2 = période des semestres pairs. */
export type FiltresCharge = { anneeId?: string; ordre?: 1 | 2; semestreAnneeId?: string };

/** Porte `chargeEnseignants` de `lib/server/modules/planification.ts` : charge et disponibilité des
 * enseignants - ECUE dont chacun est titulaire, volume horaire prévu, créneaux publiés/provisoires.
 *
 * La période consultée est une année + une parité (semestres impairs ou pairs) : elle réunit les semestres de licence
 * ET de master qui se déroulent ensemble, car un enseignant peut faire cours en L3 et en M1 la même semaine. Sans
 * filtre, c'est la période en cours (ou, à défaut, la prochaine). Le semestre d'un ECUE et d'un créneau se lit dans
 * l'UE de l'ECUE ; l'année d'un créneau dans sa classe de l'année. */
@Injectable()
export class ChargeService {
  constructor(
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
    @InjectRepository(SemestreAnneeEntity) private readonly semestresAnnees: Repository<SemestreAnneeEntity>,
    @InjectRepository(UeAnneeEntity) private readonly uesAnnees: Repository<UeAnneeEntity>,
  ) {}

  /** Année et parité de la période demandée, et les semestres datés qu'elle réunit. */
  private async periode(filtres: FiltresCharge, catalogue: Map<string, SemestreEntity>): Promise<{ anneeId: string; impairs: boolean; semestres: SemestreAnneeEntity[] } | null> {
    const tous = await this.semestresAnnees.find();
    const estImpair = (s: SemestreAnneeEntity) => (catalogue.get(s.semestreId)?.numero ?? 0) % 2 === 1;
    let reference: { anneeId: string; impairs: boolean } | null = null;
    if (filtres.semestreAnneeId) {
      const s = tous.find((x) => x.id === filtres.semestreAnneeId);
      if (!s) throw new IntrouvableException("Semestre de l'année introuvable.");
      reference = { anneeId: s.anneeId, impairs: estImpair(s) };
    } else if (filtres.anneeId) {
      reference = { anneeId: filtres.anneeId, impairs: (filtres.ordre ?? 1) === 1 };
    } else {
      const jour = dateDuJour();
      const s = tous.find((x) => x.dateDebut <= jour && jour <= x.dateFin) ?? tous.filter((x) => x.dateDebut > jour).sort((a, b) => a.dateDebut.localeCompare(b.dateDebut))[0];
      if (s) reference = { anneeId: s.anneeId, impairs: estImpair(s) };
    }
    if (!reference) return null;
    const { anneeId, impairs } = reference;
    return { anneeId, impairs, semestres: tous.filter((s) => s.anneeId === anneeId && estImpair(s) === impairs) };
  }

  async obtenir(filtres: FiltresCharge = {}) {
    const catalogue = new Map((await this.semestres.find()).map((s) => [s.id, s]));
    const periode = await this.periode(filtres, catalogue);
    // Un ECUE est dans la période si le semestre de son UE est de la parité de la période et que l'UE est ouverte
    // cette année-là ; un créneau, si le semestre de son UE est de cette parité et sa classe de cette année.
    const impairs = (semestreId: string) => (catalogue.get(semestreId)?.numero ?? 0) % 2 === 1;
    const ouvertures = periode ? await this.uesAnnees.find({ where: { anneeId: periode.anneeId } }) : [];
    const ouverteDansLaPeriode = new Set(ouvertures.map((o) => o.uniteId));
    const ecueDansLaPeriode = (ue: UeEntity) => !periode || (ouverteDansLaPeriode.has(ue.uniteId) && impairs(ue.unite.semestreId) === periode.impairs);

    const [enseignants, ues, creneaux] = await Promise.all([
      // Tri en mémoire : `nom` est chiffré au repos sur UtilisateurEntity, pas de ORDER BY SQL possible dessus.
      this.enseignants.find().then((l) => l.sort((a, b) => a.nom.localeCompare(b.nom))),
      this.ues.find({ relations: { unite: true } }),
      periode
        ? this.creneaux
            .find({ where: { classeAnnee: { anneeId: periode.anneeId } }, relations: RELATIONS_CRENEAU_VUE })
            .then((l) => l.filter((c) => anneeDuCreneau(c) === periode.anneeId && impairs(c.ue.unite.semestreId) === periode.impairs))
        : Promise.resolve([]),
    ]);

    const duree = (e: EmploiDuTempsEntity) => (minutes(e.heureFin) - minutes(e.heureDebut)) / 60;
    // Après un changement d'enseignant, le créneau de l'ancien est borné : il ne pèse plus dans sa charge une fois
    // terminé (repère : aujourd'hui, ramené dans les dates du semestre de ce créneau).
    const jour = dateDuJour();
    const datesParCle = new Map((periode?.semestres ?? []).map((s) => [cleSemestreAnnee(s.anneeId, s.semestreId), s]));
    const repere = (c: EmploiDuTempsEntity) => {
      const s = periodesDuCreneau(c, datesParCle)[0];
      return !s ? jour : jour < s.dateDebut ? s.dateDebut : jour > s.dateFin ? s.dateFin : jour;
    };
    const enCours = creneaux.filter((c) => !c.valableAu || c.valableAu >= repere(c));

    return enseignants
      .map((e) => {
        const uesDeLenseignant = ues.filter((ue) => ue.titulaireId === e.id && ecueDansLaPeriode(ue));
        const creneauxDeLenseignant = enCours.filter((c) => c.enseignantId === e.id);
        return {
          enseignant: { id: e.id, nom: e.nom, prenom: e.prenom, matricule: e.matricule, specialite: e.specialite, statutCompte: e.statutCompte },
          ues: uesDeLenseignant.map((ue) => ({
            id: ue.id,
            code: ue.code,
            nom: ue.nom,
            volumeHoraire: ue.volumeHoraire,
            uniteId: ue.uniteId,
            // `semestreIds` : le semestre de l'UE, en liste (forme d'avant, une UE n'a plus qu'un semestre).
            semestreId: ue.unite.semestreId,
            numeroSemestre: catalogue.get(ue.unite.semestreId)?.numero ?? null,
            semestreIds: [ue.unite.semestreId],
          })),
          volumePrevu: uesDeLenseignant.reduce((t, ue) => t + ue.volumeHoraire, 0),
          heuresHebdo: creneauxDeLenseignant.filter((c) => c.statut === "publie").reduce((t, c) => t + duree(c), 0),
          heuresHebdoProvisoires: creneauxDeLenseignant.filter((c) => c.statut === "brouillon").reduce((t, c) => t + duree(c), 0),
          creneaux: creneauxDeLenseignant.map((c) => creneauVue(c)),
        };
      })
      .sort((a, b) => a.enseignant.nom.localeCompare(b.enseignant.nom));
  }
}
