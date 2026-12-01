"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarClock, CalendarX2, MapPin, PenLine, Play, Users } from "lucide-react";
import { ActionBandeau, BandeauAccueil, PastilleBandeau } from "@/components/dashboard/BandeauAccueil";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeSeance, BadgeSignature, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { Select } from "@/components/ui/Select";
import { FiltresEnseignement } from "@/components/suivi/FiltresEnseignement";
import { NavigationSemaine } from "@/components/seances/GrilleEmploiDuTemps";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import { useFiltresEnseignement } from "@/lib/client/filtres-enseignement";
import { peutDemarrer } from "@/lib/client/seances";
import type { SeanceVue } from "@/lib/api-types";
import { LIBELLE_STATUT_SEANCE, type StatutSeance } from "@/lib/domain";
import { ajouterJours, dateISO, formatDateLongue, lundiDe } from "@/lib/dates";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";

export default function PageMesSeances() {
  const router = useRouter();
  const notifier = useToast();
  const [lundi, setLundi] = useState(() => lundiDe(dateISO()));
  const filtres = useFiltresEnseignement();
  const { ueId, classeId } = filtres;
  const [statut, setStatut] = useState("");
  const [demarrage, setDemarrage] = useState<string | null>(null);
  const query = new URLSearchParams({ du: lundi, au: ajouterJours(lundi, 6), ...(ueId && { ueId }), ...(classeId && { classeId }), ...(statut && { statut }) });
  const { donnees: seances, erreur, chargement } = useDonnees<SeanceVue[]>(`seances?${query}`, 30_000);
  const { donnees: profil } = useDonnees<{ profil: { id: string } }>("auth/moi");

  const parJour = useMemo(() => {
    const m = new Map<string, SeanceVue[]>();
    for (const s of [...(seances ?? [])].sort((a, b) => a.date.localeCompare(b.date) || a.heureDebut.localeCompare(b.heureDebut))) {
      m.set(s.date, [...(m.get(s.date) ?? []), s]);
    }
    return [...m.entries()];
  }, [seances]);
  const seancesPrevues = seances?.filter((s) => s.statut === "prevue").length ?? 0;
  const seancesEnCours = seances?.filter((s) => s.statut === "en_cours").length ?? 0;
  const seancesTerminees = seances?.filter((s) => s.statut === "effectuee").length ?? 0;

  const demarrer = async (seance: SeanceVue) => {
    setDemarrage(seance.id);
    try {
      await api(`seances/${seance.id}/demarrage`, { methode: "POST" });
      notifier("Séance démarrée : le QR de présence est actif.");
      router.push(`/enseignant/seances/${seance.id}`);
    } catch (e) {
      notifier(messageErreur(e), "danger");
      setDemarrage(null);
    }
  };

  const aujourdhui = dateISO();
  const duJour = (seances ?? []).filter((s) => s.date === aujourdhui && s.statut !== "annulee" && s.statut !== "reportee").length;

  return (
    <div>
      <BandeauAccueil
        indicateurs={seances && lundi === lundiDe(aujourdhui) ? <PastilleBandeau><CalendarClock size={15} /> {duJour === 0 ? "Aucune séance aujourd'hui" : `${duJour} séance${duJour > 1 ? "s" : ""} aujourd'hui`}</PastilleBandeau> : undefined}
        actions={<ActionBandeau href="/enseignant/fiches"><PenLine size={16} /> Fiches à signer</ActionBandeau>}
      />
      <PageHeader
        titre="Mes séances"
        cas="CU20 · CU23 · CU19"
        description="Vos séances comme titulaire ou remplaçant désigné. Démarrez une séance pour ouvrir le pointage par QR, puis clôturez-la."
        actions={<NavigationSemaine lundi={lundi} onChange={setLundi} />}
      />

      <Card className="mb-4 rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Affiner la semaine</p>
            <h2 className="mt-1 text-sm font-semibold text-ink">Filtres des séances</h2>
          </div>
          <div className="flex flex-1 flex-wrap items-end gap-3">
            <FiltresEnseignement filtres={filtres} />
            <div className="min-w-[180px]"><LibelleFiltre>Statut</LibelleFiltre><Select
              className="w-full"
              variant="filter"
              value={statut}
              onChange={setStatut}
              options={[{ value: "", label: "Tous les statuts" }, ...(Object.keys(LIBELLE_STATUT_SEANCE) as StatutSeance[]).map((s) => ({ value: s, label: LIBELLE_STATUT_SEANCE[s] }))]}
            /></div>
          </div>
        </div>
      </Card>

      {erreur && <Alerte>{erreur}</Alerte>}
      {chargement && !seances && <Chargement />}
      {seances && seances.length === 0 && <EtatVide icone={<CalendarX2 size={20} />} titre="Aucune séance sur cette période" texte="Changez de semaine ou retirez des filtres." />}

      {seances && seances.length > 0 && (
        <>
          <section aria-label="Résumé de la semaine" className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Séances au total", valeur: seances.length, ton: "text-ink" },
              { label: "À venir", valeur: seancesPrevues, ton: "text-accent" },
              { label: "En cours", valeur: seancesEnCours, ton: seancesEnCours ? "text-success" : "text-ink-muted" },
              { label: "Effectuées", valeur: seancesTerminees, ton: "text-ink-muted" },
            ].map((stat) => (
              <Card key={stat.label} className="rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
                <p className="text-xs text-ink-muted">{stat.label}</p>
                <p className={`tabular mt-1 font-display text-2xl font-medium ${stat.ton}`}>{stat.valeur}</p>
              </Card>
            ))}
          </section>
          <div className="mb-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Planning chronologique</p>
            <h2 className="mt-1 text-lg font-semibold text-ink">Séances par journée</h2>
          </div>
          <div className="flex flex-col gap-4">
            {parJour.map(([date, liste]) => (
              <section key={date}>
                <div className={`mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 ${date === dateISO() ? "text-accent" : "text-ink-muted"}`}>
                  <h3 className="text-sm font-semibold">
                    {formatDateLongue(date)}
                    {date === dateISO() && " — aujourd'hui"}
                  </h3>
                  <span className="rounded-sm border border-border bg-surface px-2 py-1 text-[10px] text-ink-muted">{liste.length} {liste.length === 1 ? "séance" : "séances"}</span>
                </div>
                <ul className="flex flex-col gap-2.5">
                  {liste.map((s) => {
                    const assureeParAutre = profil && s.enseignant.id !== profil.profil.id;
                    const traitStatut = s.statut === "en_cours" ? "border-l-accent" : s.statut === "effectuee" ? "border-l-success" : s.statut === "annulee" ? "border-l-danger" : "border-l-border";
                    return (
                      <li key={s.id} className={`rounded-lg border border-border border-l-4 ${traitStatut} bg-surface p-4`}>
                        <div className="grid gap-3 sm:grid-cols-[100px_minmax(0,1fr)_auto] sm:items-center">
                          <div className="rounded-md bg-paper/60 px-3 py-2 sm:bg-transparent sm:px-0 sm:py-0">
                            <p className="tabular text-lg font-semibold text-ink">{s.heureDebut}</p>
                            <p className="tabular text-xs text-ink-muted">jusqu’à {s.heureFin}</p>
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-semibold text-ink">{s.ue.nom}</h4>
                              <BadgeSeance statut={s.statut} />
                              {s.fiche && <BadgeSignature statut={s.fiche.statut} />}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                              <span className="inline-flex items-center gap-1"><Users size={13} /> {s.classe.nom}</span>
                              <span className="inline-flex items-center gap-1"><MapPin size={13} /> {s.salle.nom}{s.salle.exceptionnelle && " · exceptionnelle"}</span>
                              {s.statut === "effectuee" && <span className="tabular font-medium text-ink">{s.nbPresents}/{s.nbInscrits} présents</span>}
                            </div>
                            {s.remplacant && <p className="mt-1.5 text-xs font-medium text-warning">{assureeParAutre ? `Assurée par ${s.remplacant.nom} (remplacement)` : `Vous remplacez ${s.titulaire.nom}`}</p>}
                            {s.reporteeVers && <p className="mt-1 text-xs font-medium text-warning">Reportée au {s.reporteeVers.date} à {s.reporteeVers.heureDebut}</p>}
                            {s.clotureAutomatique && <p className="mt-1 text-xs font-medium text-danger">Clôturée automatiquement à l&apos;heure de fin</p>}
                          </div>
                          {!assureeParAutre && (
                            <div className="flex flex-wrap gap-1.5 sm:justify-end">
                              {s.statut === "prevue" && (
                                <Bouton
                                  className="rounded-md"
                                  icone={<Play size={15} />}
                                  disabled={!peutDemarrer(s)}
                                  chargement={demarrage === s.id}
                                  onClick={() => demarrer(s)}
                                  title={peutDemarrer(s) ? "Lancer l'appel" : "Disponible le jour même, 30 minutes avant le début"}
                                >
                                  Démarrer
                                </Bouton>
                              )}
                              {(s.statut === "en_cours" || s.statut === "effectuee") && (
                                <Link
                                  href={`/enseignant/seances/${s.id}`}
                                  className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
                                    s.statut === "en_cours" ? "bg-accent text-white hover:bg-accent/90" : "border border-border text-ink hover:bg-paper"
                                  }`}
                                >
                                  {s.statut === "en_cours" ? "QR et appel" : "Feuille d'appel"} <ArrowRight size={15} />
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
