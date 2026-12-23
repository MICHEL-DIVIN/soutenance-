import { IsIn, IsNotEmpty, IsString } from "class-validator";
import { ROLE_BUREAU, type RoleBureau } from "../entities/bureau-de-classe.entity.js";
import { EstDate } from "../../common/validation/decorateurs.js";

/** Élection au bureau de classe : l'inscription de l'élu donne l'étudiant, la classe et l'année. */
export class CreerElectionDto {
  @IsString()
  @IsNotEmpty()
  inscriptionId!: string;

  @IsIn(ROLE_BUREAU)
  role!: RoleBureau;

  @EstDate()
  dateElection!: string;
}
