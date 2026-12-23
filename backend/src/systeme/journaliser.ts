import { CallHandler, ExecutionContext, Injectable, NestInterceptor, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { DataSource } from "typeorm";
import { from, lastValueFrom } from "rxjs";
import { JournalService, type ActionJournal } from "./journal.service.js";
import type { RequeteAuthentifiee } from "../auth/types.js";
import { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";

/**
 * Journal des actions de tous les utilisateurs (RG41, remarque du directeur de mémoire du 20 déc. 2026) :
 * une route marquée `@Journaliser(...)` inscrit son action au journal APRÈS sa réussite, avec son auteur.
 * Une requête refusée (400, 403, 409...) n'écrit rien : seule une action qui a eu lieu est tracée.
 */
export type ContexteJournal = {
  params: Record<string, string>;
  body: Record<string, unknown>;
  resultat: unknown;
  /** Ce que `avant` a lu, avant l'action (utile pour une suppression : l'objet n'existe plus après). */
  avant: string | null;
  decrire: Descripteur;
};

export type RegleJournal = {
  /** Action fixe, ou choisie d'après la requête (par exemple justificatif accepté ou refusé). */
  action: ActionJournal | ((c: ContexteJournal) => ActionJournal);
  /** Lu avant l'action (paramètres et corps seulement). */
  avant?: (c: Omit<ContexteJournal, "resultat" | "avant">) => Promise<string | null> | string | null;
  /** Cible lisible, calculée après l'action ; par défaut, ce que `avant` a lu. */
  cible?: (c: ContexteJournal) => Promise<string | null> | string | null;
  details?: (c: ContexteJournal) => Promise<string | null> | string | null;
};

export const JOURNALISER_KEY = "journaliser";
export const Journaliser = (regle: RegleJournal) => SetMetadata(JOURNALISER_KEY, regle);

const idDe = (resultat: unknown): string | null =>
  resultat && typeof resultat === "object" && "id" in resultat && typeof (resultat as { id: unknown }).id === "string" ? (resultat as { id: string }).id : null;

/** Descriptions lisibles des objets visés (noms, dates). */
export class Descripteur {
  constructor(private readonly ds: DataSource) {}

  private async une(sql: string, id: string | null | undefined): Promise<Record<string, string> | null> {
    if (!id) return null;
    const lignes = (await this.ds.query(sql, [id]).catch(() => [])) as Record<string, string>[];
    return lignes[0] ?? null;
  }

  idDe = idDe;

  async seance(id: string | null | undefined): Promise<string | null> {
    const l = await this.une(
      `SELECT u."nom" AS ecue, c."libelle" AS classe, s."date"::text AS date, s."heureDebut" AS heure
       FROM "seances" s JOIN "emplois_du_temps" e ON e."id" = s."emploiDuTempsId"
       JOIN "ues" u ON u."id" = e."ueId" JOIN "classes_annees" c ON c."id" = e."classeAnneeId" WHERE s."id" = $1`,
      id,
    );
    return l ? `${l.ecue}, ${l.classe}, ${l.date} ${String(l.heure).slice(0, 5)}` : (id ?? null);
  }

  async creneau(id: string | null | undefined): Promise<string | null> {
    const l = await this.une(
      `SELECT u."nom" AS ecue, c."libelle" AS classe, e."jour"::text AS jour, e."heureDebut" AS heure
       FROM "emplois_du_temps" e JOIN "ues" u ON u."id" = e."ueId" JOIN "classes_annees" c ON c."id" = e."classeAnneeId" WHERE e."id" = $1`,
      id,
    );
    return l ? `${l.ecue}, ${l.classe}, ${l.jour} ${String(l.heure).slice(0, 5)}` : (id ?? null);
  }

  async utilisateur(id: string | null | undefined): Promise<string | null> {
    if (!id) return null;
    // Nom et prénom sont chiffrés au repos : on passe par l'entité, qui les déchiffre.
    const u = await this.ds.getRepository(UtilisateurEntity).findOne({ where: { id } }).catch(() => null);
    return u ? `${u.identifiant} (${u.prenom} ${u.nom})` : id;
  }

  async presence(id: string | null | undefined): Promise<string | null> {
    const l = await this.une(`SELECT "etudiantId", "seanceId" FROM "presences" WHERE "id" = $1`, id);
    if (!l) return id ?? null;
    return `${await this.utilisateur(l.etudiantId)}, ${await this.seance(l.seanceId)}`;
  }

  async nom(
    table: "classes" | "classes_annees" | "salles" | "ues" | "unites_enseignement" | "semestres" | "semestres_annees" | "cycles" | "filieres" | "parcours" | "contenus_notionnels",
    id: string | null | undefined,
  ): Promise<string | null> {
    // Semestre du catalogue : « S5 (INFO-GL-S5) » ; semestre d'une année : « S5 (INFO-GL-S5) 2026-2027 » ; classe d'une
    // année : « L3 GL 2026-2027 ».
    if (table === "semestres") {
      const l = await this.une(`SELECT 'S' || s."numero" || ' (' || s."code" || ')' AS nom FROM "semestres" s WHERE s."id" = $1`, id);
      return l ? l.nom : (id ?? null);
    }
    if (table === "semestres_annees") {
      const l = await this.une(
        `SELECT 'S' || s."numero" || ' (' || s."code" || ') ' || a."libelle" AS nom FROM "semestres_annees" sa JOIN "semestres" s ON s."id" = sa."semestreId" JOIN "annees_academiques" a ON a."id" = sa."anneeId" WHERE sa."id" = $1`,
        id,
      );
      return l ? l.nom : (id ?? null);
    }
    if (table === "classes_annees") {
      const l = await this.une(`SELECT ca."libelle" || ' ' || a."libelle" AS nom FROM "classes_annees" ca JOIN "annees_academiques" a ON a."id" = ca."anneeId" WHERE ca."id" = $1`, id);
      return l ? l.nom : (id ?? null);
    }
    const colonne = table === "contenus_notionnels" ? "titre" : "nom";
    const l = await this.une(`SELECT "${colonne}" AS nom FROM "${table}" WHERE "id" = $1`, id);
    return l ? l.nom : (id ?? null);
  }
}

@Injectable()
export class JournaliserInterceptor implements NestInterceptor {
  private readonly decrire: Descripteur;

  constructor(
    private readonly reflector: Reflector,
    private readonly journal: JournalService,
    dataSource: DataSource,
  ) {
    this.decrire = new Descripteur(dataSource);
  }

  intercept(context: ExecutionContext, next: CallHandler) {
    const regle = this.reflector.get<RegleJournal | undefined>(JOURNALISER_KEY, context.getHandler());
    if (!regle || context.getType() !== "http") return next.handle();
    const requete = context.switchToHttp().getRequest<RequeteAuthentifiee & { params: Record<string, string>; body: Record<string, unknown> }>();
    const base = { params: requete.params ?? {}, body: (requete.body ?? {}) as Record<string, unknown>, decrire: this.decrire };
    return from(
      (async () => {
        const avant = regle.avant ? await Promise.resolve(regle.avant(base)).catch(() => null) : null;
        const resultat = await lastValueFrom(next.handle(), { defaultValue: undefined });
        const c: ContexteJournal = { ...base, resultat, avant };
        try {
          const cible = regle.cible ? await regle.cible(c) : avant;
          const details = regle.details ? await regle.details(c) : null;
          const u = requete.utilisateur;
          const action = typeof regle.action === "function" ? regle.action(c) : regle.action;
          await this.journal.noter(u ? { id: u.id, identifiant: u.identifiant, nom: u.nom, prenom: u.prenom } : null, action, cible, details);
        } catch {
          // Le journal ne fait jamais échouer une action déjà faite (voir JournalService.noter).
        }
        return resultat;
      })(),
    );
  }
}
