import { IsIn, IsNotEmpty, IsString } from "class-validator";
import { ROLE_BUREAU, type RoleBureau } from "../entities/bureau-de-classe.entity.js";
import { EstDate } from "../../common/validation/decorateurs.js";

export class CreerElectionDto {
  @IsString()
  @IsNotEmpty()
  classeId!: string;

  @IsString()
  @IsNotEmpty()
  anneeId!: string;

  @IsString()
  @IsNotEmpty()
  etudiantId!: string;

  @IsIn(ROLE_BUREAU)
  role!: RoleBureau;

  @EstDate()
  dateElection!: string;
}
