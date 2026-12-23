import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { CONDITION_SIGNATAIRE_SQL } from "../../suivi/contenus.js";
import { CONDITION_REDACTEUR_SQL } from "../../suivi/redacteur.js";
import { Between, IsNull, Repository } from "typeorm";
import { EmploiDuTempsEntity } from "../../planification/entities/emploi-du-temps.entity.js";
import { UeEntity } from "../../planification/entities/ue.entity.js";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { PresenceEntity } from "../../pointage/entities/presence.entity.js";
import { FicheDeCoursEntity } from "../../suivi/entities/fiche-de-cours.entity.js";
import { BureauDeClasseEntity } from "../../dossier/entities/bureau-de-classe.entity.js";
import { RELATIONS_SEANCE_VUE, SeanceVueService } from "../../planification/services/seance-vue.service.js";
import { combinerDateHeure, estNonAssuree } from "../../planification/regles.js";
import { ajouterJours, aujourdhui as dateDuJour, dateISO } from "../../common/util/dates.js";
import { AvisService, empreinte } from "../../push/avis.service.js";
import type { Role } from "../../auth/roles.js";

/** `cle` identifie la notification pour son état de lecture ; `lue` est faux tant que la personne ne l'a pas vue.
 * `titre` et `creeLe` n'existent que pour les avis enregistrés (push) ; les notifications calculées n'ont pas de date. */
export type Notification = { ton: "warning" | "danger" | "accent"; texte: string; lien: string; cle: string; lue: boolean; titre?: string; creeLe?: string };
type NotificationCalculee = Pick<Notification, "ton" | "texte" | "lien">;

const TON_PAR_TYPE: Record<string, Notification["ton"]> = {
  ABSENCE: "danger",
  FICHE_CONTESTEE: "danger",
  CLOTURE_AUTOMATIQUE: "danger",
  SEANCE_ANNULEE: "warning",
  SEANCES_SUSPENDUES: "warning",
  SALLE_CHANGEE: "warning",
  FICHE_A_SIGNER: "warning",
};

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const aujourdhui = () => dateDuJour();
/** Délai après l'heure de début au-delà duquel une séance non démarrée est signalée à la direction. */
const RETARD_DEMARRAGE_SIGNALE_MS = 15 * 60_000;

/** Porte `notifications` de `lib/server/modules/restitution.ts` (CU13, CU17) - fil de notifications, propre à
 * chaque rôle que porte l'utilisateur (cumulables, voir `deriverRoles`). */
@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
    @InjectRepository(FicheDeCoursEntity) private readonly fiches: Repository<FicheDeCoursEntity>,
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(BureauDeClasseEntity) private readonly bureaux: Repository<BureauDeClasseEntity>,
    private readonly seanceVues: SeanceVueService,
    private readonly avis: AvisService,
  ) {}

  /** Les avis enregistrés (push, rappels) puis les notifications d'état, chacun avec son état de lecture. */
  async pour(utilisateurId: string, roles: Role[]): Promise<Notification[]> {
    const [enregistres, calculees] = await Promise.all([this.avis.lister(utilisateurId), this.calculees(utilisateurId, roles)]);
    const cles = calculees.map((n) => empreinte(n.texte, n.lien));
    const lues = await this.avis.empreintesLues(utilisateurId, cles);
    return [
      ...enregistres.map((a): Notification => ({
        ton: TON_PAR_TYPE[a.type] ?? "accent",
        titre: a.titre,
        texte: a.corps,
        lien: a.lien,
        cle: a.id,
        lue: a.luLe !== null,
        creeLe: a.creeLe.toISOString(),
      })),
      ...calculees.map((n, i): Notification => ({ ...n, cle: cles[i], lue: lues.has(cles[i]) })),
    ];
  }

  /** La personne a ouvert ses notifications : tout ce qu'elle voit est désormais lu. */
  async marquerLues(utilisateurId: string, roles: Role[]): Promise<void> {
    const calculees = await this.calculees(utilisateurId, roles);
    await this.avis.marquerLus(utilisateurId, calculees.map((n) => empreinte(n.texte, n.lien)));
  }

  private async calculees(utilisateurId: string, roles: Role[]): Promise<NotificationCalculee[]> {
    const liste: NotificationCalculee[] = [];

    if (roles.includes("scolarite")) {
      const n = await this.presences.count({ where: { statutValidationJustificatif: "en_attente" } });
      if (n) liste.push({ ton: "warning", texte: `${pluriel(n, "justificatif")} d'absence en attente de traitement.`, lien: "/scolarite/justificatifs" });
    }

    if (roles.includes("direction")) {
      const brouillons = await this.creneaux.count({ where: { statut: "brouillon" } });
      if (brouillons) liste.push({ ton: "accent", texte: `${pluriel(brouillons, "créneau")} au brouillon, non publiés.`, lien: "/direction/emploi-du-temps" });
      const sansTitulaire = await this.ues.count({ where: { titulaireId: IsNull() } });
      if (sansTitulaire) liste.push({ ton: "warning", texte: `${pluriel(sansTitulaire, "UE")} sans enseignant titulaire.`, lien: "/direction/ues" });

      // Séances que l'enseignant n'a pas démarrées : en retard aujourd'hui (15 min après l'heure de début), puis
      // non assurées une fois l'heure de fin passée (7 derniers jours, filtre direct dans la page Séances).
      const maintenant = new Date();
      const prevues = await this.seances.find({ where: { statut: "prevue", date: Between(ajouterJours(aujourdhui(), -7), aujourdhui()) }, relations: RELATIONS_SEANCE_VUE });
      const nonAssurees = prevues.filter((s) => estNonAssuree(s, maintenant)).length;
      if (nonAssurees) {
        liste.push({ ton: "danger", texte: `${nonAssurees} séance${nonAssurees > 1 ? "s" : ""} non assurée${nonAssurees > 1 ? "s" : ""} ces 7 derniers jours.`, lien: "/direction/seances?statut=non_assuree" });
      }
      for (const s of prevues) {
        if (estNonAssuree(s, maintenant) || maintenant.getTime() < combinerDateHeure(s.date, s.heureDebut).getTime() + RETARD_DEMARRAGE_SIGNALE_MS) continue;
        const enseignant = s.remplacant ?? s.emploiDuTemps.enseignant;
        liste.push({
          ton: "warning",
          texte: `${s.emploiDuTemps.ue.nom} (${s.emploiDuTemps.classe.nom}) de ${s.heureDebut} pas encore démarrée par ${enseignant.prenom} ${enseignant.nom}.`,
          lien: "/direction/seances",
        });
      }
    }

    if (roles.includes("enseignant")) {
      const enCours = await this.seances.find({ where: { statut: "en_cours" }, relations: RELATIONS_SEANCE_VUE });
      for (const s of enCours.filter((s) => (s.remplacantId ?? s.emploiDuTemps.enseignantId) === utilisateurId)) {
        const vue = await this.seanceVues.une(s);
        liste.push({ ton: "accent", texte: `Séance en cours : ${vue.ue.nom}, ${s.heureDebut}-${s.heureFin}.`, lien: `/enseignant/seances/${s.id}` });
      }

      const aSigner = await this.fiches
        .createQueryBuilder("f")
        .innerJoin("f.seance", "s")
        .innerJoin("s.emploiDuTemps", "edt")
        .where(CONDITION_SIGNATAIRE_SQL, { enseignantId: utilisateurId })
        .andWhere("f.statutSignature = 'en_attente'")
        .getCount();
      if (aSigner) liste.push({ ton: "warning", texte: `${pluriel(aSigner, "fiche")} de cours à signer.`, lien: "/enseignant/fiches" });

      const depuis = ajouterJours(aujourdhui(), -7);
      const recentes = await this.seances.find({ where: { statut: "effectuee" }, relations: RELATIONS_SEANCE_VUE });
      for (const s of recentes) {
        if (s.date < depuis || (s.remplacantId ?? s.emploiDuTemps.enseignantId) !== utilisateurId) continue;
        const vue = await this.seanceVues.une(s);
        if (vue.clotureAutomatique) {
          liste.push({ ton: "danger", texte: `Séance ${vue.ue.nom} du ${s.date} clôturée automatiquement à ${s.heureFin} : vérifiez les absences.`, lien: `/enseignant/seances/${s.id}` });
        }
      }
    }

    if (roles.includes("etudiant")) {
      const estDelegue = (await this.bureaux.count({ where: { inscription: { etudiantId: utilisateurId } } })) > 0;
      if (estDelegue) {
        const contestees = await this.fiches
          .createQueryBuilder("f")
          .where(CONDITION_REDACTEUR_SQL, { etudiantId: utilisateurId })
          .andWhere("f.statutSignature = 'conteste'")
          .getCount();
        if (contestees) liste.push({ ton: "danger", texte: `${pluriel(contestees, "fiche")} de cours contestée${contestees > 1 ? "s" : ""} à corriger.`, lien: "/etudiant/fiches-de-cours" });
      }

      const depuis = ajouterJours(aujourdhui(), -7);
      const presencesRecentes = await this.presences.find({ where: { etudiantId: utilisateurId } });
      for (const p of presencesRecentes) {
        if (!p.dateValidationJustificatif || dateISO(p.dateValidationJustificatif) < depuis) continue;
        if (p.statutValidationJustificatif === "valide" || p.statutValidationJustificatif === "refuse") {
          const seance = await this.seances.findOne({ where: { id: p.seanceId } });
          liste.push({
            ton: p.statutValidationJustificatif === "valide" ? "accent" : "danger",
            texte:
              p.statutValidationJustificatif === "valide"
                ? `Justificatif validé pour l'absence du ${seance?.date}.`
                : `Justificatif refusé pour l'absence du ${seance?.date}${p.motifRefusJustificatif ? ` - motif : ${p.motifRefusJustificatif}` : "."}`,
            lien: "/etudiant/presences",
          });
        }
      }
    }

    return liste;
  }
}
