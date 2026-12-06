import PDFDocument from "pdfkit";

/**
 * CU29 : rendu tabulaire minimal - même forme de données que `versCsv` (lignes = objets plats, entête tirée
 * des clés du premier enregistrement), juste un autre format de sortie. Pagine automatiquement, réimprime
 * l'entête sur chaque nouvelle page.
 */
export function versPdf(titre: string, lignes: Record<string, unknown>[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
    const morceaux: Buffer[] = [];
    doc.on("data", (m: Buffer) => morceaux.push(m));
    doc.on("end", () => resolve(Buffer.concat(morceaux)));
    doc.on("error", reject);

    doc.fontSize(16).font("Helvetica-Bold").text(titre);
    doc.fontSize(9).font("Helvetica").fillColor("#666").text(`Généré le ${new Date().toLocaleDateString("fr-FR")}`);
    doc.moveDown();
    doc.fillColor("#000");

    if (lignes.length === 0) {
      doc.fontSize(11).text("Aucune donnée pour ce périmètre.");
      doc.end();
      return;
    }

    const colonnes = Object.keys(lignes[0]);
    const largeurPage = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const largeurColonne = largeurPage / colonnes.length;

    const entete = (y: number) => {
      doc.font("Helvetica-Bold").fontSize(8).fillColor("#000");
      colonnes.forEach((c, i) => doc.text(c, doc.page.margins.left + i * largeurColonne, y, { width: largeurColonne - 4, ellipsis: true }));
      const yTrait = y + 14;
      doc
        .moveTo(doc.page.margins.left, yTrait)
        .lineTo(doc.page.width - doc.page.margins.right, yTrait)
        .strokeColor("#ccc")
        .stroke();
      return yTrait + 6;
    };

    let y = entete(doc.y);
    doc.font("Helvetica").fontSize(8);

    for (const ligne of lignes) {
      if (y > doc.page.height - doc.page.margins.bottom - 20) {
        doc.addPage();
        y = entete(doc.page.margins.top);
        doc.font("Helvetica").fontSize(8);
      }
      colonnes.forEach((c, i) => {
        const valeur = ligne[c];
        const texte = valeur === null || valeur === undefined ? "" : String(valeur as string | number);
        doc.fillColor("#000").text(texte, doc.page.margins.left + i * largeurColonne, y, { width: largeurColonne - 4, ellipsis: true });
      });
      y += 14;
    }

    doc.end();
  });
}
