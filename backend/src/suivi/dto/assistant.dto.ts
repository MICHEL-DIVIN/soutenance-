import { ArrayMaxSize, IsArray, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

/** CU25 : question posée à l'assistant d'avancement, en texte libre. */
export class QuestionAssistantDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  question!: string;

  /** Échanges précédents de la conversation (question, puis réponse, en alternance), pour les questions de suite.
   * Seule la division des affaires pédagogiques en tient compte. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(1500, { each: true })
  historique?: string[];
}
