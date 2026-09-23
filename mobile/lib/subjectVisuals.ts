import type { IoniconName } from "@/lib/icons";
import type { TintKey } from "@/theme/colors";

// Contrairement à l'ancien data/subjects.ts (table de 2-3 matières mockées avec
// icône/couleur choisies à la main), les UE réelles viennent de l'API et sont
// trop nombreuses pour être cataloguées une par une. Chaque UE reçoit une
// icône et une teinte stables (dérivées de son code), pour garder le même
// principe visuel — un repère constant par matière — sans inventer de
// signification qu'on ne connaît pas.
const ICONES: IoniconName[] = [
  "book-outline",
  "code-slash-outline",
  "calculator-outline",
  "flask-outline",
  "globe-outline",
  "stats-chart-outline",
  "hardware-chip-outline",
  "server-outline",
];
const TEINTES: TintKey[] = ["blue", "purple", "green", "pink", "orange", "teal", "indigo"];

function hash(texte: string) {
  let h = 0;
  for (let i = 0; i < texte.length; i++) h = (h * 31 + texte.charCodeAt(i)) >>> 0;
  return h;
}

export function iconeUE(code: string): IoniconName {
  return ICONES[hash(code) % ICONES.length];
}

export function teinteUE(code: string): TintKey {
  return TEINTES[hash(code) % TEINTES.length];
}
