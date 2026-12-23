import type { ValueTransformer } from "typeorm";

/** `numeric` revient de PostgreSQL en texte (« 6.00 ») : on le rend en nombre. */
export const transformerDecimal: ValueTransformer = {
  to: (v: number | null | undefined) => v,
  from: (v: string | null) => (v === null || v === undefined ? v : Number(v)),
};
