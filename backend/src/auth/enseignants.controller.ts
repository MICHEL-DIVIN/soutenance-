import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from "@nestjs/common";
import { Roles } from "./decorators/roles.decorator.js";
import { ComptesService } from "./services/comptes.service.js";
import { CreerEnseignantDto } from "./dto/creer-enseignant.dto.js";
import { ModifierEnseignantDto } from "./dto/modifier-enseignant.dto.js";
import { CurrentUser } from "./decorators/current-user.decorator.js";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import { JournalService, libelleRoleAdministratif } from "../systeme/journal.service.js";

/** Comptes enseignants. La CRÉATION est réservée à l'administrateur, qui crée tous les comptes du personnel ;
 * la division des affaires pédagogiques (direction) garde la lecture, la correction et la suspension, et
 * l'administrateur y a aussi accès. Les comptes étudiants relèvent de la scolarité (`ComptesEtudiantsController`). */
@Roles("direction", "administrateur")
@Controller("enseignants")
export class EnseignantsController {
  constructor(
    private readonly comptes: ComptesService,
    private readonly journal: JournalService,
  ) {}

  @Get()
  lister(@Query("recherche") recherche?: string) {
    return this.comptes.listerComptesEnseignants(recherche);
  }

  @Post()
  @Roles("administrateur")
  @HttpCode(HttpStatus.CREATED)
  async creer(@Body() corps: CreerEnseignantDto, @CurrentUser() auteur: UtilisateurEntity) {
    const resultat = await this.comptes.creerEnseignant(corps);
    const role = corps.roleAdministratif ? `, rôle ${libelleRoleAdministratif(corps.roleAdministratif)}` : "";
    await this.journal.noter(auteur, "compte_cree", `${resultat.matricule} (${corps.prenom} ${corps.nom})`, `Enseignant${role}`);
    return resultat;
  }

  @Get(":id")
  obtenir(@Param("id") id: string) {
    return this.comptes.compteEnseignant(id);
  }

  @Patch(":id")
  async modifier(@Param("id") id: string, @Body() dto: ModifierEnseignantDto, @CurrentUser() auteur: UtilisateurEntity) {
    // RG39 : la division des affaires pédagogiques peut aussi donner ou retirer le rôle ; le changement est tracé comme ailleurs.
    const avant = dto.roleAdministratif !== undefined ? (await this.comptes.compteEnseignant(id)).roleAdministratif : undefined;
    const vue = await this.comptes.modifierEnseignant(id, dto);
    if (dto.roleAdministratif !== undefined && (avant ?? null) !== (vue.roleAdministratif ?? null)) {
      await this.journal.noterSurCompte(auteur, "role_modifie", id, `${libelleRoleAdministratif(avant)} → ${libelleRoleAdministratif(vue.roleAdministratif)}`);
    }
    return vue;
  }

  @Post(":id/suspension")
  @HttpCode(HttpStatus.OK)
  async suspendre(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.comptes.suspendreEnseignant(id);
    await this.journal.noterSurCompte(auteur, "compte_suspendu", id);
    return { ok: true };
  }

  @Post(":id/reactivation")
  @HttpCode(HttpStatus.OK)
  async reactiver(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.comptes.reactiverEnseignant(id);
    await this.journal.noterSurCompte(auteur, "compte_reactive", id);
    return { ok: true };
  }

  @Post(":id/reinitialisation-appareil")
  @HttpCode(HttpStatus.OK)
  async reinitialiserAppareil(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.comptes.reinitialiserAppareilEnseignant(id);
    await this.journal.noterSurCompte(auteur, "telephone_reinitialise", id);
    return { ok: true };
  }
}
