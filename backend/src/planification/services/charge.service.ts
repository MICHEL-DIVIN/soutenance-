import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { minutes, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { periodeCourante } from "../regles.js";
import { creneauVue, RELATIONS_CRENEAU_VUE } from "./creneau-vue.js";

export type FiltresCharge = { semestreId?: string; departementId?: string };

/** Porte `chargeEnseignants` de `lib/server/modules/planification.ts` (CU32) : charge et disponibilité des
 * enseignants - UE dont chacun est titulaire, volume horaire prévu, créneaux publiés/provisoires. */
@Injectable()
export class ChargeService {
  constructor(
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
  ) {}

  async obtenir(filtres: FiltresCharge = {}) {
    const semestreId = filtres.semestreId ?? periodeCourante(await this.semestres.find(), dateDuJour())?.id;

    const [enseignants, ues, creneaux] = await Promise.all([
      // Tri en mémoire : `nom` est chiffré au repos sur UtilisateurEntity, pas de ORDER BY SQL possible dessus.
      this.enseignants.find().then((l) => l.sort((a, b) => a.nom.localeCompare(b.nom))),
      this.ues.find(),
      semestreId ? this.creneaux.find({ where: { semestreId }, relations: RELATIONS_CRENEAU_VUE }) : Promise.resolve([]),
    ]);

    const duree = (e: EmploiDuTempsEntity) => (minutes(e.heureFin) - minutes(e.heureDebut)) / 60;
    // Après un changement d'enseignant, le créneau de l'ancien est borné : il ne pèse plus dans sa charge une fois
    // terminé (repère : aujourd'hui, ramené dans les dates du semestre consulté).
    const semestre = semestreId ? await this.semestres.findOne({ where: { id: semestreId } }) : null;
    const jour = dateDuJour();
    const repere = !semestre ? jour : jour < semestre.dateDebut ? semestre.dateDebut : jour > semestre.dateFin ? semestre.dateFin : jour;
    const enCours = creneaux.filter((c) => !c.valableAu || c.valableAu >= repere);

    return enseignants
      .map((e) => {
        const uesDeLenseignant = ues.filter((ue) => ue.titulaireId === e.id && (!filtres.departementId || ue.departementId === filtres.departementId));
        const creneauxDeLenseignant = enCours.filter((c) => c.enseignantId === e.id);
        return {
          enseignant: { id: e.id, nom: e.nom, prenom: e.prenom, matricule: e.matricule, specialite: e.specialite, statutCompte: e.statutCompte },
          ues: uesDeLenseignant.map((ue) => ({ id: ue.id, code: ue.code, nom: ue.nom, volumeHoraire: ue.volumeHoraire })),
          volumePrevu: uesDeLenseignant.reduce((t, ue) => t + ue.volumeHoraire, 0),
          heuresHebdo: creneauxDeLenseignant.filter((c) => c.statut === "publie").reduce((t, c) => t + duree(c), 0),
          heuresHebdoProvisoires: creneauxDeLenseignant.filter((c) => c.statut === "brouillon").reduce((t, c) => t + duree(c), 0),
          creneaux: creneauxDeLenseignant.map((c) => creneauVue(c)),
        };
      })
      .filter((c) => !filtres.departementId || c.ues.length > 0 || c.creneaux.some((cr) => ues.find((ue) => ue.id === cr.ueId)?.departementId === filtres.departementId))
      .sort((a, b) => a.enseignant.nom.localeCompare(b.enseignant.nom));
  }
}
