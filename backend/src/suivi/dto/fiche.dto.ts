import { IsArray, IsNotEmpty, IsOptional, IsString } from "class-validator";

/**
 * CU2. `contenuTraite` : le texte libre rédigé par le délégué (obligatoire). `contenuIds` : les contenus notionnels
 * de l'ECUE cochés (facultatifs) ; le serveur écrit une ligne « • titre » par contenu coché en tête du contenu traité.
 */
export class SoumettreFicheDto {
  @IsString()
  @IsNotEmpty()
  contenuTraite!: string;

  @IsString()
  remarques!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  contenuIds?: string[];
}
