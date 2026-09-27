// CU29 — l'API fournit l'état exporté en CSV ; le PDF est composé ici à partir de ces mêmes lignes, puis confié à l'impression du système
// (qui propose « Enregistrer en PDF »), comme le bouton PDF du web. Les deux formats portent donc exactement le même périmètre.

/** Analyse le CSV de l'API : séparateur « ; », guillemets doublés, BOM éventuel. */
export function analyserCsv(texte: string): string[][] {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = "";
  let entreGuillemets = false;
  const brut = texte.replace(/^\uFEFF/, "");
  for (let i = 0; i < brut.length; i++) {
    const c = brut[i];
    if (entreGuillemets) {
      if (c === '"' && brut[i + 1] === '"') {
        champ += '"';
        i++;
      } else if (c === '"') entreGuillemets = false;
      else champ += c;
    } else if (c === '"') entreGuillemets = true;
    else if (c === ";") {
      ligne.push(champ);
      champ = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && brut[i + 1] === "\n") i++;
      ligne.push(champ);
      lignes.push(ligne);
      ligne = [];
      champ = "";
    } else champ += c;
  }
  if (champ !== "" || ligne.length > 0) {
    ligne.push(champ);
    lignes.push(ligne);
  }
  return lignes;
}

const echapper = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const TITRE_ETAT: Record<string, string> = {
  "assiduite-cours": "Assiduité de mes cours",
  progression: "Progression d'une UE",
  "tableau-de-bord": "Tableau de bord des présences",
  avancement: "Avancement des programmes",
};

/** Document imprimable : titre, date d'édition, tableau. Paysage, car l'assiduité compte une colonne par séance. */
export function versHtml(titre: string, lignes: string[][], edition: string): string {
  const [entete, ...corps] = lignes;
  const cellules = (l: string[], balise: "th" | "td") => `<tr>${l.map((v) => `<${balise}>${echapper(v)}</${balise}>`).join("")}</tr>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
@page { size: landscape; margin: 14mm; }
body { font-family: Helvetica, Arial, sans-serif; font-size: 10.5px; color: #0F172A; }
h1 { font-size: 17px; margin: 0 0 2px; }
p { margin: 0 0 12px; color: #475569; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #CBD5E1; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #E3F7EC; color: #16864C; }
tr:nth-child(even) td { background: #F8FAFC; }
</style></head><body>
<h1>${echapper(titre)}</h1>
<p>CFI-CIRAS · édité le ${echapper(edition)}</p>
<table><thead>${cellules(entete ?? [], "th")}</thead><tbody>${corps.map((l) => cellules(l, "td")).join("")}</tbody></table>
</body></html>`;
}
