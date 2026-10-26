import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { Response } from "express";
import { DomainException } from "../exceptions/domain-exception.js";
import { QueryFailedError } from "typeorm";
import { CODE_PG, codePostgres } from "../util/avec-contrainte-fk.js";

/**
 * Filtre global (voir `main.ts`) : transforme toute exception, qu'elle vienne de nos `DomainException`, d'une
 * `HttpException` standard de Nest (ex. levée par `ValidationPipe`, par `ThrottlerGuard`) ou d'une erreur
 * imprévue, en la même enveloppe JSON `{erreur, code}` que produisait `lib/server/facade.ts` côté Next.js —
 * c'est ce contrat que les deux clients existants (web, mobile) continuent d'attendre après la bascule.
 */
/** Refus de l'envoi de fichiers (multer, via Nest), en anglais d'origine : traduits pour l'utilisateur. */
const MESSAGES_ENVOI: Record<string, string> = {
  "File too large": "Fichier trop lourd : 5 Mo maximum par pièce.",
  "Too many files": "Trop de fichiers : un justificatif accepte au plus 5 pièces.",
  "Unexpected field": "Champ de fichier inattendu.",
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("Exception");

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof DomainException) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const corps = exception.getResponse();
      const message = this.messageDe(corps);
      response.status(status).json({ erreur: MESSAGES_ENVOI[message] ?? message, code: this.codeDe(status) });
      return;
    }

    // Filet de sécurité : une contrainte de la base qu'aucun contrôle applicatif n'a anticipée (doublon arrivé
    // entre deux requêtes simultanées, valeur mal formée) reste un refus explicite, jamais une erreur 500.
    const refus = this.refusDeLaBase(exception);
    if (refus) {
      this.logger.warn(`Contrainte de la base : ${exception instanceof Error ? exception.message : String(exception)}`);
      response.status(refus.status).json({ erreur: refus.erreur, code: refus.code });
      return;
    }

    // Erreur non anticipée : jamais de détail interne renvoyé au client, mais tracée côté serveur.
    this.logger.error(exception instanceof Error ? exception.stack : exception);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ erreur: "Erreur interne.", code: "ERREUR_INTERNE" });
  }

  private refusDeLaBase(exception: unknown): { status: number; erreur: string; code: string } | null {
    if (!(exception instanceof QueryFailedError)) return null;
    switch (codePostgres(exception)) {
      case CODE_PG.unicite:
      case CODE_PG.exclusion:
        return { status: HttpStatus.CONFLICT, erreur: "Cet enregistrement existe déjà.", code: "CONFLIT" };
      case CODE_PG.cleEtrangere:
      case CODE_PG.restriction:
        return { status: HttpStatus.CONFLICT, erreur: "Élément référencé introuvable, ou encore utilisé ailleurs.", code: "CONFLIT" };
      case CODE_PG.verification:
        return { status: HttpStatus.BAD_REQUEST, erreur: "Valeur incohérente : vérifiez les dates, les heures et les quantités saisies.", code: "INVALIDE" };
      case "22007": // format de date/heure invalide
      case "22008": // date/heure hors limites
      case "22P02": // représentation textuelle invalide
      case "22001": // texte trop long
        return { status: HttpStatus.BAD_REQUEST, erreur: "Valeur invalide.", code: "INVALIDE" };
      default:
        return null;
    }
  }

  private messageDe(corps: string | object): string {
    if (typeof corps === "string") return corps;
    const message = (corps as { message?: string | string[] }).message;
    if (Array.isArray(message)) return message[0] ?? "Requête invalide.";
    return message ?? "Requête invalide.";
  }

  private codeDe(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return "INVALIDE";
      case HttpStatus.UNAUTHORIZED:
        return "NON_AUTHENTIFIE";
      case HttpStatus.FORBIDDEN:
        return "INTERDIT";
      case HttpStatus.NOT_FOUND:
        return "INTROUVABLE";
      case HttpStatus.CONFLICT:
        return "CONFLIT";
      case HttpStatus.TOO_MANY_REQUESTS:
        return "TROP_DE_REQUETES";
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return "FICHIER_TROP_LOURD";
      default:
        return "ERREUR";
    }
  }
}
