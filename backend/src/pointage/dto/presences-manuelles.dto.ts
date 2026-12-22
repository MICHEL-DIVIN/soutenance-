import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";

/** CU11 - saisie manuelle de secours, une ligne à la fois (l'enseignant pointe un étudiant après l'autre
 * depuis la feuille d'appel, web comme mobile). Jamais "absent_justifie" ici : seule la Scolarité régularise
 * une absence via `JustificatifsService.decider`. */
export class PresenceManuelleDto {
  @IsString()
  @IsNotEmpty()
  etudiantId!: string;

  @IsIn(["present", "absent"] as const)
  statut!: "present" | "absent";

  @IsOptional()
  @IsBoolean()
  sansTelephone?: boolean;
}
