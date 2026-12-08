import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

export class CreerEnseignantDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  prenom!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  contact!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  specialite!: string;

  @IsOptional()
  @IsIn(["Gestionnaire de scolarité", "Direction"])
  roleAdministratif?: "Gestionnaire de scolarité" | "Direction";

  /** Département de rattachement : un enseignant appartient toujours à un département. */
  @IsString({ message: "Choisissez le département de l'enseignant." })
  @IsNotEmpty({ message: "Choisissez le département de l'enseignant." })
  departementId!: string;
}
