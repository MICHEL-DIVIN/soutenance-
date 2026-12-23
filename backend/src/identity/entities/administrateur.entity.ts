import { ChildEntity } from "typeorm";
import { UtilisateurEntity } from "./utilisateur.entity.js";

/**
 * Administrateur : gère les comptes et les droits, sans rien faire du métier (ni appel, ni inscription, ni
 * emploi du temps). Il crée tous les comptes du personnel (enseignants, division de la scolarité, division des affaires pédagogiques), donne ou retire un
 * rôle administratif à un enseignant, suspend ou réactive n'importe quel compte. Le premier est créé par script au
 * déploiement (`src/database/creer-admin.ts`), jamais par l'interface. Aucune colonne propre : même table `utilisateurs`
 * (héritage mono-table, `type = 'administrateur'`), donc aucun changement de schéma.
 */
@ChildEntity("administrateur")
export class AdministrateurEntity extends UtilisateurEntity {}
