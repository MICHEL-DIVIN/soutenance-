import PDFDocument from "pdfkit";

/**
 * CU29 : rendu tabulaire des exports - même forme de données que `versCsv` (lignes = objets plats, entête tirée des
 * clés du premier enregistrement), mis en page pour être lu et imprimé :
 * - largeur de chaque colonne proportionnelle à son contenu (un nom d'UE n'est pas tassé comme un statut) ;
 * - hauteur de ligne calculée sur la cellule la plus haute : un texte qui passe à la ligne ne chevauche jamais la
 *   ligne suivante ;
 * - format paysage dès que le tableau est large, lignes alternées, entête répétée et numéro de page ;
 * - `regrouperPar` : les colonnes communes à un groupe (la séance d'une liste de présences) sont écrites une fois
 *   en tête de groupe au lieu d'être répétées sur chaque ligne.
 */
export type OptionsPdf = {
  /** Colonnes qui définissent un groupe ; retirées du tableau et écrites en bandeau au début de chaque groupe. */
  regrouperPar?: string[];
  /** Résumé ajouté au bandeau du groupe (ex. « 10 présents · 1 absent »). */
  resumeGroupe?: (lignes: Record<string, unknown>[]) => string;
  /** Couleur du texte d'une cellule selon sa valeur, par colonne (ex. Statut « Absent » en rouge). */
  couleurs?: Record<string, Record<string, string>>;
};

const MARGE = 36;
const TAILLE = 8;
const PADDING_X = 4;
const PADDING_Y = 4;
const LARGEUR_MIN = 38;
const VERT = "#0b7a47";
const VERT_PALE = "#e6f2ec";
const ZEBRE = "#f6f8f7";
const GRIS = "#6b7785";
const TRAIT = "#d9e1dc";

/** « 2026-10-18 » → « 18/10/2026 » ; toute autre valeur est rendue telle quelle. */
function texteCellule(valeur: unknown): string {
  if (valeur === null || valeur === undefined) return "";
  const texte = String(valeur as string | number);
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte);
  return date ? `${date[3]}/${date[2]}/${date[1]}` : texte;
}

export function versPdf(titre: string, lignes: Record<string, unknown>[], options: OptionsPdf = {}): Promise<Buffer> {
  const groupes = (options.regrouperPar ?? []).filter((c) => lignes.length > 0 && c in lignes[0]);
  const colonnes = lignes.length ? Object.keys(lignes[0]).filter((c) => !groupes.includes(c)) : [];
  const paysage = colonnes.length > 6;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: MARGE, size: "A4", layout: paysage ? "landscape" : "portrait", bufferPages: true });
    const morceaux: Buffer[] = [];
    doc.on("data", (m: Buffer) => morceaux.push(m));
    doc.on("end", () => resolve(Buffer.concat(morceaux)));
    doc.on("error", reject);

    const gauche = MARGE;
    const largeurPage = doc.page.width - 2 * MARGE;
    const basUtile = () => doc.page.height - MARGE - 18; // place réservée au numéro de page

    doc.font("Helvetica-Bold").fontSize(16).fillColor("#000").text(titre, gauche, MARGE);
    const maintenant = new Date();
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(GRIS)
      .text(`Généré le ${maintenant.toLocaleDateString("fr-FR")} à ${maintenant.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · ${lignes.length} ligne${lignes.length > 1 ? "s" : ""}`);
    doc.moveDown(0.8);

    if (lignes.length === 0) {
      doc.fontSize(11).fillColor("#000").text("Aucune donnée pour ce périmètre.");
      numeroterPages(doc);
      doc.end();
      return;
    }

    // --- Largeurs. `naturelle` : le texte le plus long de la colonne sur une seule ligne ; `minimale` : son mot le plus
    // long, pour qu'un mot ne soit jamais coupé en deux (« Bakoum-a »). Entête comprise dans les deux mesures.
    const mesure = (texte: string, gras: boolean) => {
      doc.font(gras ? "Helvetica-Bold" : "Helvetica").fontSize(TAILLE);
      return doc.widthOfString(texte);
    };
    const motLePlusLong = (texte: string, gras: boolean) => Math.max(0, ...texte.split(/\s+/).map((m) => mesure(m, gras)));
    const naturelles: number[] = [];
    const minimales: number[] = [];
    for (const c of colonnes) {
      let nat = mesure(c, true);
      let min = motLePlusLong(c, true);
      for (const l of lignes) {
        const t = texteCellule(l[c]);
        nat = Math.max(nat, mesure(t, false));
        min = Math.max(min, motLePlusLong(t, false));
      }
      naturelles.push(nat + 2 * PADDING_X);
      minimales.push(Math.max(LARGEUR_MIN, Math.min(nat, min) + 2 * PADDING_X));
    }
    const total = naturelles.reduce((t, w) => t + w, 0);
    const totalMin = minimales.reduce((t, w) => t + w, 0);
    let largeurs: number[];
    if (total <= largeurPage) {
      // Tout tient sur une ligne : la place en plus est répartie au prorata.
      largeurs = naturelles.map((w) => (w * largeurPage) / total);
    } else if (totalMin >= largeurPage) {
      // Même mot à mot, le tableau déborde : réduction proportionnelle des minimums (cas extrême).
      largeurs = minimales.map((w) => (w * largeurPage) / totalMin);
    } else {
      // Chaque colonne reçoit son minimum, puis l'espace restant au prorata de ce qui lui manque pour tenir sur une ligne.
      const reste = largeurPage - totalMin;
      const manque = naturelles.reduce((t, w, i) => t + (w - minimales[i]), 0);
      largeurs = naturelles.map((w, i) => minimales[i] + ((w - minimales[i]) * reste) / manque);
    }
    const abscisses = largeurs.map((_, i) => gauche + largeurs.slice(0, i).reduce((t, w) => t + w, 0));

    const hauteurLigne = (valeurs: string[], gras = false) => {
      doc.font(gras ? "Helvetica-Bold" : "Helvetica").fontSize(TAILLE);
      return Math.max(...valeurs.map((v, i) => doc.heightOfString(v || " ", { width: largeurs[i] - 2 * PADDING_X }))) + 2 * PADDING_Y;
    };

    const ecrireLigne = (valeurs: string[], y: number, h: number, couleur: (i: number) => string, gras = false) => {
      doc.font(gras ? "Helvetica-Bold" : "Helvetica").fontSize(TAILLE);
      valeurs.forEach((v, i) => doc.fillColor(couleur(i)).text(v, abscisses[i] + PADDING_X, y + PADDING_Y, { width: largeurs[i] - 2 * PADDING_X, height: h, lineBreak: true }));
    };

    const entete = (y: number) => {
      const h = hauteurLigne(colonnes, true);
      doc.rect(gauche, y, largeurPage, h).fill(VERT);
      ecrireLigne(colonnes, y, h, () => "#ffffff", true);
      return y + h;
    };

    let y = entete(doc.y);
    let zebre = false;
    let groupeCourant: string | null = null;

    lignes.forEach((ligne, index) => {
      const valeurs = colonnes.map((c) => texteCellule(ligne[c]));
      const h = hauteurLigne(valeurs);

      const cleGroupe = groupes.map((g) => texteCellule(ligne[g])).join(" · ");
      const nouveauGroupe = groupes.length > 0 && cleGroupe !== groupeCourant;
      let libelleGroupe = "";
      let hGroupe = 0;
      if (nouveauGroupe) {
        const membres = lignes.slice(index).filter((l) => groupes.map((g) => texteCellule(l[g])).join(" · ") === cleGroupe);
        libelleGroupe = options.resumeGroupe ? `${cleGroupe} · ${options.resumeGroupe(membres)}` : cleGroupe;
        doc.font("Helvetica-Bold").fontSize(TAILLE + 0.5);
        hGroupe = doc.heightOfString(libelleGroupe, { width: largeurPage - 2 * PADDING_X }) + 2 * PADDING_Y + 4;
      }

      // Saut de page : un bandeau de groupe n'est jamais laissé seul en bas de page.
      if (y + hGroupe + h > basUtile()) {
        doc.addPage();
        y = entete(MARGE);
        zebre = false;
      }

      if (nouveauGroupe) {
        y += 4;
        doc.rect(gauche, y, largeurPage, hGroupe - 4).fill(VERT_PALE);
        doc.font("Helvetica-Bold").fontSize(TAILLE + 0.5).fillColor(VERT).text(libelleGroupe, gauche + PADDING_X, y + PADDING_Y, { width: largeurPage - 2 * PADDING_X });
        y += hGroupe - 4;
        groupeCourant = cleGroupe;
        zebre = false;
      }

      if (zebre) doc.rect(gauche, y, largeurPage, h).fill(ZEBRE);
      ecrireLigne(valeurs, y, h, (i) => options.couleurs?.[colonnes[i]]?.[valeurs[i]] ?? "#1e2a3b");
      doc.moveTo(gauche, y + h).lineTo(gauche + largeurPage, y + h).lineWidth(0.5).strokeColor(TRAIT).stroke();
      y += h;
      zebre = !zebre;
    });

    numeroterPages(doc);
    doc.end();
  });
}

/** « Page 1 / 3 » en bas de chaque page (pages tamponnées, `bufferPages`). */
function numeroterPages(doc: PDFKit.PDFDocument) {
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    // Écrire dans la marge basse : la marge est levée le temps du texte, sinon pdfkit ouvrirait une page.
    const marge = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(GRIS)
      .text(`eduKa · Page ${i - start + 1} / ${count}`, MARGE, doc.page.height - MARGE + 6, { width: doc.page.width - 2 * MARGE, align: "right", lineBreak: false });
    doc.page.margins.bottom = marge;
  }
}
