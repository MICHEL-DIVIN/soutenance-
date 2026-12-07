import type { IoniconName } from "@/lib/icons";
import type { TintKey } from "@/theme/colors";

// Les UE réelles viennent de l'API : on ne peut pas leur choisir une icône à la main. L'icône se déduit donc du NOM
// de la matière, d'après un catalogue de mots-clés couvrant les filières du CIRAS (informatique, réseaux et
// télécoms, administration publique) et les matières transversales. Les règles sont lues dans l'ordre : les plus
// précises d'abord (« sécurité réseau » → bouclier avant « réseau » → réseau). Sans mot-clé reconnu, une icône
// générique stable est tirée du code de l'UE.

/** Mots-clés (sans accents, en minuscules, début de mot) → icône. */
const REGLES: [RegExp, IoniconName][] = [
  // Expressions qui contiennent un mot d'une autre famille (« programmation linéaire », « marchés publics »)
  [/\b(recherche operationnelle|optimisation|programmation lineaire)/, "options-outline"],
  [/\b(marches publics|passation|appel[s]? d'offres)/, "document-text-outline"],
  // Sécurité et cryptographie
  [/\b(crypto|chiffrement|pki|certificat)/, "key-outline"],
  [/\b(cyber|securite|pentest|intrusion|malware|forensi|audit de securite)/, "shield-checkmark-outline"],
  [/\b(pare-feu|firewall)/, "flame-outline"],
  // Données et intelligence artificielle
  [/\b(intelligence artificielle|\bia\b|machine learning|apprentissage automatique|deep learning|reseaux de neurones)/, "sparkles-outline"],
  [/\b(big data|data mining|fouille de donnees|science des donnees|data science)/, "analytics-outline"],
  [/\b(base[s]? de donnees|sgbd|sql|nosql|mongodb|oracle|entrepot de donnees|data warehouse)/, "server-outline"],
  [/\b(systeme[s]? d'information|merise|urbanisation)/, "git-network-outline"],
  // Génie logiciel et programmation
  [/\b(uml|modelisation|conception orientee|design pattern|patron[s]? de conception)/, "git-branch-outline"],
  [/\b(genie logiciel|gestion de projet informatique|methodes agiles|agile|scrum|devops|integration continue)/, "construct-outline"],
  [/\b(test[s]? logiciel|qualite logicielle|recette)/, "bug-outline"],
  [/\b(algorithm|structure[s]? de donnees|complexite)/, "code-slash-outline"],
  [/\b(compilation|compilateur|langage[s]? formel|automate[s]?|theorie des langages)/, "code-working-outline"],
  [/\b(programmation web|developpement web|html|css|javascript|php|front-end|back-end|web)/, "browsers-outline"],
  [/\b(mobile|android|ios|flutter|react native)/, "phone-portrait-outline"],
  [/\b(programmation|python|java\b|c\+\+|langage c|\bc#|poo|oriente objet|developpement)/, "terminal-outline"],
  [/\b(infographie|multimedia|image[s]? numerique|traitement d'image|vision)/, "image-outline"],
  [/\b(jeu[x]? video|game)/, "game-controller-outline"],
  // Systèmes, architecture, cloud
  [/\b(cloud|virtualisation|conteneur|docker|kubernetes)/, "cloud-outline"],
  [/\b(systeme[s]? d'exploitation|linux|unix|windows server|administration systeme|shell)/, "desktop-outline"],
  [/\b(architecture des ordinateurs|electronique|microprocesseur|circuit|logique combinatoire|systemes embarques|embarque|iot|objets connectes)/, "hardware-chip-outline"],
  [/\b(maintenance|depannage|materiel informatique)/, "build-outline"],
  // Réseaux et télécoms
  [/\b(telecom|transmission|signal|modulation|antenne|hyperfrequence|faisceau)/, "radio-outline"],
  [/\b(wifi|sans fil|wireless|wimax)/, "wifi-outline"],
  [/\b(fibre|optique)/, "flash-outline"],
  [/\b(telephonie|voip|gsm|4g|5g|reseau[x]? mobile[s]?)/, "call-outline"],
  [/\b(satellite|spatial)/, "planet-outline"],
  [/\b(routage|commutation|cisco|ccna|tcp|protocole|reseau|internet|lan|wan)/, "git-network-outline"],
  // Mathématiques et sciences
  [/\b(statistique|probabilite|econometrie|analyse de donnees)/, "stats-chart-outline"],
  [/\b(analyse numerique|calcul scientifique|methodes numeriques)/, "pulse-outline"],
  [/\b(algebre|analyse|mathemat|geometrie|calcul|graphe[s]?|logique|arithmetique|matrice)/, "calculator-outline"],
  [/\b(physique|mecanique|thermodynamique|electricite|electromagnet)/, "magnet-outline"],
  [/\b(chimie|biologie|laboratoire)/, "flask-outline"],
  // Administration publique, droit, économie, gestion
  [/\b(finances publiques|budget|fiscalite|impot|tresor|comptabilite publique)/, "cash-outline"],
  [/\b(comptabilite|audit|controle de gestion|finance)/, "wallet-outline"],
  [/\b(economie|macroeconomie|microeconomie|marche[s]?)/, "trending-up-outline"],
  [/\b(marketing|commerce|vente)/, "megaphone-outline"],
  [/\b(ressources humaines|grh|management|leadership)/, "people-outline"],
  [/\b(entrepreneuriat|creation d'entreprise|gestion|organisation des entreprises)/, "briefcase-outline"],
  [/\b(droit|juridique|legislation|contentieux|contrat[s]?|constitutionnel)/, "hammer-outline"],
  [/\b(administration|fonction publique|collectivite[s]?|service[s]? public[s]?|etat|institution[s]?|politique[s]? publique[s]?|decentralisation|gouvernance)/, "business-outline"],
  [/\b(relations internationales|diplomatie|geopolitique|integration regionale)/, "earth-outline"],
  [/\b(archivistique|archive[s]?|documentation|bibliotheque)/, "archive-outline"],
  [/\b(sociologie|demographie|science[s]? sociale[s]?|psychologie)/, "people-circle-outline"],
  [/\b(histoire|civilisation|patrimoine)/, "hourglass-outline"],
  [/\b(geographie|amenagement du territoire|urbanisme|cartographie|sig\b)/, "map-outline"],
  [/\b(ethique|deontologie|citoyennete|education civique)/, "ribbon-outline"],
  // Langues, communication, méthodologie
  [/\b(anglais|english|francais|langue[s]?|espagnol|allemand|portugais|chinois|toefl)/, "language-outline"],
  [/\b(communication|expression|redaction|technique[s]? d'expression|prise de parole)/, "chatbubbles-outline"],
  [/\b(methodologie|memoire|recherche documentaire|projet tutore|initiation a la recherche)/, "school-outline"],
  [/\b(stage|insertion professionnelle|projet professionnel)/, "id-card-outline"],
  [/\b(soutenance|seminaire|conference)/, "mic-outline"],
  [/\b(bureautique|word|excel|tableur|traitement de texte)/, "document-outline"],
  [/\b(informatique|numerique|tic\b|digital)/, "laptop-outline"],
  [/\b(sport|eps|education physique)/, "football-outline"],
  [/\b(militaire|defense|armee|strategie)/, "flag-outline"],
];

/** Icônes génériques quand aucun mot-clé ne parle : stables par code d'UE. */
const ICONES: IoniconName[] = [
  "book-outline",
  "library-outline",
  "bookmark-outline",
  "reader-outline",
  "school-outline",
  "bulb-outline",
  "compass-outline",
  "layers-outline",
  "cube-outline",
  "extension-puzzle-outline",
];
const TEINTES: TintKey[] = ["blue", "purple", "green", "pink", "orange", "teal", "indigo"];

function hash(texte: string) {
  let h = 0;
  for (let i = 0; i < texte.length; i++) h = (h * 31 + texte.charCodeAt(i)) >>> 0;
  return h;
}

const sansAccents = (texte: string) => texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2019\u02bc]/g, "'").toLowerCase();

/** Icône d'une matière : d'après son nom (catalogue de mots-clés), sinon une icône générique stable tirée du code. */
export function iconeUE(code: string, nom?: string): IoniconName {
  if (nom) {
    const n = sansAccents(nom);
    const regle = REGLES.find(([motif]) => motif.test(n));
    if (regle) return regle[1];
  }
  return ICONES[hash(code) % ICONES.length];
}

export function teinteUE(code: string): TintKey {
  return TEINTES[hash(code) % TEINTES.length];
}

/**
 * Teintes de plusieurs UE affichées ensemble, sans collision tant qu'il y a au plus 7 UE : attribuées par rang sur
 * les codes triés (un simple hash donnait souvent la même couleur à GL-301 et GL-310 côte à côte).
 */
export function teintesUE(codes: readonly string[]): Map<string, TintKey> {
  const distincts = [...new Set(codes)].sort();
  return new Map(distincts.map((code, i) => [code, TEINTES[i % TEINTES.length]]));
}
