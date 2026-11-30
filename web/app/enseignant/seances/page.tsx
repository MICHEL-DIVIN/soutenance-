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
import { BarreFiltres, LibelleFiltre } from "@/components/ui/BarreFiltres";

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
    for (const s of seances ?? []) m.set(s.date, [...(m.get(s.date) ?? []), s]);
    return [...m.entries()];
  }, [seances]);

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

      <BarreFiltres>
        <FiltresEnseignement filtres={filtres} />
        <div className="min-w-[180px]"><LibelleFiltre>Statut</LibelleFiltre><Select
          variant="pill"
          value={statut}
          onChange={setStatut}
          options={[{ value: "", label: "Tous les statuts" }, ...(Object.keys(LIBELLE_STATUT_SEANCE) as StatutSeance[]).map((s) => ({ value: s, label: LIBELLE_STATUT_SEANCE[s] }))]}
        /></div>
      </BarreFiltres>

      {erreur && <Alerte>{erreur}</Alerte>}
      {chargement && !seances && <Chargement />}
      {seances && seances.length === 0 && <EtatVide icone={<CalendarX2 size={20} />} titre="Aucune séance sur cette période" texte="Changez de semaine ou retirez des filtres." />}

      <div className="flex flex-col gap-6">
        {parJour.map(([date, liste]) => (
          <section key={date}>
            <h2 className={`mb-2 text-sm font-semibold ${date === dateISO() ? "text-accent" : "text-ink-muted"}`}>
              {formatDateLongue(date)}
              {date === dateISO() && " — aujourd'hui"}
            </h2>
            <div className="flex flex-col gap-3">
              {liste.map((s) => {
                const assureeParAutre = profil && s.enseignant.id !== profil.profil.id;
                return (
                  <Card key={s.id} className={`flex flex-wrap items-center gap-4 ${s.statut === "en_cours" ? "ring-2 ring-accent/50" : ""}`}>
                    <div className="tabular w-24 shrink-0">
                      <p className="text-lg font-semibold text-ink">{s.heureDebut}</p>
                      <p className="text-xs text-ink-muted">→ {s.heureFin}</p>
                    </div>
                    <div className="min-w-[200px] flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-ink">
                          {s.ue.nom}
                        </p>
                        <BadgeSeance statut={s.statut} />
                        {s.fiche && <BadgeSignature statut={s.fiche.statut} />}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <Users size={13} /> {s.classe.nom}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={13} /> {s.salle.nom}
                          {s.salle.exceptionnelle && " (exceptionnelle)"}
                        </span>
                        {s.statut === "effectuee" && (
                          <span className="tabular">
                            {s.nbPresents}/{s.nbInscrits} présents
                          </span>
                        )}
                      </p>
                      {s.remplacant && (
                        <p className="mt-1 text-xs font-medium text-warning">
                          {assureeParAutre ? `Assurée par ${s.remplacant.nom} (remplacement)` : `Vous remplacez ${s.titulaire.nom}`}
                        </p>
                      )}
                      {s.reporteeVers && <p className="mt-1 text-xs font-medium text-warning">Reportée au {s.reporteeVers.date} à {s.reporteeVers.heureDebut}</p>}
                      {s.clotureAutomatique && <p className="mt-1 text-xs font-medium text-danger">Clôturée automatiquement à l&apos;heure de fin</p>}
                    </div>
                    {!assureeParAutre && (
                      <div className="flex shrink-0 items-center gap-2">
                        {s.statut === "prevue" && (
                          <Bouton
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
                            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium ${
                              s.statut === "en_cours" ? "bg-accent text-white hover:bg-accent/90" : "border border-border text-ink hover:bg-ink/[0.03]"
                            }`}
                          >
                            {s.statut === "en_cours" ? "QR et appel" : "Feuille d'appel"} <ArrowRight size={15} />
                          </Link>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
