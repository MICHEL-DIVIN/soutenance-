import { IsNotEmpty, IsString } from "class-validator";

export class ChangerMotDePasseDto {
  @IsString()
  @IsNotEmpty()
  actuel!: string;

  @IsString()
  @IsNotEmpty()
  nouveau!: string;
}
