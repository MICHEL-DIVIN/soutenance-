import { Throttle } from "@nestjs/throttler";
import { periodeFiltre } from "../common/validation/decorateurs.js";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { SuiviService } from "./services/suivi.service.js";
import { SoumettreFicheDto, SuggestionContenusDto } from "./dto/fiche.dto.js";
import { ContesterFicheDto, SignerFicheDto } from "./dto/signature.dto.js";
import { QuestionAssistantDto } from "./dto/assistant.dto.js";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import type { EtudiantEntity } from "../identity/entities/etudiant.entity.js";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import type { RequeteAuthentifiee } from "../auth/types.js";
import { InterditException, IntrouvableException, InvalideException } from "../common/exceptions/domain-exception.js";

@Controller()
export class SuiviController {
  constructor(
    private readonly suivi: SuiviService,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
  ) {}

  @Roles("etudiant")
  @Get("delegue/seances")
  delegueSeances(@CurrentUser() etudiant: EtudiantEntity) {
    return this.suivi.delegueSeances(etudiant.id);
  }

  /** Direction, enseignant qui fait la séance (enseignant du créneau), ou étudiant. */
  @Get("seances/:id/fiche")
  async ficheDeSeance(@Param("id") seanceId: string, @CurrentUser() utilisateur: UtilisateurEntity, @Req() requete: RequeteAuthentifiee) {
    const roles = requete.roles ?? [];
    if (!roles.includes("direction")) {
      const seance = await this.seances.findOne({ where: { id: seanceId }, relations: { emploiDuTemps: true } });
      if (!seance) throw new IntrouvableException("Séance introuvable.");
      const estEnseignantAssigne = roles.includes("enseignant") && seance.emploiDuTemps.enseignantId === utilisateur.id;
      if (!estEnseignantAssigne && !roles.includes("etudiant")) throw new InterditException();
      // Un étudiant qui n'a pas de mandat reçoit simplement `null` (voir soumettreFiche pour le contrôle strict à l'écriture).
    }
    return this.suivi.ficheDeSeance(seanceId);
  }

  @Roles("etudiant")
  @Post("seances/:id/fiche")
  @HttpCode(HttpStatus.OK)
  soumettreFiche(@Param("id") seanceId: string, @CurrentUser() etudiant: EtudiantEntity, @Body() dto: SoumettreFicheDto) {
    return this.suivi.soumettreFiche(seanceId, etudiant.id, dto);
  }

  /** CU2 : contenus notionnels proposés d'après le texte libre (le délégué vérifie avant de soumettre). */
  @Roles("etudiant")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("seances/:id/fiche/suggestion")
  @HttpCode(HttpStatus.OK)
  suggererContenus(@Param("id") seanceId: string, @CurrentUser() etudiant: EtudiantEntity, @Body() dto: SuggestionContenusDto) {
    return this.suivi.suggererContenus(seanceId, etudiant.id, dto.texte);
  }

  @Roles("enseignant")
  @Get("fiches")
  fichesASigner(@CurrentUser() enseignant: UtilisateurEntity, @Query("statut") statut?: "en_attente" | "signe" | "conteste" | "toutes") {
    return this.suivi.fichesASigner(enseignant.id, statut);
  }

  @Roles("enseignant")
  @Post("fiches/:id/signature")
  @HttpCode(HttpStatus.OK)
  signer(@Param("id") ficheId: string, @CurrentUser() enseignant: UtilisateurEntity, @Body() dto: SignerFicheDto) {
    return this.suivi.signer(ficheId, enseignant.id, { traits: dto.traits as number[][] });
  }

  @Roles("enseignant")
  @Post("fiches/:id/contestation")
  @HttpCode(HttpStatus.OK)
  contester(@Param("id") ficheId: string, @CurrentUser() enseignant: UtilisateurEntity, @Body() dto: ContesterFicheDto) {
    return this.suivi.contester(ficheId, enseignant.id, dto.motif);
  }

  @Roles("enseignant")
  @Get("enseignant/ues")
  mesUEs(@CurrentUser() enseignant: UtilisateurEntity) {
    return this.suivi.mesUEs(enseignant.id);
  }

  @Roles("enseignant", "direction")
  @Get("progression")
  progression(@CurrentUser() utilisateur: UtilisateurEntity, @Req() requete: RequeteAuthentifiee, @Query("ueId") ueId?: string, @Query("classeId") classeId?: string, @Query("classeAnneeId") classeAnneeId?: string) {
    if (!ueId) throw new InvalideException("Le paramètre ueId est requis.");
    return this.suivi.progression(ueId, { enseignantId: utilisateur.id, estDirection: (requete.roles ?? []).includes("direction") }, classeId, classeAnneeId);
  }

  @Roles("etudiant")
  @Get("cahier-de-texte")
  cahierDeTexte(@CurrentUser() etudiant: EtudiantEntity, @Query("ueId") ueId?: string, @Query("du") du?: string, @Query("au") au?: string) {
    ({ du, au } = periodeFiltre(du, au));
    return this.suivi.cahierDeTexte(etudiant.id, { ueId, du, au });
  }

  @Roles("direction")
  @Get("avancement")
  avancement(
    @Query("classeId") classeId?: string,
    @Query("ueId") ueId?: string,
    @Query("du") du?: string,
    @Query("au") au?: string,
    @Query("classeAnneeId") classeAnneeId?: string,
    @Query("anneeId") anneeId?: string,
  ) {
    ({ du, au } = periodeFiltre(du, au));
    return this.suivi.avancement({ classeId, classeAnneeId, anneeId, ueId, du, au });
  }

  @Roles("direction")
  @Get("avancement/detail")
  detailAvancement(
    @Query("ueId") ueId?: string,
    @Query("classeId") classeId?: string,
    @Query("du") du?: string,
    @Query("au") au?: string,
    @Query("classeAnneeId") classeAnneeId?: string,
  ) {
    ({ du, au } = periodeFiltre(du, au));
    if (!ueId || (!classeId && !classeAnneeId)) throw new InvalideException("Précisez l'ECUE et la classe.");
    return this.suivi.detailAvancement(ueId, classeId ?? "", { du, au, classeAnneeId });
  }

  /** CU25 : l'enseignant interroge l'assistant sur ses cours, la division des affaires pédagogiques sur tous. */
  @Roles("enseignant", "direction")
  @Post("assistant/avancement")
  @HttpCode(HttpStatus.OK)
  assistant(@CurrentUser() utilisateur: UtilisateurEntity, @Req() requete: RequeteAuthentifiee, @Body() dto: QuestionAssistantDto) {
    return this.suivi.assistantAvancement(dto.question, { enseignantId: utilisateur.id, estDirection: (requete.roles ?? []).includes("direction") }, dto.historique ?? []);
  }
}
