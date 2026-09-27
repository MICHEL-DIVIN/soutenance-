import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class ChangerMotDePasseDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  actuel!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  nouveau!: string;
}
