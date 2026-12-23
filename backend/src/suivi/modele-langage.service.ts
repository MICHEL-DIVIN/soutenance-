import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../config/env.validation.js";

type ReponseChatCompletions = { choices?: { message?: { content?: string | null } }[] };

/** Ramène `http://hote:8000/`, `http://hote:8000/v1` ou `http://hote:8000/v1/` à `http://hote:8000`. */
function racine(url: string): string {
  return url.trim().replace(/\/+$/, "").replace(/\/v1$/, "");
}

/** Certains modèles entourent le JSON d'un bloc de code Markdown : on le retire avant de lire. */
function sansBlocDeCode(texte: string): string {
  const t = texte.trim();
  const bloc = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  return bloc ? bloc[1] : t;
}

/**
 * CU25 - Appel du modèle de langage de l'assistant d'avancement : Qwen, hébergé sur notre propre serveur, sans
 * service tiers. Le serveur (vLLM, Ollama, llama.cpp...) expose l'API compatible OpenAI :
 * POST {LLM_URL}/v1/chat/completions. La clé éventuelle (LLM_CLE) reste sur le serveur et n'est jamais
 * journalisée. Toute panne (pas d'adresse, délai dépassé, erreur, réponse illisible) renvoie `null` :
 * l'appelant se rabat sur la réponse calculée.
 */
@Injectable()
export class ModeleLangageService {
  private readonly journal = new Logger(ModeleLangageService.name);

  constructor(private readonly config: ConfigService<EnvVariables, true>) {}

  get disponible(): boolean {
    return !!this.config.get("LLM_URL", { infer: true });
  }

  /** Envoie la consigne et les données ; renvoie l'objet JSON produit par le modèle, ou `null`. */
  async generer(consigne: string, donnees: string): Promise<unknown> {
    const url = this.config.get("LLM_URL", { infer: true });
    if (!url) return null;
    const modele = this.config.get("LLM_MODELE", { infer: true });
    const cle = this.config.get("LLM_CLE", { infer: true });
    // Au-delà, l'utilisateur attend trop : l'assistant répond alors seul, à partir des calculs (12 s par défaut).
    const delai = this.config.get("LLM_DELAI_MS", { infer: true });
    const entetes: Record<string, string> = { "Content-Type": "application/json" };
    if (cle) entetes.Authorization = `Bearer ${cle}`;
    try {
      const reponse = await fetch(`${racine(url)}/v1/chat/completions`, {
        method: "POST",
        headers: entetes,
        body: JSON.stringify({
          model: modele,
          messages: [
            { role: "system", content: consigne },
            { role: "user", content: donnees },
          ],
          response_format: { type: "json_object" },
          temperature: 0.2,
          stream: false,
        }),
        signal: AbortSignal.timeout(delai),
      });
      if (!reponse.ok) {
        this.journal.warn(`Modèle de langage : réponse ${reponse.status}, l'assistant répond à partir des calculs.`);
        return null;
      }
      const corps = (await reponse.json()) as ReponseChatCompletions;
      const texte = sansBlocDeCode(corps.choices?.[0]?.message?.content ?? "");
      return texte ? (JSON.parse(texte) as unknown) : null;
    } catch (erreur) {
      this.journal.warn(`Modèle de langage indisponible (${(erreur as Error).name}), l'assistant répond à partir des calculs.`);
      return null;
    }
  }
}
