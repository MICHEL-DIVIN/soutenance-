// Miroir fidèle de enrollmentList (d:/archive/edutrack/lib/mock-data.ts) —
// mêmes étudiants, mêmes matricules, mêmes classes. Le seul champ ajouté est
// `pin`, qui n'existe pas côté web : il n'y a aucun mécanisme de connexion
// dans eduKa aujourd'hui, ce PIN mock à 4 chiffres est ce qui permet un vrai
// flux "se connecter" ici, sans prétendre à une vraie sécurité.
export type Student = {
  matricule: string;
  name: string;
  className: string;
  tutorName: string;
  tutorPhone: string;
  pin: string;
};

export const students: Student[] = [
  {
    matricule: "L3-2023-045",
    name: "Thomas Leroy",
    className: "L3 GL (A)",
    tutorName: "Bernard Leroy",
    tutorPhone: "+242 06 111 22 33",
    pin: "1045",
  },
  {
    matricule: "L3-2023-089",
    name: "Sarah Martin",
    className: "L3 GL (A)",
    tutorName: "Bernard Leroy",
    tutorPhone: "+242 06 111 22 33",
    pin: "1089",
  },
  {
    matricule: "L3-2023-112",
    name: "Jean Dupont",
    className: "L3 GL (B)",
    tutorName: "Christine Dupont",
    tutorPhone: "+242 06 222 33 44",
    pin: "1112",
  },
  {
    matricule: "L3-2023-118",
    name: "Fatou Ndiaye",
    className: "L3 GL (B)",
    tutorName: "Moussa Ndiaye",
    tutorPhone: "+242 06 333 44 55",
    pin: "1118",
  },
  {
    matricule: "M1-2023-058",
    name: "Grâce Mbemba",
    className: "M1 GL",
    tutorName: "Alphonse Mbemba",
    tutorPhone: "+242 06 666 77 88",
    pin: "2058",
  },
  {
    matricule: "M1-2023-067",
    name: "David Okemba",
    className: "M1 GL",
    tutorName: "Pauline Okemba",
    tutorPhone: "+242 06 777 88 99",
    pin: "2067",
  },
  {
    matricule: "M1-2023-021",
    name: "Aïcha Koné",
    className: "M1 RT",
    tutorName: "Salimata Koné",
    tutorPhone: "+242 06 444 55 66",
    pin: "2021",
  },
  {
    matricule: "M1-2023-034",
    name: "Ibrahim Ba",
    className: "M1 RT",
    tutorName: "Moussa Ba",
    tutorPhone: "+242 06 555 66 77",
    pin: "2034",
  },
];

/** Retire le suffixe de section ("(A)", "(B)"...) d'un nom de classe précis,
 * même logique que classBase() côté web — une séance d'emploi du temps
 * porte le niveau global ("L3 GL"), pas la section précise. */
export function classBase(className: string): string {
  return className.replace(/\s*\([^)]*\)\s*$/, "").trim();
}
