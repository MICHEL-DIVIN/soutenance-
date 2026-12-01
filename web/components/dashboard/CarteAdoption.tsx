"use client";

import { Smartphone } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BarreProgression, Chargement } from "@/components/ui/Kit";
import { useDonnees } from "@/lib/client/api";
import type { AdoptionClasse } from "@/lib/api-types";

const pourcent = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);
const LIBELLES_COLONNES = ["Comptes activés", "Téléphones liés", "Notifications"];
const ton = (p: number): "danger" | "warning" | "accent" => (p < 50 ? "danger" : p < 80 ? "warning" : "accent");

/**
 * Adoption de l'application (Scolarité) : par classe, la part des étudiants inscrits qui ont activé leur compte,
 * lié leur téléphone (premier scan) et reçoivent les notifications. Sert à repérer, pendant la mise en service,
 * les classes à accompagner. Aucune donnée nominative.
 */
export function CarteAdoption() {
  const { donnees: classes, erreur } = useDonnees<AdoptionClasse[]>("comptes-etudiants/adoption");
  const total = (classes ?? []).reduce((t, c) => ({ inscrits: t.inscrits + c.inscrits, actives: t.actives + c.actives }), { inscrits: 0, actives: 0 });
  const global = pourcent(total.actives, total.inscrits);

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>Adoption de l&apos;application</h2>
          <p className="mt-1 text-xs text-ink-muted">Année en cours : comptes activés, téléphones liés au premier scan, notifications reçues.</p>
        </div>
        {classes && classes.length > 0 && (
          <div className="flex items-center gap-3 rounded-2xl bg-accent-soft px-4 py-2">
            <Smartphone size={18} className="text-accent" />
            <p className="leading-tight">
              <span className="tabular font-display text-2xl font-bold text-ink">{global} %</span>
              <span className="block text-[11px] text-ink-muted">
                {total.actives} comptes activés sur {total.inscrits}
              </span>
            </p>
          </div>
        )}
      </div>
      {erreur && <p className="text-sm text-danger">{erreur}</p>}
      {!classes && !erreur && <Chargement />}
      {classes && classes.length === 0 && <p className="text-sm text-ink-muted">Aucune inscription pour l&apos;année en cours.</p>}
      {classes && classes.length > 0 && (
        <div className="overflow-x-auto scrollbar-fine">
          <table className="data-table table-cartes w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="py-2 pr-4 font-semibold">Classe</th>
                <th className="py-2 pr-4 font-semibold">Comptes activés</th>
                <th className="py-2 pr-4 font-semibold">Téléphones liés</th>
                <th className="py-2 font-semibold">Notifications</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((c, i) => {
                const colonnes = [c.actives, c.telephones, c.notifications];
                return (
                  <tr key={c.classeId} className="border-b border-line last:border-0">
                    <td className="py-3 pr-4 font-medium text-ink">
                      {c.classe}
                      <span className="block text-xs font-normal text-ink-muted">{c.inscrits} inscrits</span>
                    </td>
                    {colonnes.map((n, j) => {
                      const p = pourcent(n, c.inscrits);
                      return (
                        <td key={j} data-label={LIBELLES_COLONNES[j]} className={`cellule-bloc py-3 ${j < 2 ? "pr-4" : ""}`}>
                          <div className="mb-1 flex justify-between text-xs">
                            <span className="tabular font-semibold text-ink">{p} %</span>
                            <span className="tabular text-ink-muted">
                              {n}/{c.inscrits}
                            </span>
                          </div>
                          <BarreProgression valeur={p} ton={ton(p)} delai={200 + i * 80 + j * 40} />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
