/**
 * CSV minimal (RFC 4180) : entête tirée des clés du premier enregistrement, valeurs échappées si elles
 * contiennent une virgule, un guillemet ou un retour à la ligne.
 */
export function versCsv(lignes: Record<string, unknown>[]): string {
  if (lignes.length === 0) return "";
  const colonnes = Object.keys(lignes[0]);
  const echapper = (valeur: unknown): string => {
    let texte: string;
    if (valeur === null || valeur === undefined) texte = "";
    else if (valeur instanceof Date) texte = valeur.toISOString();
    else if (typeof valeur === "object") texte = JSON.stringify(valeur);
    else texte = String(valeur as string | number | boolean);
    return /[",\n]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
  };
  const entete = colonnes.join(",");
  const corps = lignes.map((ligne) => colonnes.map((c) => echapper(ligne[c])).join(","));
  return [entete, ...corps].join("\n");
}
