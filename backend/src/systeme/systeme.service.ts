import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DataSource } from "typeorm";
import type { EnvVariables } from "../config/env.validation.js";
import { ConflitException, IntrouvableException } from "../common/exceptions/domain-exception.js";
import { aujourdhui, estDateCalendrier } from "../common/util/dates.js";
import { AnneeAcademiqueEntity } from "../planification/entities/annee-academique.entity.js";
import { EtatTraitementsService, TRAITEMENTS, type Traitement } from "./etat-traitements.service.js";
import { JournalService, type AuteurAction } from "./journal.service.js";
import { STORAGE_PROVIDER, type StorageProvider } from "../storage/storage-provider.interface.js";

/** Tables laissées hors de la sauvegarde : elles se recréent seules et donneraient accès aux comptes. */
export const TABLES_NON_SAUVEGARDEES = ["migrations", "sessions", "codes_verification", "jetons_push"];

export type SurveillanceVue = {
  serveur: { demarreLe: string; versionNode: string; memoireMo: number };
  base: { ok: boolean; latenceMs: number | null; tailleMo: number | null };
  sms: {
    fournisseur: string | null;
    enAttente: number;
    sur7Jours: Record<string, number>;
    derniersEchecs: { id: string; date: string; objet: string; statut: string; tentatives: number; erreur: string | null }[];
  };
  traitements: { cle: Traitement; libelle: string; frequence: string; dernierSucces: string | null; derniereErreur: string | null; erreur: string | null }[];
};

export type AnneeVue = { id: string; libelle: string; dateDebut: string; dateFin: string; terminee: boolean; archiveeLe: string | null; archiveePar: string | null };

const DEMARRAGE = new Date();

/** RG45 : une sauvegarde automatique par jour, à partir de cette heure locale, gardée ce nombre de jours. */
export const HEURE_SAUVEGARDE_AUTOMATIQUE = 2;
export const JOURS_SAUVEGARDES_CONSERVEES = 14;

export type SauvegardeAutomatiqueVue = { date: string; faiteLe: string; details: string | null };

function cheminSauvegarde(date: string): string {
  return `sauvegardes/eduka-${date}.json`;
}

/** Surveillance (CU47), sauvegarde et archivage (CU48) : la marche de la plateforme, jamais ses données pédagogiques. */
@Injectable()
export class SystemeService {
  private readonly logger = new Logger(SystemeService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService<EnvVariables, true>,
    private readonly etats: EtatTraitementsService,
    private readonly journal: JournalService,
    @Inject(STORAGE_PROVIDER) private readonly stockage: StorageProvider,
  ) {}

  async surveillance(): Promise<SurveillanceVue> {
    let base: SurveillanceVue["base"] = { ok: false, latenceMs: null, tailleMo: null };
    try {
      const debut = Date.now();
      await this.dataSource.query("select 1");
      const latenceMs = Date.now() - debut;
      const [{ taille }] = (await this.dataSource.query(`SELECT pg_database_size(current_database())::bigint AS taille`)) as { taille: string }[];
      base = { ok: true, latenceMs, tailleMo: Math.round((Number(taille) / 1024 / 1024) * 10) / 10 };
    } catch {
      // base injoignable : l'écran l'affiche, le reste de la surveillance reste lisible
    }

    let sms: SurveillanceVue["sms"] = { fournisseur: this.config.get("CIRAS_SMS_FOURNISSEUR", { infer: true }) ?? null, enAttente: 0, sur7Jours: {}, derniersEchecs: [] };
    if (base.ok) {
      const parStatut = (await this.dataSource.query(`SELECT "statut", count(*)::int AS n FROM "envois_sms" WHERE "date" > now() - interval '7 days' GROUP BY "statut"`)) as { statut: string; n: number }[];
      const [{ n: enAttente }] = (await this.dataSource.query(`SELECT count(*)::int AS n FROM "envois_sms" WHERE "statut" = 'en_attente'`)) as { n: number }[];
      // Ni numéro ni contenu : un SMS peut porter un mot de passe temporaire ou un code.
      const echecs = (await this.dataSource.query(
        `SELECT "id", "date", "objet", "statut", "tentatives", "erreur" FROM "envois_sms" WHERE "statut" IN ('echec', 'bloque') ORDER BY "date" DESC LIMIT 10`,
      )) as { id: string; date: Date; objet: string; statut: string; tentatives: number; erreur: string | null }[];
      sms = {
        ...sms,
        enAttente,
        sur7Jours: Object.fromEntries(parStatut.map((l) => [l.statut, l.n])),
        derniersEchecs: echecs.map((e) => ({ ...e, date: new Date(e.date).toISOString() })),
      };
    }

    return {
      serveur: { demarreLe: DEMARRAGE.toISOString(), versionNode: process.version, memoireMo: Math.round(process.memoryUsage().rss / 1024 / 1024) },
      base,
      sms,
      traitements: (Object.keys(TRAITEMENTS) as Traitement[]).map((cle) => {
        const etat = this.etats.lire(cle);
        return {
          cle,
          ...TRAITEMENTS[cle],
          dernierSucces: etat.dernierSucces?.toISOString() ?? null,
          derniereErreur: etat.derniereErreur?.toISOString() ?? null,
          erreur: etat.erreur,
        };
      }),
    };
  }

  /**
   * Relance les SMS en attente : leur prochaine tentative est ramenée à maintenant, et l'ordonnanceur les envoie à
   * son passage suivant (5 secondes au plus). L'envoi n'est pas lancé ici, pour ne jamais doubler un SMS que
   * l'ordonnanceur serait en train d'envoyer. Un SMS en échec
   * définitif ne se renvoie pas : son contenu a été effacé s'il portait un mot de passe ou un code.
   */
  async relancerSms(auteur: AuteurAction): Promise<{ relances: number }> {
    const [, relances] = (await this.dataSource.query(`UPDATE "envois_sms" SET "prochaineTentative" = NULL WHERE "statut" = 'en_attente'`)) as [unknown, number];
    await this.journal.noter(auteur, "sms_relances", null, `${relances} SMS en attente relancé(s)`);
    return { relances };
  }

  /**
   * Export complet des données au format JSON, table par table, tel qu'en base : les champs chiffrés le restent
   * (la clé de chiffrement n'est jamais dans la sauvegarde). Sessions, codes et jetons push sont laissés de côté.
   */
  async sauvegarde(auteur: AuteurAction): Promise<{ nomFichier: string; contenu: string }> {
    const { genereeLe, contenu, tables, lignes } = await this.exporter();
    await this.journal.noter(auteur, "sauvegarde_telechargee", null, `${tables} tables, ${lignes} lignes`);
    return { nomFichier: `eduka-sauvegarde-${genereeLe.toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`, contenu };
  }

  /**
   * RG45 : sauvegarde automatique du jour, déposée dans le stockage de fichiers (Cloudinary, chiffrée avant
   * l'envoi), hors de la base. Appelée régulièrement par l'ordonnanceur : elle ne fait rien avant 2 h ni si celle
   * du jour existe déjà, ce qui rattrape une nuit où le serveur redémarrait. Le journal sert de registre : une
   * ligne par sauvegarde réussie. Au-delà des 14 plus récentes, les fichiers sont supprimés.
   */
  async sauvegardeAutomatique(maintenant = new Date()): Promise<"faite" | "deja_faite" | "trop_tot"> {
    if (maintenant.getHours() < HEURE_SAUVEGARDE_AUTOMATIQUE) return "trop_tot";
    const date = aujourdhui();
    if ((await this.datesSauvegardees(1)).includes(date)) return "deja_faite";
    const { contenu, tables, lignes } = await this.exporter();
    await this.stockage.enregistrer(cheminSauvegarde(date), Buffer.from(contenu, "utf-8"), "application/json");
    await this.journal.noter(null, "sauvegarde_automatique", date, `${tables} tables, ${lignes} lignes`);
    for (const ancienne of await this.datesSauvegardees(10, JOURS_SAUVEGARDES_CONSERVEES)) {
      await this.stockage.supprimer(cheminSauvegarde(ancienne)).catch((erreur: unknown) => {
        this.logger.warn(`Ancienne sauvegarde du ${ancienne} non supprimée : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
      });
    }
    return "faite";
  }

  /** Les sauvegardes automatiques encore conservées, de la plus récente à la plus ancienne. */
  async sauvegardesAutomatiques(): Promise<SauvegardeAutomatiqueVue[]> {
    const lignes = (await this.dataSource.query(
      `SELECT DISTINCT ON ("cible") "cible", "date", "details" FROM "journal_actions" WHERE "action" = 'sauvegarde_automatique' AND "cible" IS NOT NULL ORDER BY "cible" DESC, "date" ASC LIMIT $1`,
      [JOURS_SAUVEGARDES_CONSERVEES],
    )) as { cible: string; date: Date; details: string | null }[];
    return lignes.map((l) => ({ date: l.cible, faiteLe: new Date(l.date).toISOString(), details: l.details }));
  }

  async telechargerSauvegardeAutomatique(date: string, auteur: AuteurAction): Promise<{ nomFichier: string; contenu: Buffer }> {
    if (!estDateCalendrier(date) || !(await this.sauvegardesAutomatiques()).some((s) => s.date === date)) {
      throw new IntrouvableException("Aucune sauvegarde automatique conservée à cette date.");
    }
    const fichier = await this.stockage.lire(cheminSauvegarde(date));
    if (!fichier) throw new IntrouvableException("Le fichier de cette sauvegarde est introuvable dans le stockage.");
    await this.journal.noter(auteur, "sauvegarde_telechargee", null, `sauvegarde automatique du ${date}`);
    return { nomFichier: `eduka-sauvegarde-${date}.json`, contenu: fichier.contenu };
  }

  /** Dates (YYYY-MM-DD) des sauvegardes automatiques réussies, de la plus récente à la plus ancienne. */
  private async datesSauvegardees(nombre: number, aPartirDe = 0): Promise<string[]> {
    const lignes = (await this.dataSource.query(
      `SELECT DISTINCT "cible" FROM "journal_actions" WHERE "action" = 'sauvegarde_automatique' AND "cible" IS NOT NULL ORDER BY "cible" DESC LIMIT $1 OFFSET $2`,
      [nombre, aPartirDe],
    )) as { cible: string }[];
    return lignes.map((l) => l.cible);
  }

  private async exporter(): Promise<{ genereeLe: Date; contenu: string; tables: number; lignes: number }> {
    const tables = ((await this.dataSource.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`)) as { tablename: string }[])
      .map((t) => t.tablename)
      .filter((t) => !TABLES_NON_SAUVEGARDEES.includes(t));
    const [{ name: migration }] = (await this.dataSource.query(`SELECT "name" FROM "migrations" ORDER BY "id" DESC LIMIT 1`)) as { name: string }[];
    const donnees: Record<string, unknown[]> = {};
    let lignes = 0;
    for (const table of tables) {
      donnees[table] = (await this.dataSource.query(`SELECT * FROM "${table}"`)) as unknown[];
      lignes += donnees[table].length;
    }
    const genereeLe = new Date();
    const contenu = JSON.stringify({ application: "eduKa", genereeLe: genereeLe.toISOString(), schema: migration, tables: donnees });
    return { genereeLe, contenu, tables: tables.length, lignes };
  }

  async annees(): Promise<AnneeVue[]> {
    const jour = aujourdhui();
    const annees = await this.dataSource.getRepository(AnneeAcademiqueEntity).find({ order: { dateDebut: "DESC" } });
    return annees.map((a) => ({
      id: a.id,
      libelle: a.libelle,
      dateDebut: a.dateDebut,
      dateFin: a.dateFin,
      terminee: a.dateFin < jour,
      archiveeLe: a.archiveeLe?.toISOString() ?? null,
      archiveePar: a.archiveePar ?? null,
    }));
  }

  /** RG44 : seule une année terminée s'archive, et pour de bon. */
  async archiver(anneeId: string, auteur: AuteurAction): Promise<AnneeVue> {
    const depot = this.dataSource.getRepository(AnneeAcademiqueEntity);
    const annee = await depot.findOne({ where: { id: anneeId } });
    if (!annee) throw new IntrouvableException("Année académique introuvable.");
    if (annee.archiveeLe) throw new ConflitException("Cette année est déjà archivée.");
    if (annee.dateFin >= aujourdhui()) throw new ConflitException("Seule une année terminée peut être archivée.");
    annee.archiveeLe = new Date();
    annee.archiveePar = auteur?.identifiant ?? null;
    await depot.save(annee);
    await this.journal.noter(auteur, "annee_archivee", annee.libelle);
    return (await this.annees()).find((a) => a.id === annee.id)!;
  }
}
