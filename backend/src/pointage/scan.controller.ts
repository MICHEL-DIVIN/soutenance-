import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { PointageService } from "./services/pointage.service.js";
import { ScannerDto } from "./dto/scanner.dto.js";
import { ScannerDiffereDto } from "./dto/scanner-differe.dto.js";
import type { EtudiantEntity } from "../identity/entities/etudiant.entity.js";

/** CU10 - mobile uniquement côté client, mais rien n'empêche l'appel côté serveur : le rôle suffit à protéger la route. */
@Roles("etudiant")
@Controller("pointage")
export class ScanController {
  constructor(private readonly pointage: PointageService) {}

  @Post("scan")
  @HttpCode(HttpStatus.OK)
  scanner(@CurrentUser() etudiant: EtudiantEntity, @Body() dto: ScannerDto) {
    return this.pointage.scanner(etudiant, dto.contenu, { lat: dto.lat, lng: dto.lng, precision: dto.precision }, dto.identifiantAppareil);
  }

  /** CU9, CU10 hors ligne - lot de scans mis en file par le mobile pendant une coupure réseau, rejoué au retour. */
  @Post("scan-differe")
  @HttpCode(HttpStatus.OK)
  scannerDiffere(@CurrentUser() etudiant: EtudiantEntity, @Body() dto: ScannerDiffereDto) {
    return this.pointage.scannerDiffere(etudiant, dto.scans);
  }
}
