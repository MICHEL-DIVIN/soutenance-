import { fusionner, normaliser, ParametresService, type ParametresEffectifs } from "./parametres.service.js";
import { ParametreEntity } from "./entities/parametre.entity.js";

const SERVEUR: ParametresEffectifs = { geofence: "on", campus_lat: 4.26, campus_lng: 15.28, campus_rayon: 300, campus_precision: 10, sms_expediteur: null };

/** Service avec un dépôt en mémoire et une configuration du serveur fixe. */
function service(lignes: ParametreEntity[] = [], sansCampus = false) {
  const stock = new Map(lignes.map((l) => [l.cle, l]));
  const depot = {
    find: async () => [...stock.values()],
    save: async (l: ParametreEntity) => void stock.set(l.cle, l),
    delete: async ({ cle }: { cle: string }) => void stock.delete(cle),
  };
  const env: Record<string, unknown> = sansCampus ? { CIRAS_GEOFENCE: "off", CIRAS_CAMPUS_RAYON: 300 } : { CIRAS_GEOFENCE: "on", CIRAS_CAMPUS_LAT: 4.26, CIRAS_CAMPUS_LNG: 15.28, CIRAS_CAMPUS_RAYON: 300 };
  const config = { get: (cle: string) => env[cle] };
  const notes: string[] = [];
  const journal = { noter: async (_a: unknown, _action: string, cible: string, details: string) => void notes.push(`${cible} : ${details}`) };
  return { svc: new ParametresService(depot as never, config as never, journal as never), stock, notes };
}

const ligne = (cle: string, valeur: string) => Object.assign(new ParametreEntity(), { cle, valeur, modifieLe: new Date(), modifiePar: "ADMIN" });

describe("Paramètres de la plateforme (RG42)", () => {
  it("une valeur saisie remplace celle du serveur ; sans saisie, c'est le serveur", () => {
    expect(fusionner(SERVEUR, new Map())).toEqual(SERVEUR);
    expect(fusionner(SERVEUR, new Map([["campus_rayon", { valeur: "500" }], ["geofence", { valeur: "off" }]]))).toMatchObject({ campus_rayon: 500, geofence: "off", campus_lat: 4.26 });
  });

  it("contrôle chaque valeur saisie", () => {
    expect(normaliser("campus_rayon", 500)).toBe("500");
    expect(normaliser("campus_rayon", 10)).toBe("10");
    expect(() => normaliser("campus_rayon", 5)).toThrow();
    expect(() => normaliser("campus_rayon", 300.5)).toThrow();
    expect(normaliser("campus_precision", 0)).toBe("0");
    expect(normaliser("campus_precision", 25)).toBe("25");
    expect(() => normaliser("campus_precision", 101)).toThrow();
    expect(() => normaliser("campus_precision", -1)).toThrow();
    expect(() => normaliser("campus_lat", 91)).toThrow();
    expect(normaliser("campus_lng", -15.5)).toBe("-15.5");
    expect(normaliser("sms_expediteur", " CIRAS ")).toBe("CIRAS");
    expect(normaliser("sms_expediteur", "CFI-CIRAS")).toBe("CFI-CIRAS");
    expect(() => normaliser("sms_expediteur", "CIRAS!")).toThrow();
    expect(normaliser("sms_expediteur", "+242061234567")).toBe("+242061234567");
    expect(() => normaliser("sms_expediteur", "Nom bien trop long")).toThrow();
    expect(() => normaliser("geofence", "oui")).toThrow();
  });

  it("le périmètre du pointage suit les paramètres ; désactivé, il n'y a plus de contrôle", async () => {
    expect(await service().svc.campus()).toEqual({ lat: 4.26, lng: 15.28, rayon: 300, precision: 10 });
    expect(await service([ligne("campus_rayon", "800")]).svc.campus()).toEqual({ lat: 4.26, lng: 15.28, rayon: 800, precision: 10 });
    expect(await service([ligne("campus_precision", "30")]).svc.campus()).toMatchObject({ precision: 30 });
    expect(await service([ligne("geofence", "off")]).svc.campus()).toBeNull();
  });

  it("enregistre, trace l'ancienne et la nouvelle valeur, et rend la valeur au serveur avec null", async () => {
    const { svc, stock, notes } = service();
    const vue = await svc.modifier({ campus_rayon: 450 }, { id: "u1", identifiant: "ADMIN", nom: "A", prenom: "B" });
    expect(vue.parametres.find((p) => p.cle === "campus_rayon")).toMatchObject({ valeur: 450, source: "plateforme" });
    expect(notes).toEqual(["Rayon autorisé autour du campus (mètres) : 300 → 450"]);
    expect(await svc.campus()).toMatchObject({ rayon: 450 });

    // Comme le DTO validé : les champs non envoyés existent avec la valeur undefined et ne touchent à rien.
    await svc.modifier({ geofence: undefined, campus_lat: 4.27, campus_lng: 15.29, campus_rayon: undefined, campus_precision: undefined, sms_expediteur: undefined }, null);
    expect(await svc.campus()).toEqual({ lat: 4.27, lng: 15.29, rayon: 450, precision: 10 });

    await svc.modifier({ campus_rayon: null }, null);
    expect(stock.has("campus_rayon")).toBe(false);
    expect(await svc.campus()).toMatchObject({ rayon: 300, precision: 10 });
  });

  it("refuse une position incomplète du campus, sans rien écrire", async () => {
    // Serveur sans position du campus : une latitude seule, ou le contrôle activé sans position, est refusé.
    const { svc, stock } = service([], true);
    await expect(svc.modifier({ campus_lat: 4.26 }, null)).rejects.toThrow();
    await expect(svc.modifier({ geofence: "on" }, null)).rejects.toThrow();
    expect(stock.size).toBe(0);
    await svc.modifier({ campus_lat: 4.26, campus_lng: 15.28, geofence: "on" }, null);
    expect(await svc.campus()).toEqual({ lat: 4.26, lng: 15.28, rayon: 300, precision: 10 });
  });
});
