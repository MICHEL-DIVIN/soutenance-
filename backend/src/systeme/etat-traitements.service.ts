import { Injectable } from "@nestjs/common";

/** Traitements automatiques suivis par l'écran de surveillance. */
export const TRAITEMENTS = {
  cloture_seances: { libelle: "Clôture automatique des séances", frequence: "toutes les 5 secondes" },
  file_sms: { libelle: "Envoi de la file des SMS", frequence: "toutes les 5 secondes" },
  rappels: { libelle: "Rappels de séance (notifications)", frequence: "chaque minute" },
  purge: { libelle: "Purge des sessions et codes expirés", frequence: "chaque heure" },
  conservation: { libelle: "Purge des données de plus d'un an", frequence: "chaque jour, à partir de 3 h" },
  sauvegarde: { libelle: "Sauvegarde automatique des données", frequence: "chaque jour, à partir de 2 h" },
} as const;
export type Traitement = keyof typeof TRAITEMENTS;

export type EtatTraitement = { dernierSucces: Date | null; derniereErreur: Date | null; erreur: string | null };

/**
 * Dernier passage réussi et dernière erreur de chaque traitement, tenus en mémoire par l'instance du serveur :
 * ils repartent de zéro à chaque redémarrage, ce que l'écran indique avec l'heure de démarrage.
 */
@Injectable()
export class EtatTraitementsService {
  private readonly etats = new Map<Traitement, EtatTraitement>();

  succes(traitement: Traitement): void {
    const etat = this.lire(traitement);
    this.etats.set(traitement, { ...etat, dernierSucces: new Date() });
  }

  echec(traitement: Traitement, erreur: unknown): void {
    const etat = this.lire(traitement);
    this.etats.set(traitement, { ...etat, derniereErreur: new Date(), erreur: erreur instanceof Error ? erreur.message : String(erreur) });
  }

  lire(traitement: Traitement): EtatTraitement {
    return this.etats.get(traitement) ?? { dernierSucces: null, derniereErreur: null, erreur: null };
  }
}
