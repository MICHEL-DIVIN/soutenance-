import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { JournalActionEntity } from "./entities/journal-action.entity.js";
import { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import { genererId } from "../common/util/id-generator.js";

/** Actions tracées (RG41) : celles de l'administrateur et celles de tous les autres utilisateurs. Le libellé
 * est celui qu'affiche l'écran du journal. */
export const ACTIONS_JOURNAL = {
  compte_cree: "Compte créé",
  role_modifie: "Rôle administratif modifié",
  compte_suspendu: "Compte suspendu",
  compte_reactive: "Compte réactivé",
  activation_annulee: "Activation annulée",
  code_activation_remis: "Code d'activation remis",
  telephone_reinitialise: "Téléphone réinitialisé",
  mot_de_passe_reinitialise: "Mot de passe réinitialisé",
  session_fermee: "Session fermée",
  sessions_fermees: "Toutes les sessions fermées",
  parametre_modifie: "Paramètre modifié",
  sms_relances: "File des SMS relancée",
  sauvegarde_telechargee: "Sauvegarde téléchargée",
  sauvegarde_automatique: "Sauvegarde automatique",
  sauvegarde_restauree: "Sauvegarde restaurée",
  donnees_purgees: "Données de plus d'un an purgées",
  purge_donnees_echouee: "Purge des données échouée",
  annee_archivee: "Année académique archivée",
  presence_saisie: "Présence saisie à la main",
  justificatif_accepte: "Justificatif accepté",
  justificatif_refuse: "Justificatif refusé",
  inscriptions_importees: "Liste des inscriptions importée",
  creneau_ajoute: "Emploi du temps : créneau ajouté",
  creneau_modifie: "Emploi du temps : créneau modifié",
  creneau_supprime: "Emploi du temps : créneau supprimé",
  emploi_du_temps_publie: "Emploi du temps publié",
  seance_annulee: "Séance annulée",
  salle_seance_changee: "Salle d'une séance changée",
  remplacant_affecte: "Remplaçant affecté",
  classe_ajoutee: "Classe ajoutée",
  classe_modifiee: "Classe modifiée",
  classe_supprimee: "Classe supprimée",
  salle_ajoutee: "Salle ajoutée",
  salle_modifiee: "Salle modifiée",
  salle_supprimee: "Salle supprimée",
  ue_ajoutee: "UE ajoutée",
  ue_modifiee: "UE modifiée",
  ue_supprimee: "UE supprimée",
  ecue_ajoute: "ECUE ajouté",
  ecue_modifie: "ECUE modifié",
  ecue_supprime: "ECUE supprimé",
} as const;
export type ActionJournal = keyof typeof ACTIONS_JOURNAL;

/** Ce qu'il faut savoir de l'auteur : un utilisateur connecté, ou `null` pour l'ordonnanceur. */
export type AuteurAction = { id: string; identifiant: string; nom: string; prenom: string } | null;

export type EntreeJournalVue = {
  id: string;
  date: string;
  auteur: string;
  action: ActionJournal;
  libelle: string;
  cible: string | null;
  details: string | null;
};

/** Rôle administratif cumulé par un enseignant, avec les noms du mémoire. */
export function libelleRoleAdministratif(role: string | null | undefined): string {
  if (role === "Direction") return "division des affaires pédagogiques";
  if (role === "Gestionnaire de scolarité") return "division de la scolarité et des examens";
  return "aucun";
}

export function decrireCompte(compte: { identifiant: string; prenom: string; nom: string }): string {
  return `${compte.identifiant} (${compte.prenom} ${compte.nom})`;
}

@Injectable()
export class JournalService {
  private readonly logger = new Logger(JournalService.name);

  constructor(
    @InjectRepository(JournalActionEntity) private readonly journal: Repository<JournalActionEntity>,
    @InjectRepository(UtilisateurEntity) private readonly utilisateurs: Repository<UtilisateurEntity>,
  ) {}

  /** Même chose, quand on n'a sous la main que l'identifiant technique du compte visé. */
  async noterSurCompte(auteur: AuteurAction, action: ActionJournal, compteId: string, details: string | null = null): Promise<void> {
    const compte = await this.utilisateurs.findOne({ where: { id: compteId } }).catch(() => null);
    await this.noter(auteur, action, compte ? decrireCompte(compte) : compteId, details);
  }

  /**
   * Trace une action déjà faite. Une panne d'écriture du journal est signalée dans les journaux du serveur mais ne
   * fait pas échouer l'action, qui a déjà eu lieu : la renvoyer en erreur ferait croire à tort qu'elle n'a pas eu lieu.
   */
  async noter(auteur: AuteurAction, action: ActionJournal, cible: string | null, details: string | null = null): Promise<void> {
    try {
      await this.journal.insert({
        id: genererId("jrn"),
        auteurId: auteur?.id ?? null,
        auteur: auteur ? decrireCompte(auteur) : "système",
        action,
        cible,
        details,
      });
    } catch (erreur) {
      this.logger.error(`Action « ${action} » non inscrite au journal.`, erreur instanceof Error ? erreur.stack : erreur);
    }
  }

  /** Du plus récent au plus ancien, 500 lignes au plus. Filtre texte sur l'auteur, la cible et le détail. */
  async lister(filtres: { action?: string; recherche?: string; du?: string; au?: string }): Promise<EntreeJournalVue[]> {
    const requete = this.journal.createQueryBuilder("j").orderBy("j.date", "DESC").limit(500);
    if (filtres.action && filtres.action in ACTIONS_JOURNAL) requete.andWhere("j.action = :action", { action: filtres.action });
    if (filtres.du) requete.andWhere("j.date >= CAST(:du AS date)", { du: filtres.du });
    if (filtres.au) requete.andWhere("j.date < CAST(:au AS date) + 1", { au: filtres.au });
    if (filtres.recherche?.trim()) {
      requete.andWhere("(j.auteur ILIKE :m OR j.cible ILIKE :m OR j.details ILIKE :m)", { m: `%${filtres.recherche.trim()}%` });
    }
    const lignes = await requete.getMany();
    return lignes.map((l) => ({
      id: l.id,
      date: l.date.toISOString(),
      auteur: l.auteur,
      action: l.action as ActionJournal,
      libelle: ACTIONS_JOURNAL[l.action as ActionJournal] ?? l.action,
      cible: l.cible,
      details: l.details,
    }));
  }
}
