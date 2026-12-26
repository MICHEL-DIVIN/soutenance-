import { IsIn, IsNotEmpty, IsString, ValidateIf, MaxLength } from "class-validator";
import { ROLE_BUREAU, type RoleBureau } from "../entities/bureau-de-classe.entity.js";
import { EstDate } from "../../common/validation/decorateurs.js";

/** Élection au bureau de classe : l'élu est l'étudiant (`etudiantId`) ; sa classe et son année se lisent dans son
 * inscription pour l'année qui contient la date d'élection. L'ancienne forme `inscriptionId` reste acceptée : elle
 * désigne l'étudiant de cette inscription. L'un des deux est obligatoire. */
export class CreerElectionDto {
  @ValidateIf((o: CreerElectionDto) => o.inscriptionId === undefined)
  @IsString()
  @IsNotEmpty({ message: "Choisissez l'étudiant élu." })
  @MaxLength(64)
  etudiantId?: string;

  @ValidateIf((o: CreerElectionDto) => o.etudiantId === undefined)
  @IsString()
  @IsNotEmpty({ message: "Choisissez l'étudiant élu." })
  @MaxLength(64)
  inscriptionId?: string;

  @IsIn(ROLE_BUREAU)
  role!: RoleBureau;

  @EstDate()
  dateElection!: string;
}
