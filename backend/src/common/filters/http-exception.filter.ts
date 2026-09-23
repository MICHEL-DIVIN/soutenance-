import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { Response } from "express";
import { DomainException } from "../exceptions/domain-exception.js";

/**
 * Filtre global (voir `main.ts`) : transforme toute exception, qu'elle vienne de nos `DomainException`, d'une
 * `HttpException` standard de Nest (ex. levée par `ValidationPipe`, par `ThrottlerGuard`) ou d'une erreur
 * imprévue, en la même enveloppe JSON `{erreur, code}` que produisait `lib/server/facade.ts` côté Next.js —
 * c'est ce contrat que les deux clients existants (web, mobile) continuent d'attendre après la bascule.
 */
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
      response.status(status).json({ erreur: this.messageDe(corps), code: this.codeDe(status) });
      return;
    }

    // Erreur non anticipée : jamais de détail interne renvoyé au client, mais tracée côté serveur.
    this.logger.error(exception instanceof Error ? exception.stack : exception);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ erreur: "Erreur interne.", code: "ERREUR_INTERNE" });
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
      default:
        return "ERREUR";
    }
  }
}
