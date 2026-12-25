import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ContenuNotionnelEntity } from "../../planification/entities/contenu-notionnel.entity.js";
import { UeEntity } from "../../planification/entities/ue.entity.js";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { cleTitre, ordonnerEnArbre, PUCE } from "../contenus.js";
import type { CreerContenuDto, ModifierContenuDto } from "../dto/contenu.dto.js";

/**
 * Liste des contenus notionnels, par ECUE puis dans l'ordre du programme (chaque contenu suivi de ses sous-contenus,
 * avec sa profondeur `niveau`). Exportée pour GET /referentiel (clé `contenus`) :
 * `contenus: await listerContenusNotionnels(repoContenus)`.
 */
export async function listerContenusNotionnels(repo: Repository<ContenuNotionnelEntity>, ecueId?: string): Promise<(ContenuNotionnelEntity & { niveau: number })[]> {
  const tous = await repo.find({ where: ecueId ? { ecueId } : {}, order: { ecueId: "ASC", ordre: "ASC", titre: "ASC" } });
  const parEcue = new Map<string, ContenuNotionnelEntity[]>();
  for (const c of tous) parEcue.set(c.ecueId, [...(parEcue.get(c.ecueId) ?? []), c]);
  return [...parEcue.values()].flatMap((liste) => ordonnerEnArbre(liste));
}

const MESSAGE_DOUBLON = "Un contenu notionnel de même titre existe déjà dans cet ECUE.";

/**
 * Contenus notionnels d'un ECUE (division des affaires pédagogiques). Deux contenus d'un même ECUE ne portent jamais
 * le même titre, à la casse et aux espaces de bord près : c'est la règle qui reconnaît un contenu traité dans une
 * fiche (ligne « • titre »). Dès qu'une séance de l'ECUE a eu lieu (ou est en cours), son programme est figé :
 * le modifier après coup fausserait l'avancement déjà mesuré.
 */
@Injectable()
export class ContenusService {
  constructor(
    @InjectRepository(ContenuNotionnelEntity) private readonly contenus: Repository<ContenuNotionnelEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
  ) {}

  lister(ecueId?: string) {
    return listerContenusNotionnels(this.contenus, ecueId);
  }

  async creer(dto: CreerContenuDto) {
    if (!(await this.ues.exists({ where: { id: dto.ecueId } }))) throw new IntrouvableException("ECUE introuvable.");
    await this.exigerProgrammeOuvert(dto.ecueId);
    this.exigerTitreValide(dto.titre);
    await this.exigerTitreLibre(dto.ecueId, dto.titre, null);
    const contenuParentId = dto.contenuParentId ? await this.exigerParentValide(dto.ecueId, dto.contenuParentId, null) : null;
    return avecContrainteFk(
      () =>
        this.contenus.save(
          this.contenus.create({ id: genererId("cnt"), ecueId: dto.ecueId, contenuParentId, titre: dto.titre, objectifPedagogique: dto.objectifPedagogique, ordre: dto.ordre }),
        ),
      MESSAGE_DOUBLON,
    );
  }

  async modifier(id: string, dto: ModifierContenuDto) {
    const c = await this.trouver(id);
    if (dto.ecueId !== undefined && dto.ecueId !== c.ecueId) throw new InvalideException("Un contenu notionnel ne change pas d'ECUE : créez-le dans l'autre ECUE.");
    await this.exigerProgrammeOuvert(c.ecueId);
    if (dto.titre !== undefined) {
      this.exigerTitreValide(dto.titre);
      await this.exigerTitreLibre(c.ecueId, dto.titre, id);
      c.titre = dto.titre;
    }
    if (dto.objectifPedagogique !== undefined) c.objectifPedagogique = dto.objectifPedagogique;
    if (dto.ordre !== undefined) c.ordre = dto.ordre;
    if (dto.contenuParentId !== undefined) {
      c.contenuParentId = dto.contenuParentId ? await this.exigerParentValide(c.ecueId, dto.contenuParentId, id) : null;
    }
    return avecContrainteFk(() => this.contenus.save(c), MESSAGE_DOUBLON);
  }

  async supprimer(id: string) {
    const c = await this.trouver(id);
    await this.exigerProgrammeOuvert(c.ecueId);
    await this.contenus.delete({ id });
  }

  /**
   * Place le contenu à la position `ordre` (1 = premier ; 0 vaut 1 ; au-delà de la fin, dernier) parmi les contenus
   * de même parent (premier niveau ou sous-contenus d'un même contenu), puis les renumérote de 1 à n. Renvoie ces
   * contenus réordonnés.
   */
  async deplacer(id: string, ordre: number) {
    const c = await this.trouver(id);
    await this.exigerProgrammeOuvert(c.ecueId);
    return this.contenus.manager.transaction(async (m) => {
      const repo = m.getRepository(ContenuNotionnelEntity);
      const freres = (await repo.find({ where: { ecueId: c.ecueId }, order: { ordre: "ASC", titre: "ASC" } })).filter(
        (f) => f.id !== id && (f.contenuParentId ?? null) === (c.contenuParentId ?? null),
      );
      const position = Math.min(Math.max(ordre - 1, 0), freres.length);
      freres.splice(position, 0, c);
      freres.forEach((f, i) => (f.ordre = i + 1));
      await repo.save(freres);
      return freres;
    });
  }

  private async trouver(id: string): Promise<ContenuNotionnelEntity> {
    const c = await this.contenus.findOne({ where: { id } });
    if (!c) throw new IntrouvableException("Contenu notionnel introuvable.");
    return c;
  }

  /**
   * Le parent d'un sous-contenu existe, appartient au même ECUE et n'est ni le contenu lui-même ni l'un de ses
   * sous-contenus (pas de boucle). Renvoie l'identifiant du parent.
   */
  private async exigerParentValide(ecueId: string, parentId: string, idContenu: string | null): Promise<string> {
    const programme = await this.contenus.find({ where: { ecueId }, select: { id: true, contenuParentId: true } });
    const parent = programme.find((p) => p.id === parentId);
    if (!parent) {
      const ailleurs = await this.contenus.exists({ where: { id: parentId } });
      throw ailleurs
        ? new InvalideException("Le contenu parent doit appartenir au même ECUE.")
        : new IntrouvableException("Contenu parent introuvable.");
    }
    if (idContenu) {
      const parentDe = new Map(programme.map((p) => [p.id, p.contenuParentId]));
      for (let x: string | null | undefined = parentId, n = 0; x && n <= programme.length; x = parentDe.get(x), n++) {
        if (x === idContenu) throw new InvalideException("Un contenu ne peut pas être rangé sous lui-même ni sous l'un de ses sous-contenus.");
      }
    }
    return parentId;
  }

  /** Un titre qui commence par la puce serait recopié « • • titre » dans la fiche et ne serait plus reconnu. */
  private exigerTitreValide(titre: string): void {
    if (!titre.trim()) throw new InvalideException("Le titre du contenu notionnel est obligatoire.");
    if (titre.trim().startsWith(PUCE)) throw new InvalideException(`Le titre ne doit pas commencer par « ${PUCE} ».`);
  }

  private async exigerTitreLibre(ecueId: string, titre: string, idExclu: string | null): Promise<void> {
    const freres = await this.contenus.find({ where: { ecueId }, select: { id: true, titre: true } });
    if (freres.some((f) => f.id !== idExclu && cleTitre(f.titre) === cleTitre(titre))) {
      throw new ConflitException(`Un contenu notionnel « ${titre} » existe déjà dans cet ECUE.`);
    }
  }

  private async exigerProgrammeOuvert(ecueId: string): Promise<void> {
    const commence = await this.seances
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("edt.ueId = :ecueId", { ecueId })
      .andWhere("s.statut IN (:...statuts)", { statuts: ["effectuee", "en_cours"] })
      .getCount();
    if (commence > 0) throw new InvalideException("Le programme de cet ECUE est figé : au moins une séance a déjà eu lieu.");
  }
}
