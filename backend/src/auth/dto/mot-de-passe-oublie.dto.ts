import { IsNotEmpty, IsString, Matches, MaxLength } from "class-validator";

export class MotDePasseOublieDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  identifiant!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  contact!: string;
}

export class MotDePasseOublieConfirmationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  identifiant!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  nouveau!: string;
}
