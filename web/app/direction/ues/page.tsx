"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, BookOpenCheck, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Alerte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";
import { useConfirmation } from "@/components/ui/Confirmation";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { ContenuNotionnel, UE, UniteEnseignement } from "@/lib/domain";
import { decoupes, descendance, enArbre } from "@/lib/contenus-arbre";
import { libelleNumero, libelleSemestreCatalogue, libelleSemestresUnite, semestresDeUnite, semestresDuParcours } from "@/lib/lmd";

/** `parcoursId` vide : UE commune à la filière du semestre. `anneeId` : année où l'UE est ouverte dès sa création. */
type EditionUnite = { id?: string; code: string; nom: string; semestreId: string; parcoursId: string; nbCredits: string; anneeId: string };
type EditionEcue = { id?: string; uniteId: string; code: string; nom: string; volumeHoraire: string; titulaireId: string; nbCredits: string; coef: string };
/** `contenuParentId` vide : contenu de premier niveau ; sinon, sous-contenu de ce contenu. */
type EditionContenu = { id?: string; ecueId: string; titre: string; objectifPedagogique: string; contenuParentId: string };

/**
 * UE et ECUE. Une UE du catalogue appartient à un seul semestre (qui donne sa filière, son cycle et son niveau) et,
 * facultativement, à un parcours ; elle est ouverte année par année (ues_annees). Elle regroupe des ECUE, qui se
 * déroulent dans le semestre de leur UE (RG3). Chaque ECUE reçoit un enseignant titulaire (condition de sa planification)
 * et son programme, découpé en contenus notionnels ordonnés. Les ECUE gardent le nom technique `ues` (type `UE`).
 */
export default function PageUEs() {
  const notifier = useToast();
  const confirmer = useConfirmation();
  const { referentiel, rafraichir } = useReferentiel();
  const [anneeChoisie, setAnneeChoisie] = useState("");
  const [filtreParcours, setFiltreParcours] = useState("");
  /** Numéro de semestre filtré (« 5 » pour S5), quel que soit le parcours ; vide : tous. */
  const [filtreSemestre, setFiltreSemestre] = useState("");
  const [ecueSelectionne, setEcueSelectionne] = useState<string | null>(null);
  const [editionUnite, setEditionUnite] = useState<EditionUnite | null>(null);
  const [editionEcue, setEditionEcue] = useState<EditionEcue | null>(null);
  const [editionContenu, setEditionContenu] = useState<EditionContenu | null>(null);
  const [enCours, setEnCours] = useState(false);
  // Contenus notionnels de l'ECUE ouvert, lus à part (GET /contenus?ecueId=) pour être toujours à jour.
  const { donnees: contenusEcue, recharger: rechargerContenus } = useDonnees<ContenuNotionnel[]>(ecueSelectionne ? `contenus?ecueId=${encodeURIComponent(ecueSelectionne)}` : null);

  if (!referentiel) return <Chargement />;

  const executer = async (fn: () => Promise<unknown>, message: string) => {
    setEnCours(true);
    try {
      await fn();
      notifier(message);
      rafraichir();
      if (ecueSelectionne) void rechargerContenus();
      return true;
    } catch (e) {
      notifier(messageErreur(e), "danger");
      return false;
    } finally {
      setEnCours(false);
    }
  };

  const annees = [...referentiel.annees].sort((a, b) => b.dateDebut.localeCompare(a.dateDebut));
  const anneeId = anneeChoisie || referentiel.anneeCouranteId || annees[0]?.id || "";
  const nomFiliere = (id: string) => referentiel.filieres.find((f) => f.id === id)?.nom ?? "-";
  const parcoursTries = [...referentiel.parcours].sort((a, b) => nomFiliere(a.filiereId).localeCompare(nomFiliere(b.filiereId), "fr") || a.nom.localeCompare(b.nom, "fr"));
  const libelleParcours = (id: string) => {
    const p = referentiel.parcours.find((x) => x.id === id);
    return p ? `${nomFiliere(p.filiereId)} · ${p.nom}` : "-";
  };
  /** Rattachement d'une UE : son parcours, ou « commune » à la filière de son semestre. */
  const libelleRattachement = (u: UniteEnseignement) => (u.parcoursId ? libelleParcours(u.parcoursId) : `${nomFiliere(u.filiereId)} · commune à la filière`);
  const semestresTries = [...referentiel.semestres].sort((a, b) => a.numero - b.numero || a.code.localeCompare(b.code, "fr"));
  const libelleSemestre = (id: string) => {
    const s = referentiel.semestres.find((x) => x.id === id);
    return s ? `${s.code} · ${libelleSemestreCatalogue(referentiel, s)}` : "-";
  };
  const ouverte = (u: UniteEnseignement) => u.anneeIds.includes(anneeId);
  const libelleAnnee = referentiel.annees.find((a) => a.id === anneeId)?.libelle ?? "";
  /** Numéros de semestre proposés au filtre : ceux du parcours filtré, sinon ceux de tous les parcours. */
  const numerosFiltre = [...new Set((filtreParcours ? semestresDuParcours(referentiel, filtreParcours) : referentiel.semestres).map((s) => s.numero))].sort((a, b) => a - b);
  const premierNumero = (u: UniteEnseignement) => semestresDeUnite(referentiel, u)[0]?.numero ?? 99;
  const enseignants = referentiel.enseignants.map((e) => ({ value: e.id, label: `${e.prenom} ${e.nom} · ${e.specialite}` }));
  const nomTitulaire = (id: string | null) => {
    const e = id ? referentiel.enseignants.find((x) => x.id === id) : undefined;
    return e ? `${e.prenom} ${e.nom}` : null;
  };

  const unites = referentiel.unites
    .filter((u) => (!filtreParcours || u.parcoursId === filtreParcours) && (!filtreSemestre || semestresDeUnite(referentiel, u).some((s) => String(s.numero) === filtreSemestre)))
    .sort((a, b) => Number(ouverte(b)) - Number(ouverte(a)) || premierNumero(a) - premierNumero(b) || a.code.localeCompare(b.code, "fr"));
  const ecuesDe = (u: UniteEnseignement) => referentiel.ues.filter((e) => e.uniteId === u.id).sort((a, b) => a.code.localeCompare(b.code, "fr"));
  const idsUnitesAnnee = new Set(referentiel.unites.filter(ouverte).map((u) => u.id));
  const sansTitulaire = referentiel.ues.filter((e) => idsUnitesAnnee.has(e.uniteId) && !e.titulaireId).length;

  const ecue = referentiel.ues.find((u) => u.id === ecueSelectionne) ?? null;
  const tousContenus = referentiel.contenus ?? [];
  // Programme en arbre : chaque contenu suivi de ses sous-contenus, numérotés « 1 », « 1.1 »…
  const contenus = enArbre(contenusEcue ?? tousContenus.filter((c) => c.ecueId === ecue?.id));
  const contenusDecoupes = decoupes(contenus);
  const freresDe = (c: ContenuNotionnel) => contenus.filter((f) => (f.contenuParentId ?? null) === (c.contenuParentId ?? null));
  const nbContenus = (id: string) => (id === ecue?.id ? contenus.length : tousContenus.filter((c) => c.ecueId === id).length);

  const affecter = (u: UE, titulaireId: string) =>
    executer(() => api(`ues/${u.id}`, { methode: "PATCH", corps: { titulaireId: titulaireId || null } }), titulaireId ? `Titulaire affecté à ${u.nom}.` : `${u.nom} n'a plus de titulaire.`);

  const supprimerUnite = async (u: UniteEnseignement) => {
    const ok = await confirmer({ titre: `Supprimer l'UE « ${u.nom} » ?`, texte: <>La suppression est refusée tant qu&apos;elle regroupe des ECUE.</>, bouton: "Supprimer", danger: true });
    if (ok) await executer(() => api(`unites/${u.id}`, { methode: "DELETE" }), `UE « ${u.nom} » supprimée.`);
  };
  const supprimerEcue = async (u: UE) => {
    const ok = await confirmer({ titre: `Supprimer l'ECUE « ${u.nom} » ?`, texte: <>Ses contenus notionnels sont supprimés avec lui. La suppression est refusée s&apos;il est déjà planifié.</>, bouton: "Supprimer", danger: true });
    if (ok && (await executer(() => api(`ues/${u.id}`, { methode: "DELETE" }), `ECUE « ${u.nom} » supprimé.`)) && ecueSelectionne === u.id) setEcueSelectionne(null);
  };
  const supprimerContenu = async (c: ContenuNotionnel) => {
    const ok = await confirmer({ titre: `Supprimer « ${c.titre} » ?`, texte: <>Le contenu notionnel disparaît du programme de l&apos;ECUE. Les fiches déjà rédigées gardent leur texte.</>, bouton: "Supprimer", danger: true });
    if (ok) await executer(() => api(`contenus/${c.id}`, { methode: "DELETE" }), "Contenu notionnel supprimé.");
  };
  /** `ordre` : la nouvelle place du contenu parmi les contenus de même parent, 1 pour la première. */
  const deplacer = (c: ContenuNotionnel, ordre: number) => executer(() => api(`contenus/${c.id}/deplacement`, { methode: "POST", corps: { ordre } }), "Ordre mis à jour.");

  const ouvrir = (u: UniteEnseignement) =>
    executer(() => api("unites-annees", { methode: "POST", corps: { uniteId: u.id, anneeId } }), `UE « ${u.nom} » ouverte en ${libelleAnnee}.`);

  const nouvelleUnite = () => {
    const semestres = filtreParcours ? semestresDuParcours(referentiel, filtreParcours) : semestresTries;
    const choisi = semestres.find((s) => String(s.numero) === filtreSemestre) ?? semestres[0];
    setEditionUnite({ code: "", nom: "", semestreId: choisi?.id ?? "", parcoursId: choisi?.parcoursId ?? "", nbCredits: "0", anneeId });
  };

  return (
    <div>
      <PageHeader
        titre="UE et ECUE"
        description="Une UE du catalogue appartient à un semestre et, au besoin, à un parcours ; elle est ouverte pour chaque année où elle est enseignée. Elle regroupe un ou plusieurs ECUE, qui se déroulent dans le semestre de leur UE. Chaque ECUE reçoit un enseignant titulaire, condition de sa planification, et un programme découpé en contenus notionnels."
        actions={
          <Bouton icone={<Layers size={15} />} disabled={semestresTries.length === 0} onClick={nouvelleUnite}>
            Nouvelle UE
          </Bouton>
        }
      />
      {parcoursTries.length === 0 && (
        <div className="mb-5">
          <Alerte ton="warning">Aucun parcours n&apos;est encore saisi : créez d&apos;abord cycles, filières, parcours et semestres dans la structure académique.</Alerte>
        </div>
      )}
      {sansTitulaire > 0 && (
        <div className="mb-5">
          <Alerte ton="warning">{sansTitulaire} ECUE sans titulaire cette année : ils ne peuvent pas encore être planifiés.</Alerte>
        </div>
      )}
      <section aria-label="Filtres des UE" className="mb-5 flex flex-wrap items-end gap-3">
        <div className="w-full min-w-[180px] sm:w-auto">
          <LibelleFiltre>Année</LibelleFiltre>
          <Select className="w-full" variant="pill" value={anneeId} onChange={setAnneeChoisie} options={annees.map((a) => ({ value: a.id, label: a.id === referentiel.anneeCouranteId ? `${a.libelle} (en cours)` : a.libelle }))} />
        </div>
        <div className="w-full min-w-[220px] sm:w-auto">
          <LibelleFiltre>Parcours</LibelleFiltre>
          <Select className="w-full" variant="pill" value={filtreParcours} onChange={setFiltreParcours} options={[{ value: "", label: "Tous les parcours" }, ...parcoursTries.map((p) => ({ value: p.id, label: libelleParcours(p.id) }))]} />
        </div>
        <div className="w-full min-w-[160px] sm:w-auto">
          <LibelleFiltre>Semestre</LibelleFiltre>
          <Select
            className="w-full"
            variant="pill"
            value={filtreSemestre}
            onChange={setFiltreSemestre}
            options={[{ value: "", label: "Tous les semestres" }, ...numerosFiltre.map((n) => ({ value: String(n), label: libelleNumero(n) }))]}
          />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          {unites.length === 0 && <EtatVide icone={<Layers size={20} />} titre="Aucune UE pour ces critères" texte="Créez une UE : son semestre, son parcours éventuel et ses crédits, puis ajoutez-lui ses ECUE." />}
          {unites.map((unite) => {
            const semestres = semestresDeUnite(referentiel, unite);
            const ecues = ecuesDe(unite);
            return (
              <Card key={unite.id} className="p-0">
                <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
                  {semestres.map((s) => (
                    <span key={s.id} className="tabular rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent">
                      {libelleNumero(s.numero)}
                    </span>
                  ))}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {unite.code} · {unite.nom}
                    </p>
                    <p className="truncate text-xs text-ink-muted">
                      {libelleRattachement(unite)} · {unite.nbCredits} crédit(s)
                    </p>
                  </div>
                  {!ouverte(unite) && (
                    <>
                      <Badge tone="warning">Non ouverte en {libelleAnnee}</Badge>
                      <Bouton taille="sm" variante="secondaire" disabled={!anneeId} onClick={() => ouvrir(unite)}>
                        Ouvrir
                      </Bouton>
                    </>
                  )}
                  <Bouton taille="sm" variante="secondaire" icone={<Plus size={13} />} onClick={() => setEditionEcue({ uniteId: unite.id, code: "", nom: "", volumeHoraire: "30", titulaireId: "", nbCredits: "0", coef: "1" })}>
                    ECUE
                  </Bouton>
                  <button
                    type="button"
                    aria-label={`Modifier l'UE ${unite.nom}`}
                    onClick={() => setEditionUnite({ id: unite.id, code: unite.code, nom: unite.nom, semestreId: unite.semestreId, parcoursId: unite.parcoursId ?? "", nbCredits: String(unite.nbCredits), anneeId: "" })}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"
                  >
                    <Pencil size={14} />
                  </button>
                  <button type="button" aria-label={`Supprimer l'UE ${unite.nom}`} onClick={() => supprimerUnite(unite)} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger">
                    <Trash2 size={14} />
                  </button>
                </div>
                <ul className="divide-y divide-line">
                  {ecues.length === 0 && <li className="px-5 py-3 text-xs text-ink-muted">Aucun ECUE dans cette UE.</li>}
                  {ecues.map((u) => (
                    <li key={u.id} className={`flex flex-wrap items-center gap-3 px-5 py-3 ${u.id === ecueSelectionne ? "bg-accent-soft/50" : ""}`}>
                      <button type="button" onClick={() => setEcueSelectionne(u.id)} className="min-w-[180px] flex-1 text-left">
                        <p className="text-sm font-semibold text-ink hover:text-accent">
                          {u.code} · {u.nom}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {u.volumeHoraire} h · {u.nbCredits} crédit(s) · coef. {u.coef} · {nbContenus(u.id)} contenu(s) notionnel(s)
                        </p>
                      </button>
                      <div className="w-full sm:w-60">
                        <Select value={u.titulaireId ?? ""} onChange={(v) => affecter(u, v)} options={[{ value: "", label: "Sans titulaire" }, ...enseignants]} error={!u.titulaireId} />
                      </div>
                      <button
                        type="button"
                        aria-label={`Modifier l'ECUE ${u.nom}`}
                        onClick={() => setEditionEcue({ id: u.id, uniteId: u.uniteId, code: u.code, nom: u.nom, volumeHoraire: String(u.volumeHoraire), titulaireId: u.titulaireId ?? "", nbCredits: String(u.nbCredits), coef: String(u.coef) })}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"
                      >
                        <Pencil size={14} />
                      </button>
                      <button type="button" aria-label={`Supprimer l'ECUE ${u.nom}`} onClick={() => supprimerEcue(u)} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger">
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>

        <Card className="self-start">
          {!ecue ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-ink-muted">
              <BookOpenCheck size={22} />
              Sélectionnez un ECUE pour saisir ses contenus notionnels.
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-ink">{ecue.nom}</p>
                  <p className="text-xs text-ink-muted">
                    Contenus notionnels, dans l&apos;ordre du programme : la référence de l&apos;avancement.{nomTitulaire(ecue.titulaireId) ? ` Titulaire : ${nomTitulaire(ecue.titulaireId)}.` : ""}
                  </p>
                </div>
                <Badge tone={ecue.titulaireId ? "success" : "warning"}>{ecue.titulaireId ? "Titulaire affecté" : "Sans titulaire"}</Badge>
              </div>
              {contenus.length === 0 ? (
                <p className="py-3 text-sm text-ink-muted">Aucun contenu notionnel pour l&apos;instant.</p>
              ) : (
                <ol className="divide-y divide-line">
                  {contenus.map((c) => {
                    const freres = freresDe(c);
                    const i = freres.findIndex((f) => f.id === c.id);
                    return (
                    <li key={c.id} className="flex items-center gap-2 py-2.5" style={{ paddingLeft: `${c.niveau * 1.5}rem` }}>
                      <span className="tabular w-8 shrink-0 text-right text-xs font-semibold text-ink-muted">{c.numero}.</span>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm text-ink ${c.niveau === 0 ? "font-semibold" : "font-medium"}`}>{c.titre}</p>
                        {c.objectifPedagogique && <p className="text-xs text-ink-muted">{c.objectifPedagogique}</p>}
                        {contenusDecoupes.has(c.id) && <p className="text-[11px] text-ink-muted">Traité quand tous ses sous-contenus le sont.</p>}
                      </div>
                      <div className="flex shrink-0 items-center">
                        <button type="button" aria-label="Ajouter un sous-contenu" title="Ajouter un sous-contenu" onClick={() => setEditionContenu({ ecueId: c.ecueId, titre: "", objectifPedagogique: "", contenuParentId: c.id })} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink">
                          <Plus size={13} />
                        </button>
                        <button type="button" aria-label="Monter" disabled={i === 0} onClick={() => deplacer(c, i)} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink disabled:opacity-30">
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Descendre"
                          disabled={i === freres.length - 1}
                          onClick={() => deplacer(c, i + 2)}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink disabled:opacity-30"
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button type="button" aria-label="Modifier" onClick={() => setEditionContenu({ id: c.id, ecueId: c.ecueId, titre: c.titre, objectifPedagogique: c.objectifPedagogique, contenuParentId: c.contenuParentId ?? "" })} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink">
                          <Pencil size={13} />
                        </button>
                        <button type="button" aria-label="Supprimer" onClick={() => supprimerContenu(c)} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </li>
                    );
                  })}
                </ol>
              )}
              <Bouton className="mt-4" taille="sm" variante="secondaire" icone={<Plus size={13} />} onClick={() => setEditionContenu({ ecueId: ecue.id, titre: "", objectifPedagogique: "", contenuParentId: "" })}>
                Ajouter un contenu notionnel
              </Bouton>
            </>
          )}
        </Card>
      </div>

      <Modal open={editionUnite !== null} onClose={() => setEditionUnite(null)} title={editionUnite?.id ? "Modifier l'UE" : "Nouvelle UE"} description="Une UE appartient à un seul semestre ; ses ECUE s'y déroulent.">
        {editionUnite && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Code">
              <input maxLength={30} className={inputClasses} value={editionUnite.code} onChange={(e) => setEditionUnite({ ...editionUnite, code: e.target.value })} placeholder="UE51" />
            </FormField>
            <FormField label="Intitulé">
              <input maxLength={120} className={inputClasses} value={editionUnite.nom} onChange={(e) => setEditionUnite({ ...editionUnite, nom: e.target.value })} placeholder="Programmation" />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Semestre">
                <Select
                  value={editionUnite.semestreId}
                  onChange={(v) => {
                    // Le parcours proposé par défaut est celui du semestre (aucun : UE commune à la filière).
                    const sem = referentiel.semestres.find((x) => x.id === v);
                    setEditionUnite({ ...editionUnite, semestreId: v, parcoursId: sem?.parcoursId ?? "" });
                  }}
                  placeholder="Choisir le semestre"
                  options={semestresTries.map((x) => ({ value: x.id, label: libelleSemestre(x.id) }))}
                />
                <span className="mt-1 block text-xs text-ink-muted">Le semestre donne la filière, le cycle et le niveau de l&apos;UE. Une UE déjà dans l&apos;emploi du temps ne change plus de semestre.</span>
              </FormField>
            </div>
            <FormField label="Parcours">
              <Select
                value={editionUnite.parcoursId}
                onChange={(v) => setEditionUnite({ ...editionUnite, parcoursId: v })}
                options={[
                  { value: "", label: "Commune à la filière" },
                  ...parcoursTries
                    .filter((p) => p.filiereId === referentiel.semestres.find((x) => x.id === editionUnite.semestreId)?.filiereId)
                    .map((p) => ({ value: p.id, label: libelleParcours(p.id) })),
                ]}
              />
            </FormField>
            <FormField label="Crédits">
              <input type="number" min={0} step="0.5" className={inputClasses} value={editionUnite.nbCredits} onChange={(e) => setEditionUnite({ ...editionUnite, nbCredits: e.target.value })} />
            </FormField>
            {!editionUnite.id && (
              <FormField label="Ouverte en">
                <Select value={editionUnite.anneeId} onChange={(v) => setEditionUnite({ ...editionUnite, anneeId: v })} options={[{ value: "", label: "Pas encore ouverte" }, ...annees.map((a) => ({ value: a.id, label: a.libelle }))]} />
              </FormField>
            )}
          </div>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setEditionUnite(null)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            disabled={!editionUnite?.code.trim() || !editionUnite?.nom.trim() || !editionUnite?.semestreId || !(Number(editionUnite?.nbCredits) >= 0)}
            onClick={async () => {
              if (!editionUnite) return;
              const { id, anneeId: ouvertureId, ...reste } = editionUnite;
              const corps = {
                code: reste.code.trim(),
                nom: reste.nom.trim(),
                semestreId: reste.semestreId,
                parcoursId: reste.parcoursId || null,
                nbCredits: Number(reste.nbCredits),
                ...(!id && ouvertureId && { anneeId: ouvertureId }),
              };
              const ok = await executer(() => api(id ? `unites/${id}` : "unites", { methode: id ? "PATCH" : "POST", corps }), id ? "UE modifiée." : "UE créée.");
              if (ok) setEditionUnite(null);
            }}
          >
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal
        open={editionEcue !== null}
        onClose={() => setEditionEcue(null)}
        title={editionEcue?.id ? "Modifier l'ECUE" : "Nouvel ECUE"}
        description={editionEcue ? (() => {
          const u = referentiel.unites.find((x) => x.id === editionEcue.uniteId);
          const s = semestresDeUnite(referentiel, u);
          return u ? `UE ${u.code} · ${u.nom}${s.length ? ` · se déroule en ${libelleSemestresUnite(referentiel, u)}` : ""}` : undefined;
        })() : undefined}
      >
        {editionEcue && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Code">
              <input maxLength={30} className={inputClasses} value={editionEcue.code} onChange={(e) => setEditionEcue({ ...editionEcue, code: e.target.value })} placeholder="ECUE511" />
            </FormField>
            <FormField label="Intitulé">
              <input maxLength={120} className={inputClasses} value={editionEcue.nom} onChange={(e) => setEditionEcue({ ...editionEcue, nom: e.target.value })} />
            </FormField>
            {editionEcue.id && (
              <div className="sm:col-span-2">
                <FormField label="UE qui le regroupe">
                  <Select
                    value={editionEcue.uniteId}
                    onChange={(v) => setEditionEcue({ ...editionEcue, uniteId: v })}
                    options={referentiel.unites
                      .map((u) => ({ value: u.id, label: `${libelleSemestresUnite(referentiel, u)} · ${u.code} · ${u.nom}` }))}
                  />
                </FormField>
              </div>
            )}
            <FormField label="Enseignant titulaire">
              <Select value={editionEcue.titulaireId} onChange={(v) => setEditionEcue({ ...editionEcue, titulaireId: v })} options={[{ value: "", label: "Sans titulaire" }, ...enseignants]} />
            </FormField>
            <FormField label="Volume horaire (h)">
              <input type="number" min={1} className={inputClasses} value={editionEcue.volumeHoraire} onChange={(e) => setEditionEcue({ ...editionEcue, volumeHoraire: e.target.value })} />
            </FormField>
            <FormField label="Crédits">
              <input type="number" min={0} step="0.5" className={inputClasses} value={editionEcue.nbCredits} onChange={(e) => setEditionEcue({ ...editionEcue, nbCredits: e.target.value })} />
            </FormField>
            <FormField label="Coefficient">
              <input type="number" min={1} className={inputClasses} value={editionEcue.coef} onChange={(e) => setEditionEcue({ ...editionEcue, coef: e.target.value })} />
            </FormField>
          </div>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setEditionEcue(null)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            disabled={!editionEcue?.code.trim() || !editionEcue?.nom.trim() || !editionEcue?.uniteId || !(Number(editionEcue?.volumeHoraire) > 0) || !(Number(editionEcue?.nbCredits) >= 0) || !(Number(editionEcue?.coef) >= 1)}
            onClick={async () => {
              if (!editionEcue) return;
              const { id, ...reste } = editionEcue;
              const corps = { ...reste, code: reste.code.trim(), nom: reste.nom.trim(), volumeHoraire: Number(reste.volumeHoraire), titulaireId: reste.titulaireId || null, nbCredits: Number(reste.nbCredits), coef: Number(reste.coef) };
              const ok = await executer(() => api(id ? `ues/${id}` : "ues", { methode: id ? "PATCH" : "POST", corps }), id ? "ECUE modifié." : "ECUE créé.");
              if (ok) setEditionEcue(null);
            }}
          >
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={editionContenu !== null} onClose={() => setEditionContenu(null)} title={editionContenu?.id ? "Modifier le contenu notionnel" : "Nouveau contenu notionnel"}>
        {editionContenu && (
          <div className="flex flex-col gap-4">
            <FormField label="Titre">
              <input maxLength={120} className={inputClasses} value={editionContenu.titre} onChange={(e) => setEditionContenu({ ...editionContenu, titre: e.target.value })} placeholder="Les listes chaînées" />
            </FormField>
            <FormField label="Objectif pédagogique">
              <input maxLength={300} className={inputClasses} value={editionContenu.objectifPedagogique} onChange={(e) => setEditionContenu({ ...editionContenu, objectifPedagogique: e.target.value })} placeholder="Savoir parcourir et modifier une liste chaînée" />
            </FormField>
            <FormField label="Sous-contenu de">
              <Select
                value={editionContenu.contenuParentId}
                onChange={(v) => setEditionContenu({ ...editionContenu, contenuParentId: v })}
                options={[
                  { value: "", label: "Aucun (contenu de premier niveau)" },
                  ...contenus
                    .filter((c) => !editionContenu.id || !descendance(contenus, editionContenu.id).has(c.id))
                    .map((c) => ({ value: c.id, label: `${c.numero}. ${c.titre}` })),
                ]}
              />
            </FormField>
          </div>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setEditionContenu(null)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            disabled={!editionContenu?.titre.trim()}
            onClick={async () => {
              if (!editionContenu) return;
              const { id, ...reste } = editionContenu;
              const corps = { ...reste, titre: reste.titre.trim(), objectifPedagogique: reste.objectifPedagogique.trim(), contenuParentId: reste.contenuParentId || null };
              // Un nouveau contenu se range après les contenus de même parent.
              const ordre = id ? undefined : Math.max(0, ...contenus.filter((c) => (c.contenuParentId ?? "") === reste.contenuParentId).map((c) => c.ordre)) + 1;
              const ok = await executer(() => api(id ? `contenus/${id}` : "contenus", { methode: id ? "PATCH" : "POST", corps: { ...corps, ...(ordre !== undefined && { ordre }) } }), id ? "Contenu notionnel modifié." : "Contenu notionnel ajouté.");
              if (ok) setEditionContenu(null);
            }}
          >
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
