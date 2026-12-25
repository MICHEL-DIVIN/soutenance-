/**
 * CU25 - Interroger l'assistant sur l'avancement d'un cours.
 *
 * L'assistant ne devine rien : il repère dans la question le cours (ECUE) et la classe visés, puis rédige sa
 * réponse à partir des chiffres de l'avancement (CU23), qui viennent des seules fiches de cours signées :
 * avancement horaire (heures des séances à fiche signée / volume horaire) et contenus notionnels traités (cités
 * par une fiche signée). La prédiction compare le rythme déjà constaté (part des contenus traitée par heure
 * signée) aux heures de séances encore prévues à l'emploi du temps.
 *
 * Fonctions pures, sans base de données : le service leur passe les lignes d'avancement déjà calculées.
 */

/** Une ligne d'avancement (un ECUE dans une classe), complétée des heures de séances encore prévues. */
export type LigneAssistant = {
  /** `id` : classe du catalogue ; `classeAnneeId` : sa classe de l'année (modèle v7). */
  classe: { id: string; nom: string; niveau?: string | null; classeAnneeId?: string; anneeId?: string };
  ue: { id: string; code: string; nom: string; volumeHoraire: number };
  enseignant: string;
  /** Avancement horaire : heures des séances dont la fiche est signée / volume horaire, en %. */
  taux: number;
  /** Part des contenus notionnels traités, en %. */
  tauxContenus: number;
  heuresSignees: number;
  heuresEffectuees: number;
  contenusTraites: number;
  contenusNonTraites: number;
  contenusTotal: number;
  seancesEffectuees: number;
  seancesNonDocumentees: number;
  fichesEnAttente: number;
  fichesContestees: number;
  heuresRestantesPrevues: number;
};

export type ReponseAssistant = { paragraphes: string[]; suggestions: string[] };

/** Même seuil que le tableau d'avancement (`web/lib/progression.ts`) : en deçà, l'écart tient à l'arrondi. */
export const SEUIL_RETARD_POINTS = 15;

/** Mots qui ne désignent ni un cours ni une classe : ils sont ignorés pour la recherche. */
const MOTS_VIDES = new Set(
  (
    "a au aux avec ce ces cet cette comment combien dans de des du elle en est et il je la le les leur ma mes mon " +
    "ne nous on ou par pas pour quand que quel quelle quelles quels qui sa se ses son sont sur ta tes ton tu un une " +
    "vous va vont etre ete fait faite faits faites dit dire peux peut pourrais pourriez donne donner montre montrer " +
    "ou est en point etat ecue ue cours cour matiere programme programmes avancement avance avancer progression " +
    "chapitre chapitres contenu contenus notion notions notionnel notionnels retard retards fini finir finira termine terminer terminera fin classe classes niveau " +
    "semestre annee heure heures seance seances temps rythme bien encore deja combien aujourd hui moment situation"
  ).split(/\s+/),
);

/** Minuscules, sans accents ; « Licence 2 » devient « l2 » et « Master 1 » « m1 », comme les niveaux des classes. */
export function normaliser(texte: string): string[] {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\blicence\s*([1-3])\b/g, "l$1")
    .replace(/\bmaster\s*([12])\b/g, "m$1")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

const significatifs = (mots: string[]) => mots.filter((m) => m.length >= 3 && !MOTS_VIDES.has(m));

/** « reseau » et « reseaux », « systeme » et « systemes » se valent : on compare les cinq premières lettres. */
function memeMot(a: string, b: string): boolean {
  if (a === b) return true;
  return a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5);
}

/** Retire de `restants` les mots de la question qui correspondent à `cibles`, et renvoie leur nombre. */
function consommer(restants: string[], cibles: string[]): number {
  let trouves = 0;
  for (const cible of cibles) {
    const i = restants.findIndex((m) => memeMot(m, cible));
    if (i >= 0) {
      restants.splice(i, 1);
      trouves++;
    }
  }
  return trouves;
}

function meilleurs<T>(candidats: { valeur: T; score: number }[]): T[] {
  const max = Math.max(0, ...candidats.map((c) => c.score));
  return max === 0 ? [] : candidats.filter((c) => c.score === max).map((c) => c.valeur);
}

/** Les ECUE et les classes que la question désigne (listes vides si rien ne correspond). */
export function comprendre(question: string, lignes: LigneAssistant[]) {
  const mots = normaliser(question);
  const ues = [...new Map(lignes.map((l) => [l.ue.id, l.ue])).values()];
  const classes = [...new Map(lignes.map((l) => [l.classe.id, l.classe])).values()];

  const scoresUe = ues.map((ue) => {
    const restants = significatifs(mots);
    const code = normaliser(ue.code).join("");
    const parCode = code.length >= 3 && mots.some((m) => m === code) ? 5 : 0;
    return { valeur: ue.id, score: parCode + consommer(restants, significatifs(normaliser(ue.nom))) };
  });
  const ueIds = meilleurs(scoresUe);

  // Les mots déjà pris par le nom du cours ne servent pas une seconde fois à trouver la classe
  // (un ECUE « Réseaux » ne doit pas désigner à lui seul la classe « L2 Réseaux et Télécoms »).
  const restantsClasse = mots.filter((m) => m.length >= 2 && !MOTS_VIDES.has(m));
  for (const id of ueIds.slice(0, 1)) consommer(restantsClasse, significatifs(normaliser(ues.find((u) => u.id === id)!.nom)));
  const scoresClasse = classes.map((c) => {
    const restants = [...restantsClasse];
    const motsClasse = [...new Set([...normaliser(c.nom), ...(c.niveau ? [c.niveau.toLowerCase()] : [])])].filter((m) => m.length >= 2 && !MOTS_VIDES.has(m));
    return { valeur: c.id, score: consommer(restants, motsClasse) };
  });
  const classeIds = meilleurs(scoresClasse);

  return { ueIds, classeIds, parleDeRetard: mots.some((m) => m.startsWith("retard")) };
}

const pluriel = (n: number, singulier: string, plurielForme: string) => `${n} ${n > 1 ? plurielForme : singulier}`;
const heures = (h: number) => `${String(Math.round(h * 10) / 10).replace(".", ",")} h`;

/** Points de retard : part des heures faites (fiches signées) moins part des contenus notionnels traités
 * (0 sous le seuil, ou quand l'ECUE n'a pas encore de contenus notionnels). */
export function retard(l: Pick<LigneAssistant, "taux" | "tauxContenus" | "contenusTotal" | "heuresSignees">): number {
  if (l.contenusTotal <= 0 || l.heuresSignees <= 0) return 0;
  const ecart = Math.round(l.taux - l.tauxContenus);
  return ecart >= SEUIL_RETARD_POINTS ? ecart : 0;
}

/** « À ce rythme… » : le cours sera-t-il fini avec les séances encore prévues ? */
export function prediction(l: LigneAssistant): string {
  const reste = l.heuresRestantesPrevues;
  if (l.contenusTotal === 0) {
    const resteVolume = Math.max(0, l.ue.volumeHoraire - l.heuresSignees);
    if (resteVolume <= 0) return "Tout le volume horaire est fait.";
    if (reste >= resteVolume) return `Il reste ${heures(resteVolume)} du volume horaire à faire et ${heures(reste)} de séances prévues : il sera fini à temps.`;
    return `Il reste ${heures(resteVolume)} du volume horaire à faire, mais seulement ${heures(reste)} de séances prévues : il ne sera pas fini à temps (il manque environ ${heures(resteVolume - reste)}).`;
  }
  if (l.tauxContenus >= 100) return "Tous les contenus notionnels sont traités.";
  if (l.heuresSignees <= 0 || l.tauxContenus <= 0) {
    return reste > 0 ? `Aucun contenu notionnel n'est encore traité. Il reste ${heures(reste)} de séances prévues.` : "Aucun contenu notionnel n'est encore traité et aucune séance n'est prévue.";
  }
  const besoin = Math.ceil((100 - l.tauxContenus) / (l.tauxContenus / l.heuresSignees));
  if (reste >= besoin) {
    return `À ce rythme, il faut encore environ ${heures(besoin)} pour traiter tout le programme. Il reste ${heures(reste)} de séances prévues : il sera fini à temps.`;
  }
  return `À ce rythme, il faut encore environ ${heures(besoin)} pour traiter tout le programme, mais il ne reste que ${heures(reste)} de séances prévues : il ne sera pas fini à temps (il manque environ ${heures(besoin - reste)}).`;
}

/** Réponse complète sur un cours dans une classe. */
export function decrire(l: LigneAssistant, avecEnseignant: boolean): string[] {
  const paragraphes = [`${l.ue.nom} en ${l.classe.nom} : ${l.taux} % du volume horaire est fait.`];
  if (l.contenusTotal > 0) {
    paragraphes.push(`${pluriel(l.contenusTraites, "contenu notionnel traité", "contenus notionnels traités")} sur ${l.contenusTotal} (${l.tauxContenus} %), ${pluriel(l.contenusNonTraites, "pas encore traité", "pas encore traités")}.`);
  }
  paragraphes.push(
    `${heures(l.heuresSignees)} attestées par des fiches signées sur ${heures(l.ue.volumeHoraire)} prévues ; ${heures(l.heuresEffectuees)} de cours faites, en ${pluriel(l.seancesEffectuees, "séance", "séances")}.${avecEnseignant ? ` Enseignant : ${l.enseignant}.` : ""}`,
  );
  if (retard(l) > 0) {
    paragraphes.push(`Le cours est en retard : ${l.taux} % des heures sont faites, mais seulement ${l.tauxContenus} % des contenus notionnels sont traités.`);
  } else if (l.heuresSignees > 0 && l.contenusTotal > 0) {
    paragraphes.push("Le programme avance au même rythme que les heures : pas de retard.");
  }
  paragraphes.push(prediction(l));
  if (l.fichesEnAttente > 0) {
    paragraphes.push(l.fichesEnAttente > 1 ? `${l.fichesEnAttente} fiches de cours attendent la signature de l'enseignant : elles ne comptent pas encore.` : "Une fiche de cours attend la signature de l'enseignant : elle ne compte pas encore.");
  }
  if (l.fichesContestees > 0) paragraphes.push(`${pluriel(l.fichesContestees, "fiche contestée doit", "fiches contestées doivent")} être reprise${l.fichesContestees > 1 ? "s" : ""} par le délégué.`);
  if (l.seancesNonDocumentees > 0) paragraphes.push(`${pluriel(l.seancesNonDocumentees, "séance faite n'a", "séances faites n'ont")} pas de fiche de cours.`);
  return paragraphes;
}

const question = (l: LigneAssistant) => `Où en est ${l.ue.nom} en ${l.classe.nom} ?`;
const resume = (l: LigneAssistant) => {
  return `${l.ue.nom} en ${l.classe.nom} : ${l.taux} % des heures faites${retard(l) > 0 ? `, ${l.tauxContenus} % des contenus traités, en retard` : ""}.`;
};
const QUESTION_RETARD = "Quels cours sont en retard ?";

/** Répond à la question, dans le périmètre des lignes reçues (les cours de l'enseignant, ou tous pour la division). */
export function repondre(texte: string, lignes: LigneAssistant[], avecEnseignant: boolean): ReponseAssistant {
  if (lignes.length === 0) {
    return { paragraphes: ["Aucun cours n'est encore planifié dans votre périmètre : je n'ai rien à analyser pour le moment."], suggestions: [] };
  }
  const { ueIds, classeIds, parleDeRetard } = comprendre(texte, lignes);
  const parRetard = [...lignes].sort((a, b) => retard(b) - retard(a) || a.taux - b.taux);

  if (ueIds.length > 0) {
    const duCours = lignes.filter((l) => ueIds.includes(l.ue.id));
    const choisies = classeIds.length ? duCours.filter((l) => classeIds.includes(l.classe.id)) : duCours;
    if (choisies.length === 0) {
      return {
        paragraphes: [`Ce cours n'est pas enseigné dans cette classe. Il l'est en : ${[...new Set(duCours.map((l) => l.classe.nom))].join(", ")}.`],
        suggestions: duCours.slice(0, 3).map(question),
      };
    }
    if (choisies.length === 1) {
      const l = choisies[0];
      const autres = duCours.filter((x) => x !== l).slice(0, 2).map(question);
      return { paragraphes: decrire(l, avecEnseignant), suggestions: [...autres, QUESTION_RETARD] };
    }
    return {
      paragraphes: [`J'ai trouvé ${choisies.length} cours qui correspondent. Précisez la classe pour avoir le détail :`, ...choisies.slice(0, 8).map(resume)],
      suggestions: choisies.slice(0, 4).map(question),
    };
  }

  if (classeIds.length > 0) {
    const deLaClasse = parRetard.filter((l) => classeIds.includes(l.classe.id));
    const enRetard = deLaClasse.filter((l) => retard(l) > 0);
    const moyenne = Math.round(deLaClasse.reduce((t, l) => t + l.taux, 0) / deLaClasse.length);
    const noms = [...new Set(deLaClasse.map((l) => l.classe.nom))].join(", ");
    return {
      paragraphes: [
        `${noms} : ${pluriel(deLaClasse.length, "cours suivi", "cours suivis")}, ${moyenne} % du volume horaire fait en moyenne.`,
        enRetard.length ? `${pluriel(enRetard.length, "cours a", "cours ont")} du retard :` : "Aucun cours n'a de retard notable dans cette classe.",
        ...enRetard.slice(0, 6).map(resume),
      ],
      suggestions: (enRetard.length ? enRetard : deLaClasse).slice(0, 3).map(question),
    };
  }

  if (parleDeRetard) {
    const enRetard = parRetard.filter((l) => retard(l) > 0);
    if (enRetard.length === 0) {
      return { paragraphes: ["Aucun cours n'a de retard notable : partout, les contenus notionnels avancent au rythme des heures faites."], suggestions: parRetard.slice(0, 2).map(question) };
    }
    return {
      paragraphes: [`${pluriel(enRetard.length, "cours a", "cours ont")} du retard, du plus en retard au moins en retard :`, ...enRetard.slice(0, 6).map(resume)],
      suggestions: enRetard.slice(0, 3).map(question),
    };
  }

  return {
    paragraphes: [
      "Je réponds aux questions sur l'avancement des cours, à partir des fiches de cours signées.",
      "Écrivez le nom d'un ECUE et, si besoin, la classe. Vous pouvez aussi demander quels cours sont en retard.",
    ],
    suggestions: [QUESTION_RETARD, ...parRetard.slice(0, 2).map(question)],
  };
}

// --- Modèle de langage (CU25) : consigne, données transmises et contrôle de la réponse ---

/** Consigne rédigée pour le CFI-CIRAS : le modèle reformule, il ne calcule ni n'invente rien. */
export const CONSIGNE_MODELE = `Tu es l'assistant d'avancement d'eduKa, l'application de suivi des enseignements du CFI-CIRAS à Brazzaville.
Tu réponds au chef de la division des affaires pédagogiques, ou à un enseignant, qui t'interroge sur l'avancement des cours.
Règles :
1. Réponds uniquement à partir des données fournies. Si la réponse n'y est pas, dis-le simplement.
2. Ne modifie jamais un chiffre : recopie tels quels les pourcentages et les heures fournis. N'en calcule pas de nouveaux.
3. Quand tu dis qu'un contenu notionnel est traité, cite la fiche de cours signée qui le prouve, par sa date (par exemple « fiche du 12 novembre »).
4. pourcentageDuVolumeHoraire est la part des heures faites (fiches signées), pourcentageContenusTraites la part des contenus notionnels traités. Un cours n'est en retard que si enRetard vaut true. Ne parle jamais de « points de retard » ni d'écart en points : pour expliquer un retard, compare seulement la part des heures faites et la part des contenus traités. Pour dire s'il sera fini à temps, reprends la phrase "prediction" fournie.
5. Écris en français simple, en phrases courtes, cinq phrases au plus. Pas de titre, pas de liste, pas de tiret, pas de mise en forme.
6. Si la question ne porte pas sur l'avancement des cours, réponds que tu ne traites que ce sujet.
Réponds en JSON : {"paragraphes": ["...", "..."]}`;

/** Le cours (dans une classe) que la question désigne sans ambiguïté, sinon `null`. */
export function cibleUnique(texte: string, lignes: LigneAssistant[]): LigneAssistant | null {
  const { ueIds, classeIds } = comprendre(texte, lignes);
  if (ueIds.length === 0) return null;
  const duCours = lignes.filter((l) => ueIds.includes(l.ue.id));
  const choisies = classeIds.length ? duCours.filter((l) => classeIds.includes(l.classe.id)) : duCours;
  return choisies.length === 1 ? choisies[0] : null;
}

/**
 * Division des affaires pédagogiques : cible d'une question de suite (« et en L2 ? », « et son enseignant ? »).
 * Le cours ou la classe que la question ne nomme pas sont repris de la question précédente.
 */
export function cibleAvecContexte(texte: string, precedentes: string[], lignes: LigneAssistant[]): LigneAssistant | null {
  const directe = cibleUnique(texte, lignes);
  if (directe) return directe;
  const actuelle = comprendre(texte, lignes);
  for (const avant of [...precedentes].reverse()) {
    const passee = comprendre(avant, lignes);
    const ueIds = actuelle.ueIds.length ? actuelle.ueIds : passee.ueIds;
    const classeIds = actuelle.classeIds.length ? actuelle.classeIds : passee.classeIds;
    if (ueIds.length === 0) continue;
    const choisies = lignes.filter((l) => ueIds.includes(l.ue.id) && (!classeIds.length || classeIds.includes(l.classe.id)));
    if (choisies.length === 1) return choisies[0];
  }
  return null;
}

/** Synthèses calculées pour la division : par classe et par enseignant (chiffres recopiés tels quels par le modèle). */
export function syntheses(lignes: LigneAssistant[]) {
  const regrouper = (cle: (l: LigneAssistant) => string) => {
    const groupes = new Map<string, LigneAssistant[]>();
    for (const l of lignes) groupes.set(cle(l), [...(groupes.get(cle(l)) ?? []), l]);
    return [...groupes.entries()].map(([nom, ls]) => {
      const volume = ls.reduce((t, l) => t + l.ue.volumeHoraire, 0);
      const signees = Math.round(ls.reduce((t, l) => t + l.heuresSignees, 0) * 10) / 10;
      return {
        nom,
        nombreDeCours: ls.length,
        heuresSignees: signees,
        heuresPrevuesAuProgramme: volume,
        pourcentageDuVolumeHoraire: volume > 0 ? Math.round(Math.min(100, (signees / volume) * 100)) : 0,
        contenusNotionnelsTraites: ls.reduce((t, l) => t + l.contenusTraites, 0),
        contenusNotionnelsTotal: ls.reduce((t, l) => t + l.contenusTotal, 0),
        coursEnRetard: ls.filter((l) => retard(l) > 0).map((l) => l.ue.nom),
        seancesSansFiche: ls.reduce((t, l) => t + l.seancesNonDocumentees, 0),
        fichesEnAttenteDeSignature: ls.reduce((t, l) => t + l.fichesEnAttente, 0),
        fichesContestees: ls.reduce((t, l) => t + l.fichesContestees, 0),
      };
    });
  };
  return { parClasse: regrouper((l) => l.classe.nom), parEnseignant: regrouper((l) => l.enseignant) };
}

/** Consigne de la division des affaires pédagogiques : mêmes garde-fous, réponses plus complètes et suivi de la
 * conversation. Toujours en lecture seule : l'assistant n'agit sur rien. */
export const CONSIGNE_MODELE_DIVISION = `Tu es l'assistant d'avancement d'eduKa, l'application de suivi des enseignements du CFI-CIRAS à Brazzaville.
Tu réponds au chef de la division des affaires pédagogiques, qui pilote l'avancement de tous les cours. Tu ne fais que lire et expliquer : tu ne modifies rien et tu ne promets aucune action.
Règles :
1. Réponds uniquement à partir des données fournies. Si la réponse n'y est pas, dis-le simplement et indique quelle question poser à la place.
2. Ne modifie jamais un chiffre : recopie tels quels les pourcentages et les heures fournis. N'en calcule pas de nouveaux. Pour une classe ou un enseignant, utilise les synthèses fournies (parClasse, parEnseignant).
3. Quand tu dis qu'un contenu notionnel est traité, cite la fiche de cours signée qui le prouve, par sa date. Un contenu découpé en sous-contenus n'est traité que lorsque tous ses sous-contenus le sont.
4. pourcentageDuVolumeHoraire est la part des heures faites (fiches signées), pourcentageContenusTraites la part des contenus notionnels traités. Un cours n'est en retard que si enRetard vaut true. Ne parle jamais de « points de retard » ni d'écart en points : pour expliquer un retard, compare seulement la part des heures faites et la part des contenus traités. Pour dire s'il sera fini à temps, reprends la phrase "prediction" fournie.
5. La conversation précédente (historique : question, puis réponse, en alternance) sert à comprendre les questions de suite (« et en L2 ? », « pourquoi ? ») ; les chiffres viennent toujours des données actuelles. Ne répète pas ce que tu as déjà dit dans l'historique : apporte ce qui est nouveau. Si la même question revient, rappelle la réponse en une phrase, puis donne un détail que tu n'avais pas encore donné (contenus, fiches, prochaines séances, enseignant).
6. Termine, si c'est utile, par un point d'attention concret pour la division : séances sans fiche, fiches en attente ou contestées, cours qui ne sera pas fini à temps.
7. Écris en français simple, en phrases courtes, huit phrases au plus. Pas de titre, pas de liste, pas de tiret, pas de mise en forme.
8. Si la question ne porte pas sur l'avancement des cours, réponds que tu ne traites que ce sujet.
Réponds en JSON : {"paragraphes": ["...", "..."]}`;

/** Programme et fiches signées du cours visé : titres des contenus notionnels, dates et texte traité, jamais de nom. */
export type DetailModele = {
  contenus: { titre: string; statut: string; niveau?: number; sousContenuDe?: string | null }[];
  fiches: { date: string; contenu: string; contenus: string[] }[];
  /** Prochaines séances prévues du cours dans la classe (dates), pour la division. */
  prochainesSeances?: string[];
};

const LIBELLE_STATUT: Record<string, string> = { termine: "traité", non_commence: "pas encore traité" };

/** Données envoyées au modèle : la question, les chiffres déjà calculés et, si un cours est visé, son détail. */
export function donneesPourModele(
  texte: string,
  lignes: LigneAssistant[],
  cible: LigneAssistant | null,
  detail: DetailModele | null,
  division?: { historique: string[] },
): string {
  const cours = lignes.slice(0, 60).map((l) => ({
    cours: l.ue.nom,
    code: l.ue.code,
    classe: l.classe.nom,
    pourcentageDuVolumeHoraire: l.taux,
    pourcentageContenusTraites: l.tauxContenus,
    enRetard: retard(l) > 0,
    heuresSignees: l.heuresSignees,
    heuresFaites: l.heuresEffectuees,
    heuresPrevuesAuProgramme: l.ue.volumeHoraire,
    heuresDeSeancesEncorePrevues: l.heuresRestantesPrevues,
    contenusNotionnelsTotal: l.contenusTotal,
    contenusNotionnelsTraites: l.contenusTraites,
    contenusNotionnelsPasTraites: l.contenusNonTraites,
    fichesEnAttenteDeSignature: l.fichesEnAttente,
    prediction: prediction(l),
    ...(division ? { enseignant: l.enseignant, niveau: l.classe.niveau ?? null, seancesFaites: l.seancesEffectuees, seancesSansFiche: l.seancesNonDocumentees, fichesContestees: l.fichesContestees } : {}),
  }));
  const coursVise =
    cible && detail
      ? {
          cours: cible.ue.nom,
          classe: cible.classe.nom,
          contenusNotionnels: detail.contenus.map((c) => ({
            titre: c.titre,
            statut: LIBELLE_STATUT[c.statut] ?? c.statut,
            ...(division && c.sousContenuDe ? { sousContenuDe: c.sousContenuDe } : {}),
          })),
          fichesSignees: detail.fiches.slice(-20).map((f) => ({ date: f.date, contenu: f.contenu.slice(0, 400), contenusNotionnels: f.contenus })),
          ...(division && detail.prochainesSeances ? { prochainesSeances: detail.prochainesSeances } : {}),
        }
      : null;
  if (!division) return JSON.stringify({ question: texte.slice(0, 300), cours, coursVise });
  return JSON.stringify({
    question: texte.slice(0, 300),
    historique: division.historique.slice(-10).map((t) => t.slice(0, 600)),
    cours,
    ...syntheses(lignes.slice(0, 60)),
    coursVise,
  });
}

const nombre = (s: string) => Number(s.replace(",", "."));

/**
 * Garde-fou : la réponse doit avoir la forme demandée, et tout pourcentage ou nombre d'heures qu'elle
 * cite doit figurer dans les données envoyées. Sinon `null`, et l'application répond seule.
 */
export function validerReponseModele(brut: unknown, donnees: string): string[] | null {
  if (!brut || typeof brut !== "object") return null;
  const paragraphes = (brut as { paragraphes?: unknown }).paragraphes;
  if (!Array.isArray(paragraphes) || paragraphes.length === 0 || paragraphes.length > 8) return null;
  if (!paragraphes.every((p) => typeof p === "string" && p.trim().length > 0 && p.length <= 700)) return null;
  const propres = (paragraphes as string[]).map((p) => p.replace(/[*#`]/g, "").replace(/\s[—–]\s/g, ", ").trim());

  // Le retard ne s'exprime jamais en points : une réponse qui en parle est écartée.
  if (propres.some((p) => /\bpoints?\b/i.test(p))) return null;

  const connus = new Set((donnees.match(/\d+(?:[.,]\d+)?/g) ?? []).map(nombre));
  for (const p of propres) {
    for (const m of p.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:%|h\b|heures?\b)/g)) {
      if (!connus.has(nombre(m[1]))) return null;
    }
  }
  return propres;
}
