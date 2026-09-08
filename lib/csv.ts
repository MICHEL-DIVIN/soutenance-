function escapeCsvCell(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Téléchargement CSV côté client — pas de backend, donc "Exporter"/"Rapport"/
 * "Excel" produisent un vrai fichier à partir des données déjà à l'écran
 * plutôt qu'un bouton qui ne fait rien. Le BOM UTF-8 (﻿) est nécessaire
 * pour qu'Excel affiche correctement les accents français. */
export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
