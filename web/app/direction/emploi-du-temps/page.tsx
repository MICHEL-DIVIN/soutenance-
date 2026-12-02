"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarPlus, Send, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Alerte, Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { Card } from "@/components/ui/Card";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { CreneauVue } from "@/lib/api-types";
import { JOURS, type Jour } from "@/lib/domain";
import { chevauche, dateISO, formatDateCourte, jourDeLaSemaine, minutes } from "@/lib/dates";
import { cycleDuNiveau, libelleSemestreLmd } from "@/lib/lmd";
import { GrilleHoraire, type BlocHoraire, type ColonneHoraire } from "@/components/ui/GrilleHoraire";
import { TONE_COLORS, type TileTone } from "@/components/ui/ToneBadge";
import { attribuerTeintes } from "@/lib/teintes";

/** Un simple trait de couleur à gauche identifie la matière (sans collision sur l'ensemble affiché, voir
 * `attribuerTeintes`) — fond neutre, pas un aplat pastel par matière (jugé trop voyant/« IA » à l'essai) : la
 * couleur reste un repère, jamais la couleur dominante du bloc. Le brouillon/publié reste visible via le
 * style du trait (pointillé et légèrement atténué vs plein) : les deux signaux (matière + statut) restent
 * lisibles en même temps. */
function styleCreneau(c: CreneauVue, teintesParUe: Map<string, TileTone>) {
  const teinte = TONE_COLORS[teintesParUe.get(c.ue.code)!];
  return {
    className: `border border-border bg-surface border-l-[3px] ${c.statut === "brouillon" ? "border-dashed opacity-80" : ""}`,
    style: { borderLeftColor: teinte.fg },
  };
}

function ajouterHeures(heure: string, h: number): string {
  const total = Math.min(minutes(heure) + h * 60, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

type Formulaire = { id?: string; statut?: string; ueId: string; salleId: string; jour: Jour; heureDebut: string; heureFin: string };

/** CU11 — Planifier puis publier l'emploi du temps, à partir des affectations actées par CU10. */
export default function PageEmploiDuTempsDirection() {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  const searchParams = useSearchParams();
  const [semestreChoisi, setSemestreChoisi] = useState("");
  const [classeChoisie, setClasseChoisie] = useState(() => searchParams.get("classeId") ?? "");
  const [formulaire, setFormulaire] = useState<Formulaire | null>(null);
  const [publication, setPublication] = useState(false);
  const [erreurFormulaire, setErreurFormulaire] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  // Reprend ?classeId= de l'URL (ex. lien "aller à l'emploi du temps de cette classe" depuis la recherche du
  // Topbar) — ajustement pendant le rendu plutôt que dans un effet, pas de rendu supplémentaire en cascade.
  const paramsActuels = searchParams.toString();
  const [derniersParams, setDerniersParams] = useState(paramsActuels);
  if (paramsActuels !== derniersParams) {
    setDerniersParams(paramsActuels);
    const classeDemandee = searchParams.get("classeId");
    if (classeDemandee) setClasseChoisie(classeDemandee);
  }

  const classeId = classeChoisie || referentiel?.classes[0]?.id || "";
  const classeActuelle = referentiel?.classes.find((c) => c.id === classeId);
  // CIRAS : les licences (L1/L2/L3) partagent un calendrier de semestre, les masters (M1/M2) ont le leur — le
  // sélecteur de semestre n'affiche donc QUE les semestres du cycle de la classe choisie, jamais les deux
  // mélangés (sinon on pourrait publier un créneau de M1 sur les dates du calendrier licence par erreur).
  const cycle = classeActuelle ? cycleDuNiveau(classeActuelle.niveau) : "licence";
  const semestresDuCycle = (referentiel?.semestres ?? []).filter((s) => s.cycle === cycle).sort((a, b) => a.ordre - b.ordre);
  const semestreCourantDuCycle = semestresDuCycle.find((s) => s.id === referentiel?.semestreCourantId) ?? semestresDuCycle[0];
  const semestreId = (semestreChoisi && semestresDuCycle.some((s) => s.id === semestreChoisi) ? semestreChoisi : semestreCourantDuCycle?.id) ?? "";
  const { donnees: creneaux, recharger } = useDonnees<CreneauVue[]>(semestreId ? `creneaux?semestreId=${semestreId}&perimetre=etablissement` : null);

  const duSemestre = useMemo(() => creneaux ?? [], [creneaux]);
  const deLaClasse = duSemestre.filter((c) => c.classeId === classeId);
  const teintesParUe = attribuerTeintes(deLaClasse.map((c) => c.ue.code));
  const brouillons = duSemestre.filter((c) => c.statut === "brouillon");
  const brouillonsDeLaClasse = deLaClasse.filter((c) => c.statut === "brouillon").length;
  const publiesDeLaClasse = deLaClasse.filter((c) => c.statut === "publie").length;
  const semestre = referentiel?.semestres.find((s) => s.id === semestreId);
  // S5 pour un L3, S7 pour un M1... : le semestre saisi (« Semestre 1 »/« Semestre 2 », ordre dans son cycle)
  // n'est pas le numéro LMD, qui dépend du niveau de LA CLASSE affichée — voir lib/lmd.ts.
  const semestreLmd = classeActuelle && semestre ? libelleSemestreLmd(classeActuelle.niveau, semestre) : null;

  if (!referentiel) return <Chargement />;

  const ue = referentiel.ues.find((u) => u.id === formulaire?.ueId);
  const titulaire = referentiel.enseignants.find((e) => e.id === ue?.titulaireId);
  const occupationsTitulaire = formulaire
    ? duSemestre.filter((c) => c.enseignantId === titulaire?.id && c.jour === formulaire.jour && c.id !== formulaire.id)
    : [];
  const conflitLocal =
    formulaire &&
    duSemestre.find(
      (c) =>
        c.id !== formulaire.id &&
        c.jour === formulaire.jour &&
        chevauche(c.heureDebut, c.heureFin, formulaire.heureDebut, formulaire.heureFin) &&
        (c.enseignantId === titulaire?.id || c.salleId === formulaire.salleId || c.classeId === classeId)
    );

  const enregistrer = async () => {
    if (!formulaire) return;
    setErreurFormulaire(null);
    const enseignant = referentiel.enseignants.find((e) => e.id === referentiel.ues.find((u) => u.id === formulaire.ueId)?.titulaireId);
    if (!enseignant) {
      setErreurFormulaire("Cette UE doit avoir un enseignant titulaire avant de créer un créneau.");
      return;
    }
    setEnCours(true);
    try {
      const { id, statut: _statut, ...corps } = formulaire;
      void _statut;
      await api(id ? `creneaux/${id}` : "creneaux", { methode: id ? "PATCH" : "POST", corps: { ...corps, enseignantId: enseignant.id, semestreId, classeId } });
      notifier(id ? "Créneau modifié." : "Créneau ajouté au brouillon.");
      setFormulaire(null);
      await recharger();
    } catch (e) {
      setErreurFormulaire(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const supprimer = async () => {
    if (!formulaire?.id) return;
    setEnCours(true);
    try {
      await api(`creneaux/${formulaire.id}`, { methode: "DELETE" });
      notifier("Créneau supprimé du brouillon.");
      setFormulaire(null);
      await recharger();
    } catch (e) {
      setErreurFormulaire(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const publier = async () => {
    setEnCours(true);
    try {
      const r = await api<{ creneauxPublies: number; seancesCreees: number; datesSuspendues: number }>(`semestres/${semestreId}/publication`, { methode: "POST" });
      notifier(
        `${r.creneauxPublies} créneau(x) publié(s), ${r.seancesCreees} séance(s) générée(s)` +
          (r.datesSuspendues > 0 ? `, ${r.datesSuspendues} non générée(s) — congé(s)/session(s) d'examens du calendrier académique.` : "."),
      );
      setPublication(false);
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div>
      <PageHeader
        titre="Emploi du temps"
        cas="CU11"
        description="Les créneaux sont saisis au brouillon, invisibles des étudiants et des enseignants, puis publiés en une fois : la publication génère les séances de chaque semaine du semestre."
        actions={
          <>
            <Bouton className="rounded-md" variante="secondaire" icone={<CalendarPlus size={15} />} onClick={() => setFormulaire({ ueId: "", salleId: referentiel.salles[0]?.id ?? "", jour: "lundi", heureDebut: "08:00", heureFin: "10:00" })}>
              Nouveau créneau
            </Bouton>
            <Bouton className="rounded-md" icone={<Send size={15} />} disabled={brouillons.length === 0} onClick={() => setPublication(true)}>
              Publier le semestre · {brouillons.length}
            </Bouton>
          </>
        }
      />
      <Card className="mb-4 rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
        <section aria-label="Filtres de l’emploi du temps" className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-ink-muted">Semestre · calendrier {cycle === "licence" ? "licences" : "masters"}</span>
              <Select className="w-full" variant="filter" value={semestreId} onChange={setSemestreChoisi} options={semestresDuCycle.map((s) => ({ value: s.id, label: `${s.libelle} (${formatDateCourte(s.dateDebut)} → ${formatDateCourte(s.dateFin)})` }))} />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-ink-muted">Classe</span>
              <Select className="w-full" variant="filter" value={classeId} onChange={setClasseChoisie} options={referentiel.classes.map((c) => ({ value: c.id, label: c.nom }))} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-1 text-xs text-ink-muted">
            {semestreLmd && <span className="rounded-md bg-accent-soft px-2.5 py-1 font-medium text-accent">{semestreLmd}</span>}
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-warning" /> Brouillon</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-border bg-surface" /> Publié</span>
            <span className="text-ink-muted/70">La couleur identifie l’UE</span>
          </div>
        </section>
      </Card>

      <section aria-label="Résumé des créneaux" className="mb-4 grid grid-cols-3 gap-3">
        {[
          { libelle: "Créneaux affichés", valeur: deLaClasse.length, classe: "text-ink" },
          { libelle: "Brouillons", valeur: brouillonsDeLaClasse, classe: brouillonsDeLaClasse ? "text-warning" : "text-ink-muted" },
          { libelle: "Publiés", valeur: publiesDeLaClasse, classe: "text-success" },
        ].map((stat) => (
          <Card key={stat.libelle} className="rounded-lg border border-border p-3.5 shadow-none" style={{ boxShadow: "none" }}>
            <p className="text-[11px] text-ink-muted">{stat.libelle}</p>
            <p className={`tabular mt-1 font-display text-xl font-medium ${stat.classe}`}>{stat.valeur}</p>
          </Card>
        ))}
      </section>

      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Planification récurrente</p>
          <h2 className="mt-1 text-lg font-semibold text-ink">Semaine type</h2>
          <p className="mt-1 text-xs text-ink-muted">Cliquez sur une plage libre pour créer un créneau de deux heures, ajustable ensuite.</p>
        </div>
        {semestre && classeActuelle && (
          <p className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs text-ink-muted">
            {classeActuelle.nom} <span className="mx-1 text-border">·</span> {semestre.libelle} <span className="mx-1 text-border">·</span> {formatDateCourte(semestre.dateDebut)} – {formatDateCourte(semestre.dateFin)}
          </p>
        )}
      </div>

      {!creneaux ? (
        <Chargement />
      ) : (
        <GrilleHoraire
          colonnes={JOURS.map((jour): ColonneHoraire => {
            const nombreCreneaux = deLaClasse.filter((c) => c.jour === jour).length;
            return {
              cle: jour,
              libelle: jour,
              sousLibelle: `${nombreCreneaux} ${nombreCreneaux === 1 ? "créneau" : "créneaux"}`,
              active: jour === jourDeLaSemaine(dateISO()),
            };
          })}
          blocs={deLaClasse.map((c): BlocHoraire => {
            const { className, style } = styleCreneau(c, teintesParUe);
            return {
              id: c.id,
              colonne: c.jour,
              heureDebut: c.heureDebut,
              heureFin: c.heureFin,
              titre: `${c.ue.nom} · ${c.heureDebut}–${c.heureFin} · ${c.enseignant.nom} · ${c.salle.nom} · ${c.statut === "brouillon" ? "Brouillon" : "Publié"}`,
              className,
              style,
              onClick: () => {
                setErreurFormulaire(null);
                setFormulaire({ id: c.id, statut: c.statut, ueId: c.ueId, salleId: c.salleId, jour: c.jour, heureDebut: c.heureDebut, heureFin: c.heureFin });
              },
              contenu: (
                <>
                  <div className="flex min-w-0 items-center justify-between gap-1.5">
                    <p className="truncate text-[11px] font-semibold leading-tight text-ink">{c.ue.nom}</p>
                    <span className={`shrink-0 rounded-sm px-1 py-0.5 text-[8px] font-semibold uppercase tracking-wide ${c.statut === "brouillon" ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}>
                      {c.statut === "brouillon" ? "Brouillon" : "Publié"}
                    </span>
                  </div>
                  <p className="tabular truncate text-[10px] leading-tight text-ink-muted">{c.heureDebut}–{c.heureFin}</p>
                  <p className="truncate text-[10px] leading-tight text-ink-muted">{c.enseignant.nom} · {c.salle.nom}</p>
                </>
              ),
            };
          })}
          onCliquerVide={(jour, heure) => {
            setErreurFormulaire(null);
            setFormulaire({ ueId: "", salleId: referentiel.salles[0]?.id ?? "", jour: jour as Jour, heureDebut: heure, heureFin: ajouterHeures(heure, 2) });
          }}
        />
      )}
      <Modal
        open={formulaire !== null}
        onClose={() => setFormulaire(null)}
        width="max-w-xl"
        title={formulaire?.id ? "Modifier le créneau" : "Nouveau créneau"}
        description={`${referentiel.classes.find((c) => c.id === classeId)?.nom} · ${semestre?.libelle}${formulaire?.statut === "publie" ? " · créneau publié : seules les séances à venir seront régénérées" : ""}`}
      >
        {formulaire && (
          <div className="flex flex-col gap-4">
            {erreurFormulaire && <Alerte>{erreurFormulaire}</Alerte>}
            <FormField label="UE">
              <Select
                value={formulaire.ueId}
                disabled={Boolean(formulaire.id)}
                onChange={(v) => setFormulaire({ ...formulaire, ueId: v })}
                options={referentiel.ues.map((u) => ({ value: u.id, label: `${u.nom}${u.titulaireId ? "" : " — sans titulaire"}`, disabled: !u.titulaireId }))}
              />
            </FormField>
            {ue && (
              <p className="-mt-2 text-xs text-ink-muted">
                Enseignant hérité de l&apos;affectation : <span className="font-medium text-ink">{titulaire ? `${titulaire.prenom} ${titulaire.nom}` : "aucun"}</span>
                {occupationsTitulaire.length > 0 && ` · déjà occupé le ${formulaire.jour} : ${occupationsTitulaire.map((c) => `${c.heureDebut}-${c.heureFin}`).join(", ")}`}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Jour">
                <Select value={formulaire.jour} onChange={(v) => setFormulaire({ ...formulaire, jour: v as Jour })} options={JOURS.map((j) => ({ value: j, label: j }))} />
              </FormField>
              <FormField label="Début">
                <input type="time" className={inputClasses} value={formulaire.heureDebut} onChange={(e) => setFormulaire({ ...formulaire, heureDebut: e.target.value })} />
              </FormField>
              <FormField label="Fin">
                <input type="time" className={inputClasses} value={formulaire.heureFin} onChange={(e) => setFormulaire({ ...formulaire, heureFin: e.target.value })} />
              </FormField>
            </div>
            <FormField label="Salle">
              <Select value={formulaire.salleId} onChange={(v) => setFormulaire({ ...formulaire, salleId: v })} options={referentiel.salles.map((s) => ({ value: s.id, label: `${s.nom} (${s.capacite} places, ${s.batiment})` }))} />
            </FormField>
            {conflitLocal && <Alerte ton="warning">Chevauchement probable avec {conflitLocal.ue.nom} ({conflitLocal.classe.nom}) le {conflitLocal.jour} {conflitLocal.heureDebut}-{conflitLocal.heureFin}.</Alerte>}
            <div className="flex items-center justify-between">
              {formulaire.statut && <Badge tone={formulaire.statut === "publie" ? "success" : "warning"}>{formulaire.statut === "publie" ? "Publié" : "Brouillon"}</Badge>}
            </div>
          </div>
        )}
        <ModalFooter>
          {formulaire?.id && formulaire.statut === "brouillon" && (
            <Bouton variante="fantome" icone={<Trash2 size={14} />} onClick={supprimer} className="mr-auto text-danger">
              Supprimer
            </Bouton>
          )}
          <Bouton variante="secondaire" onClick={() => setFormulaire(null)}>
            Annuler
          </Bouton>
          <Bouton chargement={enCours} disabled={!formulaire?.ueId} onClick={enregistrer}>
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={publication} onClose={() => setPublication(false)} title={`Publier le ${semestre?.libelle.toLowerCase()} ?`}>
        <p className="text-sm text-ink">
          {brouillons.length} créneau(x) au brouillon deviendront visibles des étudiants et des enseignants, et les séances correspondantes seront générées pour chaque
          semaine du semestre.
        </p>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setPublication(false)}>
            Annuler
          </Bouton>
          <Bouton icone={<Send size={15} />} chargement={enCours} onClick={publier}>
            Publier
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
