import { IsNotEmpty, IsString } from "class-validator";

export class MotDePasseOublieDto {
  @IsString()
  @IsNotEmpty()
  identifiant!: string;

  @IsString()
  @IsNotEmpty()
  contact!: string;
}

export class MotDePasseOublieConfirmationDto {
  @IsString()
  @IsNotEmpty()
  identifiant!: string;

  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsString()
  @IsNotEmpty()
  nouveau!: string;
}
