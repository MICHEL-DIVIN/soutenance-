import { Global, Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { JournalActionEntity } from "./entities/journal-action.entity.js";
import { ParametreEntity } from "./entities/parametre.entity.js";
import { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import { JournalService } from "./journal.service.js";
import { ParametresService } from "./parametres.service.js";
import { EtatTraitementsService } from "./etat-traitements.service.js";
import { SystemeService } from "./systeme.service.js";
import { SystemeController } from "./systeme.controller.js";

/**
 * Gestion du système par le super administrateur. Global : le journal, les paramètres et l'état des traitements
 * servent aussi aux autres modules (comptes, pointage, SMS, ordonnanceur).
 */
@Global()
@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([JournalActionEntity, ParametreEntity, UtilisateurEntity])],
  providers: [JournalService, ParametresService, EtatTraitementsService, SystemeService],
  controllers: [SystemeController],
  exports: [JournalService, ParametresService, EtatTraitementsService],
})
export class SystemeModule {}
