import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import type { EnvVariables } from "../config/env.validation.js";
import { MARGE_PRECISION_DEFAUT_M, MARGE_PRECISION_MAX_M, type Campus } from "../pointage/regles.js";
import { InvalideException } from "../common/exceptions/domain-exception.js";
import { ParametreEntity } from "./entities/parametre.entity.js";
import { JournalService, type AuteurAction } from "./journal.service.js";

/** Réglages modifiables depuis l'écran de l'administrateur (CU45). Aucun secret n'y figure. */
export const PARAMETRES = {
  geofence: "Contrôle de la position au pointage",
  campus_lat: "Latitude du campus",
  campus_lng: "Longitude du campus",
  campus_rayon: "Rayon autorisé autour du campus (mètres)",
  campus_precision: "Tolérance d'imprécision du GPS (mètres)",
  sms_expediteur: "Nom d'expéditeur des SMS",
} as const;
export type CleParametre = keyof typeof PARAMETRES;
export const CLES_PARAMETRES = Object.keys(PARAMETRES) as CleParametre[];

export type ParametresEffectifs = {
  geofence: "on" | "off";
  campus_lat: number | null;
  campus_lng: number | null;
  campus_rayon: number;
  campus_precision: number;
  sms_expediteur: string | null;
};

export type ParametreVue = {
  cle: CleParametre;
  libelle: string;
  valeur: string | number | null;
  /** « plateforme » : saisi par l'administrateur ; « serveur » : valeur de la configuration du serveur. */
  source: "plateforme" | "serveur";
  modifieLe: string | null;
  modifiePar: string | null;
};

export type ParametresVue = {
  parametres: ParametreVue[];
  /** Informations affichées sans être modifiables ici : elles demandent un redémarrage ou sont des secrets. */
  lectureSeule: { fuseau: string; fournisseurSms: string | null };
};

export const RAYON_MIN = 10;
export const RAYON_MAX = 5000;
const DUREE_CACHE_MS = 15_000;

/**
 * RG42 : une valeur saisie par l'administrateur remplace celle de la configuration du serveur, sans
 * redéploiement ; l'effacer revient à la valeur du serveur. Les valeurs sont relues au plus tard 15 secondes
 * après un changement fait sur une autre instance ; sur l'instance qui l'enregistre, tout de suite.
 */
@Injectable()
export class ParametresService {
  private cache: { valeurs: Map<string, ParametreEntity>; valideJusqua: number } | null = null;

  constructor(
    @InjectRepository(ParametreEntity) private readonly parametres: Repository<ParametreEntity>,
    private readonly config: ConfigService<EnvVariables, true>,
    private readonly journal: JournalService,
  ) {}

  private async lignes(): Promise<Map<string, ParametreEntity>> {
    const maintenant = Date.now();
    if (this.cache && this.cache.valideJusqua > maintenant) return this.cache.valeurs;
    const valeurs = new Map((await this.parametres.find()).map((p) => [p.cle, p]));
    this.cache = { valeurs, valideJusqua: maintenant + DUREE_CACHE_MS };
    return valeurs;
  }

  /** Valeurs de la configuration du serveur, avant tout remplacement. */
  private serveur(): ParametresEffectifs {
    return {
      geofence: this.config.get("CIRAS_GEOFENCE", { infer: true }) ?? "on",
      campus_lat: this.config.get("CIRAS_CAMPUS_LAT", { infer: true }) ?? null,
      campus_lng: this.config.get("CIRAS_CAMPUS_LNG", { infer: true }) ?? null,
      campus_rayon: this.config.get("CIRAS_CAMPUS_RAYON", { infer: true }) ?? 300,
      campus_precision: MARGE_PRECISION_DEFAUT_M,
      sms_expediteur: this.config.get("CIRAS_SMS_EXPEDITEUR", { infer: true }) ?? null,
    };
  }

  async effectifs(): Promise<ParametresEffectifs> {
    return fusionner(this.serveur(), await this.lignes());
  }

  /** Périmètre du campus pour le pointage (CU17) ; `null` si désactivé ou si la position n'est pas connue. */
  async campus(): Promise<Campus | null> {
    const p = await this.effectifs();
    if (p.geofence === "off" || p.campus_lat === null || p.campus_lng === null) return null;
    return { lat: p.campus_lat, lng: p.campus_lng, rayon: p.campus_rayon, precision: p.campus_precision };
  }

  async expediteurSms(): Promise<string | undefined> {
    return (await this.effectifs()).sms_expediteur ?? undefined;
  }

  async vue(): Promise<ParametresVue> {
    const lignes = await this.lignes();
    const effectifs = fusionner(this.serveur(), lignes);
    return {
      parametres: CLES_PARAMETRES.map((cle) => {
        const ligne = lignes.get(cle);
        return {
          cle,
          libelle: PARAMETRES[cle],
          valeur: effectifs[cle],
          source: ligne ? "plateforme" : "serveur",
          modifieLe: ligne ? ligne.modifieLe.toISOString() : null,
          modifiePar: ligne?.modifiePar ?? null,
        };
      }),
      lectureSeule: { fuseau: process.env.TZ ?? "Africa/Brazzaville", fournisseurSms: this.config.get("CIRAS_SMS_FOURNISSEUR", { infer: true }) ?? null },
    };
  }

  /**
   * Enregistre les changements demandés : une valeur remplace celle du serveur, `null` la rend au serveur.
   * Le résultat d'ensemble est vérifié avant toute écriture (latitude et longitude vont ensemble).
   */
  async modifier(changements: Partial<Record<CleParametre, string | number | null>>, auteur: AuteurAction): Promise<ParametresVue> {
    const avant = await this.effectifs();
    const lignes = new Map(await this.lignes());
    const aEcrire: { cle: CleParametre; valeur: string | null }[] = [];
    for (const cle of CLES_PARAMETRES) {
      // Un champ absent du corps arrive quand même sur le DTO, avec la valeur undefined : seul null efface.
      if (changements[cle] === undefined) continue;
      const brut = changements[cle];
      const valeur = brut === null || brut === undefined || brut === "" ? null : normaliser(cle, brut);
      aEcrire.push({ cle, valeur });
      if (valeur === null) lignes.delete(cle);
      else lignes.set(cle, Object.assign(new ParametreEntity(), { cle, valeur }));
    }
    const apres = fusionner(this.serveur(), lignes);
    if ((apres.campus_lat === null) !== (apres.campus_lng === null)) {
      throw new InvalideException("La latitude et la longitude du campus se renseignent ensemble.");
    }
    const toucheLaPosition = aEcrire.some((x) => x.cle === "geofence" || x.cle === "campus_lat" || x.cle === "campus_lng");
    if (toucheLaPosition && apres.geofence === "on" && apres.campus_lat === null) {
      throw new InvalideException("Indiquez la position du campus avant d'activer le contrôle de la position.");
    }

    for (const { cle, valeur } of aEcrire) {
      if (valeur === null) await this.parametres.delete({ cle });
      else await this.parametres.save({ cle, valeur, modifieLe: new Date(), modifiePar: auteur?.identifiant ?? null });
    }
    this.cache = null;

    for (const { cle } of aEcrire) {
      if (String(avant[cle]) === String(apres[cle])) continue;
      await this.journal.noter(auteur, "parametre_modifie", PARAMETRES[cle], `${afficher(avant[cle])} → ${afficher(apres[cle])}`);
    }
    return this.vue();
  }
}

function afficher(v: string | number | null): string {
  return v === null ? "non renseigné" : String(v);
}

/** Contrôle et met en forme une valeur saisie ; refuse ce qui ne tient pas. */
export function normaliser(cle: CleParametre, brut: string | number): string {
  const texte = String(brut).trim();
  switch (cle) {
    case "geofence":
      if (texte !== "on" && texte !== "off") throw new InvalideException("Le contrôle de la position vaut « on » ou « off ».");
      return texte;
    case "campus_lat":
    case "campus_lng": {
      const n = Number(texte);
      const borne = cle === "campus_lat" ? 90 : 180;
      if (!Number.isFinite(n) || Math.abs(n) > borne) throw new InvalideException(`${PARAMETRES[cle]} invalide.`);
      return String(n);
    }
    case "campus_rayon": {
      const n = Number(texte);
      if (!Number.isInteger(n) || n < RAYON_MIN || n > RAYON_MAX) throw new InvalideException(`Le rayon va de ${RAYON_MIN} à ${RAYON_MAX} mètres.`);
      return String(n);
    }
    case "campus_precision": {
      const n = Number(texte);
      if (!Number.isInteger(n) || n < 0 || n > MARGE_PRECISION_MAX_M) throw new InvalideException(`La tolérance du GPS va de 0 à ${MARGE_PRECISION_MAX_M} mètres.`);
      return String(n);
    }
    case "sms_expediteur":
      // Nom d'expéditeur (11 caractères au plus : lettres, chiffres, espace, point, tiret) ou numéro de téléphone.
      if (!/^[A-Za-z0-9 .-]{1,11}$/.test(texte) && !/^\+?\d{3,15}$/.test(texte)) {
        throw new InvalideException("Le nom d'expéditeur compte 11 caractères au plus (lettres, chiffres, espace, point, tiret), ou c'est un numéro de téléphone.");
      }
      return texte;
  }
}

export function fusionner(serveur: ParametresEffectifs, lignes: Map<string, { valeur: string }>): ParametresEffectifs {
  const v = (cle: CleParametre) => lignes.get(cle)?.valeur;
  return {
    geofence: (v("geofence") as "on" | "off" | undefined) ?? serveur.geofence,
    campus_lat: v("campus_lat") !== undefined ? Number(v("campus_lat")) : serveur.campus_lat,
    campus_lng: v("campus_lng") !== undefined ? Number(v("campus_lng")) : serveur.campus_lng,
    campus_rayon: v("campus_rayon") !== undefined ? Number(v("campus_rayon")) : serveur.campus_rayon,
    campus_precision: v("campus_precision") !== undefined ? Number(v("campus_precision")) : serveur.campus_precision,
    sms_expediteur: v("sms_expediteur") ?? serveur.sms_expediteur,
  };
}
