import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../config/env.validation.js";

/** Au-delà, l'utilisateur attend trop : l'assistant répond alors seul, à partir des calculs. */
const DELAI_MS = 12_000;

type ReponseGenerateContent = { candidates?: { content?: { parts?: { text?: string }[] } }[] };

/**
 * CU25 - Appel du modèle de langage de l'assistant d'avancement (API generateContent). La clé reste sur le
 * serveur (variable GEMINI_API_KEY) et n'est jamais journalisée. Toute panne (pas de clé, délai dépassé,
 * erreur, réponse illisible) renvoie `null` : l'appelant se rabat sur la réponse calculée.
 */
@Injectable()
export class ModeleLangageService {
  private readonly journal = new Logger(ModeleLangageService.name);

  constructor(private readonly config: ConfigService<EnvVariables, true>) {}

  get disponible(): boolean {
    return !!this.config.get("GEMINI_API_KEY", { infer: true });
  }

  /** Envoie la consigne et les données ; renvoie l'objet JSON produit par le modèle, ou `null`. */
  async generer(consigne: string, donnees: string): Promise<unknown> {
    const cle = this.config.get("GEMINI_API_KEY", { infer: true });
    if (!cle) return null;
    const modele = this.config.get("GEMINI_MODELE", { infer: true });
    try {
      const reponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modele)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": cle },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: consigne }] },
          contents: [{ role: "user", parts: [{ text: donnees }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        }),
        signal: AbortSignal.timeout(DELAI_MS),
      });
      if (!reponse.ok) {
        this.journal.warn(`Modèle de langage : réponse ${reponse.status}, l'assistant répond à partir des calculs.`);
        return null;
      }
      const corps = (await reponse.json()) as ReponseGenerateContent;
      const texte = corps.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      return texte ? (JSON.parse(texte) as unknown) : null;
    } catch (erreur) {
      this.journal.warn(`Modèle de langage indisponible (${(erreur as Error).name}), l'assistant répond à partir des calculs.`);
      return null;
    }
  }
}
