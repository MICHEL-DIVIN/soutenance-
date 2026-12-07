"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, BookOpen, CalendarCheck, CalendarClock, CheckCircle2, ChevronRight, ListChecks, MapPin, Play, QrCode, Users } from "lucide-react";
import { ActionBandeau, BandeauAccueil, PastilleBandeau } from "@/components/dashboard/BandeauAccueil";
import { Card } from "@/components/ui/Card";
import { BadgeSeance, BadgeSignature, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { StatCard } from "@/components/ui/StatCard";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import { periodeParDefaut } from "@/lib/client/periodes";
import type { MesUE } from "@/lib/client/filtres-enseignement";
import { peutDemarrer } from "@/lib/client/seances";
import type { AssiduiteCours, ProgressionUE, SeanceVue } from "@/lib/api-types";
import { ajouterJours, dateISO, formatDateLongue } from "@/lib/dates";
import { ErreurChargement } from "@/components/ui/EcranErreur";

/** Jours regardés pour annoncer la prochaine séance de chaque classe. */
const HORIZON_JOURS = 14;

type Classe = { id: string; nom: string; ues: { id: string; code: string; nom: string }[] };

/** Démarre une séance puis ouvre sa page (QR et appel). Partagé par les deux niveaux de la page. */
function useDemarrage() {
  const router = useRouter();
  const notifier = useToast();
  const [enCours, setEnCours] = useState<string | null>(null);
  const demarrer = async (seance: SeanceVue) => {
    setEnCours(seance.id);
    try {
      await api(`seances/${seance.id}/demarrage`, { methode: "POST" });
      notifier("Séance démarrée : le QR de présence est actif.");
      router.push(`/enseignant/seances/${seance.id}`);
    } catch (e) {
      notifier(messageErreur(e), "danger");
      setEnCours(null);
    }
  };
  return { demarrer, enCours };
}

/** Moment lisible d'une séance : « Aujourd'hui, 08:00-10:00 », « Mercredi 9 décembre, 10:15-12:15 ». */
function quand(s: SeanceVue): string {
  const jour = s.date === dateISO() ? "Aujourd'hui" : s.date === ajouterJours(dateISO(), 1) ? "Demain" : formatDateLongue(s.date);
  return `${jour}, ${s.heureDebut}-${s.heureFin}`;
}

/** Bouton d'appel d'une séance selon son état : reprendre (en cours), lancer (prévue), sinon rien. */
function ActionAppel({ seance, demarrage, onDemarrer }: { seance: SeanceVue; demarrage: string | null; onDemarrer: (s: SeanceVue) => void }) {
  if (seance.statut === "en_cours") {
    return (
      <Link href={`/enseignant/seances/${seance.id}`} className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent/90">
        <QrCode size={15} /> Reprendre l&apos;appel
      </Link>
    );
  }
  if (seance.statut === "prevue" && !seance.nonAssuree) {
    const possible = peutDemarrer(seance);
    return (
      <Bouton icone={<Play size={15} />} disabled={!possible} chargement={demarrage === seance.id} onClick={() => onDemarrer(seance)} title={possible ? "Lancer l'appel" : "Disponible le jour même, 30 minutes avant le début"}>
        Lancer l&apos;appel
      </Bouton>
    );
  }
  return null;
}

/**
 * CU20/CU23 - L'enseignant voit d'abord ses classes ; une classe ouvre l'appel de la séance du jour et le suivi de
 * la classe (assiduité, progression, dernières séances). `?classeId=` dans l'adresse ouvre directement une classe (recherche de la barre du haut).
 */
export default function PageMesSeances() {
  const searchParams = useSearchParams();
  const classeId = searchParams.get("classeId");
  const { donnees: ues, erreur, nature, recharger } = useDonnees<MesUE>("enseignant/ues");
  const { donnees: profil } = useDonnees<{ profil: { id: string } }>("auth/moi");

  // Une carte par classe, avec les UE que l'enseignant y assure.
  const classes = useMemo<Classe[]>(() => {
    const parId = new Map<string, Classe>();
    for (const m of ues ?? []) {
      for (const c of m.classes) {
        const classe = parId.get(c.id) ?? { id: c.id, nom: c.nom, ues: [] };
        classe.ues.push(m.ue);
        parId.set(c.id, classe);
      }
    }
    return [...parId.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }, [ues]);

  if (erreur && !ues) return <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={false} onReessayer={recharger} accueil="/enseignant" />;
  if (!ues) return <Chargement />;

  const classe = classeId ? classes.find((c) => c.id === classeId) : undefined;
  return classe ? (
    <TableauClasse key={classe.id} classe={classe} moi={profil?.profil.id} ueInitiale={searchParams.get("ueId") ?? ""} />
  ) : (
    <MesClasses classes={classes} moi={profil?.profil.id} />
  );
}

/** Niveau 1 : les classes de l'enseignant, avec la séance à lancer maintenant mise en avant. */
function MesClasses({ classes, moi }: { classes: Classe[]; moi?: string }) {
  const router = useRouter();
  const aujourdhui = dateISO();
  const { donnees: seances, erreur, nature, recharger } = useDonnees<SeanceVue[]>(`seances?du=${aujourdhui}&au=${ajouterJours(aujourdhui, HORIZON_JOURS)}`, 30_000);
  const { demarrer, enCours } = useDemarrage();

  // Séances que l'enseignant assure lui-même (pas celles confiées à un remplaçant), encore à faire.
  const aFaire = (seances ?? []).filter((s) => (!moi || s.enseignant.id === moi) && (s.statut === "en_cours" || (s.statut === "prevue" && !s.nonAssuree)));
  const maintenant = aFaire.find((s) => s.statut === "en_cours") ?? aFaire.find((s) => peutDemarrer(s));
  const duJour = (seances ?? []).filter((s) => s.date === aujourdhui && s.statut !== "annulee" && s.statut !== "reportee").length;

  return (
    <div>
      <BandeauAccueil
        indicateurs={seances ? <PastilleBandeau>{duJour === 0 ? "Aucune séance aujourd'hui" : `${duJour} séance${duJour > 1 ? "s" : ""} aujourd'hui`}</PastilleBandeau> : undefined}
        actions={<ActionBandeau href="/enseignant/fiches">Fiches à signer</ActionBandeau>}
      />
      <PageHeader titre="Mes classes" cas="CU20 · CU23 · CU19" description="Choisissez une classe pour lancer l'appel de la séance du jour et suivre son assiduité et sa progression." />

      {maintenant && (
        <Card className="mb-6 flex flex-wrap items-center gap-4 border-accent/30 bg-accent/5 ring-2 ring-accent/30">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent text-white" aria-hidden>
            <QrCode size={20} />
          </span>
          <div className="min-w-[200px] flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">{maintenant.statut === "en_cours" ? "Appel en cours" : "À lancer maintenant"}</p>
            <p className="font-semibold text-ink">
              {maintenant.ue.nom} · {maintenant.classe.nom}
            </p>
            <p className="text-sm text-ink-muted">
              {quand(maintenant)} · {maintenant.salle.nom}
            </p>
          </div>
          <ActionAppel seance={maintenant} demarrage={enCours} onDemarrer={demarrer} />
        </Card>
      )}

      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={seances !== null} onReessayer={recharger} accueil="/enseignant" />
      {classes.length === 0 ? (
        <EtatVide icone={<Users size={20} />} titre="Aucune classe pour l'instant" texte="Vos classes apparaissent ici dès qu'un créneau publié vous est affecté." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((c) => {
            const siennes = aFaire.filter((s) => s.classe.id === c.id);
            const enCoursIci = siennes.find((s) => s.statut === "en_cours");
            const prochaine = enCoursIci ?? siennes[0];
            const aujourdhuiIci = siennes.filter((s) => s.date === aujourdhui).length;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => router.push(`/enseignant/seances?classeId=${encodeURIComponent(c.id)}`)}
                  className={`group flex h-full w-full flex-col gap-4 rounded-3xl border bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
                    enCoursIci ? "border-accent/50 ring-2 ring-accent/30" : "border-border"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent" aria-hidden>
                      <Users size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold text-ink">{c.nom}</p>
                      <p className="text-xs text-ink-muted">
                        {c.ues.length} UE · {aujourdhuiIci === 0 ? "pas de cours aujourd'hui" : `${aujourdhuiIci} séance${aujourdhuiIci > 1 ? "s" : ""} aujourd'hui`}
                      </p>
                    </div>
                    <ChevronRight size={18} className="mt-1 shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {c.ues.map((ue) => (
                      <span key={ue.id} className="inline-flex items-center gap-1 rounded-full bg-paper px-2.5 py-1 text-xs text-ink-muted">
                        <BookOpen size={11} aria-hidden /> {ue.nom}
                      </span>
                    ))}
                  </div>
                  <div className="mt-auto rounded-2xl bg-paper px-3 py-2.5 text-sm">
                    {prochaine ? (
                      <>
                        <p className={`text-xs font-semibold ${enCoursIci ? "text-accent" : "text-ink-muted"}`}>{enCoursIci ? "Appel en cours" : "Prochaine séance"}</p>
                        <p className="font-medium text-ink">{quand(prochaine)}</p>
                        <p className="inline-flex items-center gap-1 text-xs text-ink-muted">
                          <MapPin size={11} aria-hidden /> {prochaine.salle.nom} · {prochaine.ue.nom}
                        </p>
                      </>
                    ) : (
                      <p className="text-ink-muted">{seances ? `Aucune séance prévue dans les ${HORIZON_JOURS} prochains jours.` : "Chargement des séances…"}</p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Niveau 2 : tableau de bord d'une classe - l'appel du jour, puis l'assiduité, les étudiants à suivre, la progression du
 * programme et les dernières séances. L'emploi du temps reste sur sa propre page (menu « Emploi du temps »). */
function TableauClasse({ classe, moi, ueInitiale }: { classe: Classe; moi?: string; ueInitiale: string }) {
  const { referentiel } = useReferentiel();
  const [ueId, setUeId] = useState(() => (classe.ues.some((u) => u.id === ueInitiale) ? ueInitiale : ""));
  const aujourdhui = dateISO();
  const critere = `classeId=${encodeURIComponent(classe.id)}${ueId ? `&ueId=${encodeURIComponent(ueId)}` : ""}`;
  const { donnees: aVenir } = useDonnees<SeanceVue[]>(`seances?du=${aujourdhui}&au=${ajouterJours(aujourdhui, HORIZON_JOURS)}&${critere}`, 30_000);
  // Assiduité depuis le début du semestre en cours : seules les séances que l'enseignant a assurées.
  const debut = referentiel ? periodeParDefaut(referentiel).du : ajouterJours(aujourdhui, -120);
  const { donnees: assiduite, erreur, nature, recharger } = useDonnees<AssiduiteCours>(referentiel ? `assiduite-cours?du=${debut}&au=${aujourdhui}&${critere}` : null);
  const { demarrer, enCours } = useDemarrage();

  const valides = (aVenir ?? []).filter((s) => s.statut !== "annulee" && s.statut !== "reportee");
  const duJour = valides.filter((s) => s.date === aujourdhui);
  const prochaine = valides.find((s) => s.date > aujourdhui && s.statut === "prevue");
  const uesAffichees = ueId ? classe.ues.filter((u) => u.id === ueId) : classe.ues;

  // Chiffres de la classe : moyenne des taux individuels, absences non justifiées comptées cellule par cellule.
  const etudiants = assiduite?.etudiants ?? [];
  const tauxMoyen = etudiants.length ? Math.round(etudiants.reduce((t, e) => t + e.taux, 0) / etudiants.length) : null;
  const absencesNonJustifiees = (e: AssiduiteCours["etudiants"][number]) => Object.values(e.cellules).filter((c) => c?.statut === "absent").length;
  const aSuivre = [...etudiants].filter((e) => e.taux < SEUIL_ASSIDUITE).sort((a, b) => a.taux - b.taux);
  const dernieres = [...(assiduite?.seances ?? [])].sort((a, b) => (b.date + b.heureDebut).localeCompare(a.date + a.heureDebut)).slice(0, 5);

  return (
    <div>
      <Link href="/enseignant/seances" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-accent">
        <ArrowLeft size={15} aria-hidden /> Mes classes
      </Link>
      <PageHeader titre={classe.nom} cas="CU20 · CU23 · CU27" description="L'appel du jour et le suivi de vos cours avec cette classe." />

      {classe.ues.length > 1 && (
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filtrer par unité d'enseignement">
          {[{ id: "", nom: "Toutes les UE" }, ...classe.ues].map((ue) => (
            <button
              key={ue.id || "toutes"}
              type="button"
              aria-pressed={ueId === ue.id}
              onClick={() => setUeId(ue.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${ueId === ue.id ? "bg-accent text-white" : "border border-border bg-white text-ink hover:border-accent/40"}`}
            >
              {ue.nom}
            </button>
          ))}
        </div>
      )}

      <section aria-labelledby="titre-appel" className="mb-6">
        <h2 id="titre-appel" className="mb-2 text-sm font-semibold text-ink-muted">
          Aujourd&apos;hui · appel
        </h2>
        {!aVenir ? (
          <Chargement />
        ) : duJour.length === 0 ? (
          <Card className="flex flex-wrap items-center gap-3 text-sm text-ink-muted">
            <CalendarClock size={18} aria-hidden />
            <span className="flex-1">Pas de séance avec cette classe aujourd&apos;hui.</span>
            {prochaine && (
              <span className="text-ink">
                Prochaine : <strong>{quand(prochaine)}</strong> · {prochaine.salle.nom}
              </span>
            )}
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {duJour.map((s) => {
              const assureeParAutre = moi !== undefined && s.enseignant.id !== moi;
              return (
                <Card key={s.id} className={`flex flex-wrap items-center gap-4 ${s.statut === "en_cours" ? "ring-2 ring-accent/50" : ""}`}>
                  <div className="tabular w-24 shrink-0">
                    <p className="text-lg font-semibold text-ink">{s.heureDebut}</p>
                    <p className="text-xs text-ink-muted">→ {s.heureFin}</p>
                  </div>
                  <div className="min-w-[200px] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ink">{s.ue.nom}</p>
                      <BadgeSeance statut={s.statut} nonAssuree={s.nonAssuree} />
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-ink-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={13} aria-hidden /> {s.salle.nom}
                        {s.salle.exceptionnelle && " (exceptionnelle)"}
                      </span>
                      {s.statut === "effectuee" && (
                        <span className="tabular">
                          {s.nbPresents}/{s.nbInscrits} présents
                        </span>
                      )}
                    </p>
                    {s.remplacant && <p className="mt-1 text-xs font-medium text-warning">{assureeParAutre ? `Assurée par ${s.remplacant.nom} (remplacement)` : `Vous remplacez ${s.titulaire.nom}`}</p>}
                  </div>
                  {!assureeParAutre && (
                    <div className="flex shrink-0 items-center gap-2">
                      <ActionAppel seance={s} demarrage={enCours} onDemarrer={demarrer} />
                      {s.statut === "effectuee" && (
                        <Link href={`/enseignant/seances/${s.id}`} className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.03]">
                          Feuille d&apos;appel <ArrowRight size={15} aria-hidden />
                        </Link>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={assiduite !== null} onReessayer={recharger} accueil="/enseignant" />
      {!assiduite && !erreur && <Chargement />}
      {assiduite && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard variant="tile" label="Présence moyenne" value={tauxMoyen === null ? "–" : String(tauxMoyen)} suffix={tauxMoyen === null ? undefined : "%"} icon={ListChecks} tone={tauxMoyen !== null && tauxMoyen < SEUIL_ASSIDUITE ? "orange" : "green"} />
            <StatCard variant="tile" label="Étudiants suivis" value={String(etudiants.length)} icon={Users} tone="blue" />
            <StatCard variant="tile" label="Séances assurées" value={String(assiduite.seances.length)} icon={CalendarCheck} tone="teal" />
            <StatCard variant="tile" label={`Sous ${SEUIL_ASSIDUITE} % de présence`} value={String(aSuivre.length)} icon={AlertTriangle} tone={aSuivre.length ? "orange" : "purple"} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="flex flex-col gap-3">
              <EnteteBloc titre="Étudiants à suivre" lien={`/enseignant/assiduite?classeId=${encodeURIComponent(classe.id)}${ueId ? `&ueId=${encodeURIComponent(ueId)}` : ""}`} libelleLien="Assiduité détaillée" />
              {aSuivre.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-ink-muted">
                  <CheckCircle2 size={16} className="text-accent" aria-hidden /> Tous les étudiants sont au-dessus de {SEUIL_ASSIDUITE} % de présence.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {aSuivre.slice(0, 6).map((e) => (
                    <li key={e.id} className="flex items-center gap-3 py-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-danger/10 text-xs font-semibold text-danger" aria-hidden>
                        {(e.prenom.charAt(0) + e.nom.charAt(0)).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">
                          {e.prenom} {e.nom}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {e.matricule} · {absencesNonJustifiees(e)} absence{absencesNonJustifiees(e) > 1 ? "s" : ""} non justifiée{absencesNonJustifiees(e) > 1 ? "s" : ""}
                        </p>
                      </div>
                      <span className="tabular text-sm font-semibold text-danger">{e.taux} %</span>
                    </li>
                  ))}
                </ul>
              )}
              {aSuivre.length > 6 && <p className="text-xs text-ink-muted">Et {aSuivre.length - 6} autre{aSuivre.length - 6 > 1 ? "s" : ""}, dans l&apos;assiduité détaillée.</p>}
            </Card>

            <Card className="flex flex-col gap-3">
              <EnteteBloc titre="Progression du programme" />
              <ul className="flex flex-col gap-4">
                {uesAffichees.map((ue) => (
                  <ProgressionUeClasse key={ue.id} ue={ue} classeId={classe.id} />
                ))}
              </ul>
            </Card>
          </div>

          <Card className="mt-6 flex flex-col gap-3">
            <EnteteBloc titre="Dernières séances" />
            {dernieres.length === 0 ? (
              <p className="text-sm text-ink-muted">Aucune séance assurée avec cette classe depuis le début du semestre.</p>
            ) : (
              <ul className="divide-y divide-line">
                {dernieres.map((s) => {
                  const taux = s.nbInscrits ? Math.round((s.nbPresents / s.nbInscrits) * 100) : null;
                  return (
                    <li key={s.id}>
                      <Link href={`/enseignant/seances/${s.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                        <span className="w-44 shrink-0 text-sm font-medium text-ink">{formatDateLongue(s.date)}</span>
                        <span className="min-w-[140px] flex-1 text-sm text-ink-muted">
                          {s.ue.nom} · {s.heureDebut}-{s.heureFin}
                        </span>
                        <span className="tabular text-sm text-ink">
                          {s.nbPresents}/{s.nbInscrits} présents{taux !== null && <span className={`ml-1 ${taux < SEUIL_ASSIDUITE ? "text-danger" : "text-ink-muted"}`}>({taux} %)</span>}
                        </span>
                        {s.fiche ? <BadgeSignature statut={s.fiche.statut} /> : <span className="text-xs font-medium text-warning">Fiche non rédigée</span>}
                        <ChevronRight size={16} className="text-ink-muted group-hover:text-accent" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

/** Seuil sous lequel un étudiant est signalé (même seuil que la page d'assiduité, où son taux passe en rouge). */
const SEUIL_ASSIDUITE = 75;

function EnteteBloc({ titre, lien, libelleLien }: { titre: string; lien?: string; libelleLien?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold text-ink">{titre}</h2>
      {lien && (
        <Link href={lien} className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
          {libelleLien} <ArrowRight size={14} aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** Avancement d'une UE pour cette classe : chapitres traités, heures faites, fiches en attente. */
function ProgressionUeClasse({ ue, classeId }: { ue: { id: string; nom: string }; classeId: string }) {
  const { donnees: p } = useDonnees<ProgressionUE>(`progression?ueId=${encodeURIComponent(ue.id)}&classeId=${encodeURIComponent(classeId)}`);
  const lien = `/enseignant/progression?ueId=${encodeURIComponent(ue.id)}&classeId=${encodeURIComponent(classeId)}`;
  const termines = p?.chapitres.filter((c) => c.statut === "termine").length ?? 0;
  return (
    <li>
      <Link href={lien} className="group block">
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium text-ink group-hover:text-accent">{ue.nom}</span>
          <span className="tabular text-sm font-semibold text-ink">{p ? `${p.taux} %` : "…"}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-paper" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p?.taux ?? 0} aria-label={`Progression de ${ue.nom}`}>
          <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${p?.taux ?? 0}%` }} />
        </div>
        {p && (
          <p className="mt-1.5 text-xs text-ink-muted">
            {termines}/{p.chapitres.length} chapitres traités · {p.heuresEffectuees} h sur {p.ue.volumeHoraire} h
            {p.fichesEnAttente > 0 && <span className="text-warning"> · {p.fichesEnAttente} fiche{p.fichesEnAttente > 1 ? "s" : ""} à signer</span>}
            {p.seancesNonDocumentees > 0 && <span className="text-warning"> · {p.seancesNonDocumentees} séance{p.seancesNonDocumentees > 1 ? "s" : ""} sans fiche</span>}
          </p>
        )}
      </Link>
    </li>
  );
}
