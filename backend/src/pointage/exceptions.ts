import { DomainException } from "../common/exceptions/domain-exception.js";

export class QrInvalideException extends DomainException {
  constructor() {
    super(400, "QR invalide.", "QR_INVALIDE");
  }
}

export class QrExpireException extends DomainException {
  constructor() {
    super(400, "Ce QR a expiré, veuillez rescanner.", "QR_EXPIRE");
  }
}

export class SeanceNonEnCoursException extends DomainException {
  constructor() {
    super(400, "Cette séance n'est pas en cours : le QR n'est plus valide.", "SEANCE_NON_EN_COURS");
  }
}

export class PositionRequiseException extends DomainException {
  constructor() {
    super(400, "La position est requise pour se signaler présent.", "POSITION_REQUISE");
  }
}

export class HorsPerimetreException extends DomainException {
  constructor() {
    super(403, "Vous êtes hors du périmètre de l'établissement.", "HORS_PERIMETRE");
  }
}

export class AppareilNonReconnuException extends DomainException {
  constructor() {
    super(403, "Cet appareil n'est pas celui associé à votre compte. Contactez la scolarité.", "APPAREIL_NON_RECONNU");
  }
}

/** Un autre compte étudiant a déjà pinné cet appareil - empêche un même téléphone de valider deux comptes
 * différents (y compris en enchaînant deux scans hors ligne jamais vus en ligne). */
export class AppareilDejaUtiliseException extends DomainException {
  constructor() {
    super(409, "Cet appareil est déjà associé à un autre compte étudiant. Contactez la scolarité.", "APPAREIL_DEJA_UTILISE");
  }
}

export class EtudiantNonInscritException extends DomainException {
  constructor() {
    super(403, "Ce QR correspond à une séance d'une autre classe.", "AUTRE_CLASSE");
  }
}
