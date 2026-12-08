import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { minutes, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { periodeCouranteOuProchaine } from "../regles.js";
import { creneauVue, RELATIONS_CRENEAU_VUE } from "./creneau-vue.js";

export type FiltresCharge = { anneeId?: string; ordre?: 1 | 2; semestreId?: string; departementId?: string };

/** Porte `chargeEnseignants` de `lib/server/modules/planification.ts` (CU32) : charge et disponibilité des
 * enseignants - UE dont chacun est titulaire, volume horaire prévu, créneaux publiés/provisoires.
 *
 * La période consultée est une année + un rang (1re ou 2e période) : elle réunit le semestre de licence ET
 * celui de master de ce rang, car un enseignant peut faire cours en L3 et en M1 la même semaine. Sans filtre,
 * c'est la période en cours (ou, à défaut, la prochaine) de l'année en cours. Les UE comptées sont celles
 * de la période : S impairs en 1re période, S pairs en 2e (une UE sans semestre compte toujours). */
@Injectable()
export class ChargeService {
  constructor(
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
  ) {}

  /** Semestres (licence + master) de la période demandée. */
  private async semestresDeLaPeriode(filtres: FiltresCharge): Promise<{ semestres: SemestreEntity[]; ordre: number | null }> {
    const tous = await this.semestres.find();
    let reference: { anneeId: string; ordre: number } | null = null;
    if (filtres.semestreId) reference = tous.find((s) => s.id === filtres.semestreId) ?? null;
    else if (filtres.anneeId) reference = { anneeId: filtres.anneeId, ordre: filtres.ordre ?? 1 };
    else reference = periodeCouranteOuProchaine(tous, dateDuJour());
    if (!reference) return { semestres: [], ordre: null };
    const { anneeId, ordre } = reference;
    return { semestres: tous.filter((s) => s.anneeId === anneeId && s.ordre === ordre), ordre };
  }

  async obtenir(filtres: FiltresCharge = {}) {
    // L'ordre vient du filtre, pas des semestres trouvés : une période pas encore ouverte garde ses UE.
    const { semestres, ordre } = await this.semestresDeLaPeriode(filtres);

    const [enseignants, ues, creneaux] = await Promise.all([
      // Tri en mémoire : `nom` est chiffré au repos sur UtilisateurEntity, pas de ORDER BY SQL possible dessus.
      this.enseignants.find().then((l) => l.sort((a, b) => a.nom.localeCompare(b.nom))),
      this.ues.find(),
      semestres.length ? this.creneaux.find({ where: { semestreId: In(semestres.map((s) => s.id)) }, relations: RELATIONS_CRENEAU_VUE }) : Promise.resolve([]),
    ]);

    const duree = (e: EmploiDuTempsEntity) => (minutes(e.heureFin) - minutes(e.heureDebut)) / 60;
    // Après un changement d'enseignant, le créneau de l'ancien est borné : il ne pèse plus dans sa charge une fois
    // terminé (repère : aujourd'hui, ramené dans les dates du semestre de ce créneau).
    const jour = dateDuJour();
    const repere = (semestreId: string) => {
      const s = semestres.find((x) => x.id === semestreId);
      return !s ? jour : jour < s.dateDebut ? s.dateDebut : jour > s.dateFin ? s.dateFin : jour;
    };
    const enCours = creneaux.filter((c) => !c.valableAu || c.valableAu >= repere(c.semestreId));
    const deLaPeriode = (ue: UeEntity) => !ordre || ue.semestreLmd == null || ue.semestreLmd % 2 === (ordre === 1 ? 1 : 0);
    const duDepartement = (ue: UeEntity | undefined) => !!ue && ue.departementId === filtres.departementId;

    return enseignants
      .map((e) => {
        const uesDeLenseignant = ues.filter((ue) => ue.titulaireId === e.id && deLaPeriode(ue) && (!filtres.departementId || ue.departementId === filtres.departementId));
        const creneauxDeLenseignant = enCours.filter((c) => c.enseignantId === e.id);
        return {
          enseignant: { id: e.id, nom: e.nom, prenom: e.prenom, matricule: e.matricule, specialite: e.specialite, departementId: e.departementId ?? null, statutCompte: e.statutCompte },
          ues: uesDeLenseignant.map((ue) => ({ id: ue.id, code: ue.code, nom: ue.nom, volumeHoraire: ue.volumeHoraire, semestreLmd: ue.semestreLmd ?? null })),
          volumePrevu: uesDeLenseignant.reduce((t, ue) => t + ue.volumeHoraire, 0),
          heuresHebdo: creneauxDeLenseignant.filter((c) => c.statut === "publie").reduce((t, c) => t + duree(c), 0),
          heuresHebdoProvisoires: creneauxDeLenseignant.filter((c) => c.statut === "brouillon").reduce((t, c) => t + duree(c), 0),
          creneaux: creneauxDeLenseignant.map((c) => creneauVue(c)),
        };
      })
      // Département : ses membres, plus ceux qui y enseignent sans y être rattachés (vacataires, collègues).
      .filter((c) => !filtres.departementId || c.enseignant.departementId === filtres.departementId || c.ues.length > 0
        || c.creneaux.some((cr) => duDepartement(ues.find((ue) => ue.id === cr.ueId))))
      .sort((a, b) => a.enseignant.nom.localeCompare(b.enseignant.nom));
  }
}
