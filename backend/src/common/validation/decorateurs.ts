import { Transform } from "class-transformer";
import { ValidateBy, type ValidationOptions } from "class-validator";
import { estDateCalendrier } from "../util/dates.js";
import { nettoyerTexte } from "../util/texte.js";
import { InvalideException } from "../exceptions/domain-exception.js";

/** Retire les espaces superflus avant validation : « ␣␣Informatique␣␣ » est stocké « Informatique », et un
 * libellé fait seulement d'espaces devient vide, donc refusé par `@IsNotEmpty()`. */
export function TexteNettoye(): PropertyDecorator {
  return Transform(({ value }) => (typeof value === "string" ? nettoyerTexte(value) : value));
}

/** Date de calendrier réelle au format strict `YYYY-MM-DD` - refuse « abc », « 2026-02-30 », « 2026-1-5 ». */
export function EstDate(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: "estDate",
      validator: {
        validate: (valeur) => estDateCalendrier(valeur),
        defaultMessage: (args) => `${args?.property ?? "La date"} doit être une date valide au format AAAA-MM-JJ.`,
      },
    },
    options,
  );
}

/** Filtre de période passé en paramètre d'URL (`du`, `au`) : absent, ou date valide - jamais transmis tel quel
 * à la base, où une valeur mal formée provoquerait une erreur SQL au lieu d'un refus explicite. */
export function dateFiltre(valeur: string | undefined, nom: string): string | undefined {
  if (valeur === undefined || valeur === "") return undefined;
  if (!estDateCalendrier(valeur)) throw new InvalideException(`Le paramètre « ${nom} » doit être une date valide au format AAAA-MM-JJ.`);
  return valeur;
}

/** Contrôle une période `du`/`au` : dates valides, et `du` pas après `au`. */
export function periodeFiltre(du: string | undefined, au: string | undefined): { du?: string; au?: string } {
  const d = dateFiltre(du, "du");
  const a = dateFiltre(au, "au");
  if (d && a && d > a) throw new InvalideException("La date de début de la période (« du ») est postérieure à sa date de fin (« au »).");
  return { du: d, au: a };
}

/** Objet JSON libre (par exemple les ajustements d'une UE de l'année) : au plus `max` caractères une fois écrit, pour
 * qu'un client ne puisse pas stocker un document arbitrairement gros. */
export function JsonBorne(max: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: "jsonBorne",
      validator: {
        validate: (valeur) => valeur === null || valeur === undefined || JSON.stringify(valeur).length <= max,
        defaultMessage: (args) => `${args?.property ?? "Le champ"} est trop volumineux (${max} caractères au plus).`,
      },
    },
    options,
  );
}
