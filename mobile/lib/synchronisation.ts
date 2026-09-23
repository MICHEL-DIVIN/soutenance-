import { AppState } from "react-native";
import { api, ErreurApi } from "./api";
import { marquerEchecs, retirerScansEnAttente, scansEnAttente, pretePourUtilisation, type ScanEnAttente } from "./filePointage";
import { enLigne, onChangementReseau } from "./reseau";

/**
 * Vidage automatique de la file de pointage hors ligne (CU17 hors ligne) dès le retour du réseau — déclenché
 * par la transition offline→online (`reseau.ts`), et rejoué à l'activation de l'app (`AppState`) au cas où la
 * transition aurait eu lieu pendant que l'app était tuée en arrière-plan.
 */

const TAILLE_LOT_MAX = 50; // doit rester égal à @ArrayMaxSize sur ScannerDiffereDto (backend)

type ReponseItem = { idLocal: string; ok: boolean; code?: string; deja?: boolean };

let enCours = false;
let demarre = false;

function decouperEnLots<T>(items: T[], taille: number): T[][] {
  const lots: T[][] = [];
  for (let i = 0; i < items.length; i += taille) lots.push(items.slice(i, i + taille));
  return lots;
}

export async function drainerFilePointage(): Promise<void> {
  if (enCours || !enLigne()) return;
  enCours = true;
  try {
    await pretePourUtilisation();
    const enAttente = scansEnAttente();
    if (enAttente.length === 0) return;

    for (const lot of decouperEnLots(enAttente, TAILLE_LOT_MAX)) {
      let resultats: ReponseItem[];
      try {
        resultats = await api<ReponseItem[]>("pointage/scan-differe", { methode: "POST", corps: { scans: versPayload(lot) } });
      } catch (e) {
        // Panne réseau ou serveur : on arrête ce passage, la prochaine reconnexion/activation réessaiera
        // l'intégralité de la file — aucune entrée n'est perdue.
        if (e instanceof ErreurApi && e.code === "RESEAU") return;
        throw e;
      }

      const reussis = resultats.filter((r) => r.ok).map((r) => r.idLocal);
      const echoues = resultats.filter((r) => !r.ok).map((r) => ({ idLocal: r.idLocal, erreur: r.code ?? "ERREUR" }));
      if (reussis.length > 0) await retirerScansEnAttente(reussis);
      if (echoues.length > 0) await marquerEchecs(echoues);
    }
  } finally {
    enCours = false;
  }
}

function versPayload(lot: ScanEnAttente[]) {
  return lot.map(({ tentativesEchouees, derniereErreur, ...item }) => item);
}

const INTERVALLE_SONDAGE_MS = 20_000; // filet de sécurité : sans NetInfo, pas de notification instantanée du retour réseau (voir reseau.ts)

/** À appeler une seule fois (voir `app/_layout.tsx`) : câble les déclencheurs de synchronisation. */
export function demarrerSynchronisation(): void {
  if (demarre) return;
  demarre = true;

  onChangementReseau((estEnLigne) => {
    if (estEnLigne) void drainerFilePointage();
  });

  AppState.addEventListener("change", (etat) => {
    if (etat === "active") void drainerFilePointage();
  });

  setInterval(() => void drainerFilePointage(), INTERVALLE_SONDAGE_MS);

  void drainerFilePointage();
}
