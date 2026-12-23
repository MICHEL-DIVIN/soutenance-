import { IsArray, IsOptional, IsString } from "class-validator";

/**
 * CU2. `contenuTraite` : le texte libre rédigé par le délégué (facultatif si au moins un contenu est coché). `contenuIds` : les contenus notionnels
 * de l'ECUE cochés (facultatifs) ; le serveur écrit une ligne « • titre » par contenu coché en tête du contenu traité.
 */
export class SoumettreFicheDto {
  @IsString()
  contenuTraite!: string;

  @IsString()
  remarques!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  contenuIds?: string[];
}
