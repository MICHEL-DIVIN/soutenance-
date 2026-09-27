import { IsNotEmpty, IsString, Matches, MaxLength } from "class-validator";

export class TelephoneDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  nouveauContact!: string;
}

export class TelephoneConfirmationDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/)
  code!: string;
}
