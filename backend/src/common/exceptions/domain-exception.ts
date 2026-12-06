import { HttpException } from "@nestjs/common";

/**
 * Base de toutes les erreurs métier de l'API. Porte toujours un `code` machine-readable en plus du message,
 * pour reproduire exactement l'enveloppe `{erreur, code}` que `lib/server/contexte.ts` produit aujourd'hui côté
 * Next.js - les deux clients (web et mobile) font déjà des branchements sur `code` (ex. `NON_AUTHENTIFIE`,
 * `MOT_DE_PASSE_A_CHANGER`), donc ce contrat ne doit pas changer pendant la bascule.
 *
 * Les sous-classes spécifiques à un module (ex. `HorsPerimetreException`, `QrExpireException`) sont ajoutées
 * au fil des phases, à côté du module qui les lève, plutôt que toutes définies ici d'un coup.
 */
export class DomainException extends HttpException {
  constructor(status: number, message: string, public readonly code: string) {
    super({ erreur: message, code }, status);
  }
}

export class NonAuthentifieException extends DomainException {
  constructor(message = "Authentification requise.") {
    super(401, message, "NON_AUTHENTIFIE");
  }
}

export class InterditException extends DomainException {
  constructor(message = "Action non autorisée.") {
    super(403, message, "INTERDIT");
  }
}

export class MotDePasseAChangerException extends DomainException {
  constructor() {
    super(403, "Le mot de passe doit être changé avant de continuer.", "MOT_DE_PASSE_A_CHANGER");
  }
}

export class IntrouvableException extends DomainException {
  constructor(message = "Ressource introuvable.") {
    super(404, message, "INTROUVABLE");
  }
}

export class InvalideException extends DomainException {
  constructor(message: string) {
    super(400, message, "INVALIDE");
  }
}

export class ConflitException extends DomainException {
  constructor(message: string) {
    super(409, message, "CONFLIT");
  }
}
