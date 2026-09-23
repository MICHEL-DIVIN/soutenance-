import type { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../config/env.validation.js";
import type { Campus } from "./regles.js";

/** Résout le périmètre du campus (CU17) depuis l'environnement — `null` si non configuré ou désactivé. */
export function resoudreCampus(config: ConfigService<EnvVariables, true>): Campus | null {
  if (config.get("CIRAS_GEOFENCE", { infer: true }) === "off") return null;
  const lat = config.get("CIRAS_CAMPUS_LAT", { infer: true });
  const lng = config.get("CIRAS_CAMPUS_LNG", { infer: true });
  if (lat === undefined || lng === undefined) return null;
  return { lat, lng, rayon: config.get("CIRAS_CAMPUS_RAYON", { infer: true }) };
}
