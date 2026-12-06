import { describe, expect, it, vi } from "vitest";
import { BadRequestException, PayloadTooLargeException, type ArgumentsHost } from "@nestjs/common";
import { HttpExceptionFilter } from "./http-exception.filter.js";

/** Exécute le filtre sur une exception et renvoie ce que le client reçoit. */
function reponseA(exception: unknown): { status: number; corps: unknown } {
  const resultat = { status: 0, corps: undefined as unknown };
  const reponse = {
    status: vi.fn((s: number) => {
      resultat.status = s;
      return reponse;
    }),
    json: vi.fn((c: unknown) => {
      resultat.corps = c;
      return reponse;
    }),
  };
  const host = { switchToHttp: () => ({ getResponse: () => reponse }) } as unknown as ArgumentsHost;
  new HttpExceptionFilter().catch(exception, host);
  return resultat;
}

describe("HttpExceptionFilter - refus d'envoi de fichiers", () => {
  it("traduit « File too large » (fichier au-delà de 5 Mo) en un message français, code FICHIER_TROP_LOURD", () => {
    expect(reponseA(new PayloadTooLargeException("File too large"))).toEqual({
      status: 413,
      corps: { erreur: "Fichier trop lourd : 5 Mo maximum par pièce.", code: "FICHIER_TROP_LOURD" },
    });
  });

  it("traduit « Too many files » et laisse intacts les autres messages", () => {
    expect(reponseA(new BadRequestException("Too many files")).corps).toEqual({ erreur: "Trop de fichiers : un justificatif accepte au plus 5 pièces.", code: "INVALIDE" });
    expect(reponseA(new BadRequestException("Motif trop long.")).corps).toEqual({ erreur: "Motif trop long.", code: "INVALIDE" });
  });
});
