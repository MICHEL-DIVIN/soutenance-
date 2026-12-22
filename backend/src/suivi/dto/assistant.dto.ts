import { IsNotEmpty, IsString, MaxLength } from "class-validator";

/** CU25 : question posée à l'assistant d'avancement, en texte libre. */
export class QuestionAssistantDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  question!: string;
}
