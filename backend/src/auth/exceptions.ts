import { DomainException } from "../common/exceptions/domain-exception.js";

// Codes spécifiques à l'authentification/aux comptes, à côté du module qui les lève (voir la note de
// `domain-exception.ts`). Reproduisent exactement les codes déjà attendus par les clients web/mobile.

export class CompteNonActiveException extends DomainException {
  constructor() {
    super(403, "Ce compte n'a pas encore été activé.", "COMPTE_NON_ACTIVE");
  }
}

export class IdentifiantsIncorrectsException extends DomainException {
  constructor() {
    super(401, "Identifiant ou mot de passe incorrect.", "IDENTIFIANTS_INCORRECTS");
  }
}

export class CompteSuspenduException extends DomainException {
  constructor() {
    super(403, "Ce compte est suspendu.", "COMPTE_SUSPENDU");
  }
}

/** Le compte étudiant expire avec l'année académique de sa dernière inscription : la réinscription le rouvre. */
export class CompteExpireException extends DomainException {
  constructor() {
    super(403, "Votre compte a expiré avec la fin de l'année académique. Faites-vous réinscrire auprès de la division de la scolarité et des examens.", "COMPTE_EXPIRE");
  }
}

export class ClientNonAutoriseException extends DomainException {
  constructor() {
    super(403, "Ce type de compte ne peut pas se connecter depuis cette application.", "CLIENT_NON_AUTORISE");
  }
}

export class CodeInvalideException extends DomainException {
  constructor() {
    super(400, "Code invalide ou expiré.", "CODE_INVALIDE");
  }
}

export class SmsNonEnvoyeException extends DomainException {
  constructor(detail: string) {
    super(502, `Le SMS n'a pas pu être envoyé (${detail}).`, "SMS_NON_ENVOYE");
  }
}
