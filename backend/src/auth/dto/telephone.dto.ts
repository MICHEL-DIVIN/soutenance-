import { IsNotEmpty, IsString } from "class-validator";

export class TelephoneDto {
  @IsString()
  @IsNotEmpty()
  nouveauContact!: string;
}

export class TelephoneConfirmationDto {
  @IsString()
  @IsNotEmpty()
  code!: string;
}
