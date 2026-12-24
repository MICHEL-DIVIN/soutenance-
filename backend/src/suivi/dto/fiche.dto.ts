import { IsArray, IsOptional, IsString, MaxLength } from "class-validator";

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

/** CU2 : texte libre de la fiche, d'après lequel le serveur propose les contenus notionnels à cocher. */
export class SuggestionContenusDto {
  @IsString()
  @MaxLength(4000)
  texte!: string;
}
