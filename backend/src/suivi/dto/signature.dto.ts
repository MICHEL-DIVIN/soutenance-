import { ArrayNotEmpty, IsArray, IsNotEmpty, IsString, MaxLength } from "class-validator";

/**
 * La forme précise (`traits: [number, number][][]`) est validée par `erreurSignature` (voir `signature.ts`),
 * pas par des décorateurs class-validator — les tuples imbriqués s'y prêtent mal et la vérification bornes/
 * longueur/étendue vit déjà à un seul endroit, faite pour ça.
 */
export class SignerFicheDto {
  @IsArray()
  @ArrayNotEmpty()
  traits!: unknown[];
}

export class ContesterFicheDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  motif!: string;
}
