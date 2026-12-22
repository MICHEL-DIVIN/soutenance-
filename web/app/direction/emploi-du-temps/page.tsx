"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarPlus, Send, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Alerte, Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { CreneauVue } from "@/lib/api-types";
import { JOURS, type Jour } from "@/lib/domain";
import { chevauche, formatDateCourte, minutes } from "@/lib/dates";
import { cycleDuNiveau, libelleSemestreLmd, numeroSemestreLmd } from "@/lib/lmd";
import { GrilleHoraire, type BlocHoraire, type ColonneHoraire } from "@/components/ui/GrilleHoraire";
import type { TileTone } from "@/components/ui/ToneBadge";
import { attribuerTeintes, styleBlocTeinte } from "@/lib/teintes";

/** Chaque matière a son bloc à peine teinté, bordure fine de la même teinte tout autour (sans collision sur
 * l'ensemble affiché, voir `attribuerTeintes` et `styleBlocTeinte`). Pas de trait coloré sur le bord gauche, jugé
 * trop « IA » à l'essai. Brouillon : bordure en pointillé et bloc légèrement atténué. */
function styleCreneau(c: CreneauVue, teintesParUe: Map<string, TileTone>) {
  return {
    className: `border ${c.statut === "brouillon" ? "border-dashed opacity-80" : ""}`,
    style: styleBlocTeinte(teintesParUe.get(c.ue.code)!),
  };
}

function ajouterHeures(heure: string, h: number): string {
  const total = Math.min(minutes(heure) + h * 60, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

type Formulaire = { id?: string; statut?: string; ueId: string; salleId: string; jour: Jour; heureDebut: string; heureFin: string };

/** Planifier puis publier l'emploi du temps, à partir des affectations actées par. */
export default function PageEmploiDuTempsDirection() {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  const searchParams = useSearchParams();
  const [semestreChoisi, setSemestreChoisi] = useState("");
  const [anneeChoisie, setAnneeChoisie] = useState("");
  const [classeChoisie, setClasseChoisie] = useState(() => searchParams.get("classeId") ?? "");
  const [formulaire, setFormulaire] = useState<Formulaire | null>(null);
  const [publication, setPublication] = useState(false);
  const [erreurFormulaire, setErreurFormulaire] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  // Reprend ?classeId= de l'URL (ex. lien "aller à l'emploi du temps de cette classe" depuis la recherche du
  // Topbar) - ajustement pendant le rendu plutôt que dans un effet, pas de rendu supplémentaire en cascade.
  const paramsActuels = searchParams.toString();
  const [derniersParams, setDerniersParams] = useState(paramsActuels);
  if (paramsActuels !== derniersParams) {
    setDerniersParams(paramsActuels);
    const classeDemandee = searchParams.get("classeId");
    if (classeDemandee) setClasseChoisie(classeDemandee);
  }

  const classeId = classeChoisie || referentiel?.classes[0]?.id || "";
  const classeActuelle = referentiel?.classes.find((c) => c.id === classeId);
  // CIRAS : les licences (L1/L2/L3) partagent un calendrier de semestre, les masters (M1/M2) ont le leur - le
  // sélecteur de semestre n'affiche donc QUE les semestres du cycle de la classe choisie, jamais les deux
  // mélangés (sinon on pourrait publier un créneau de M1 sur les dates du calendrier licence par erreur).
  const cycle = classeActuelle ? cycleDuNiveau(classeActuelle.niveau) : "licence";
  // Par défaut l'année en cours ; en changeant de classe (licence ↔ master), on garde la même période.
  const semestreCourant = referentiel?.semestres.find((s) => s.id === referentiel.semestreCourantId);
  const anneeId = anneeChoisie || semestreCourant?.anneeId || referentiel?.anneeCouranteId || referentiel?.annees[0]?.id || "";
  const semestresDuCycle = (referentiel?.semestres ?? []).filter((s) => s.cycle === cycle && s.anneeId === anneeId).sort((a, b) => a.ordre - b.ordre);
  const ordreVoulu = referentiel?.semestres.find((s) => s.id === semestreChoisi)?.ordre ?? semestreCourant?.ordre;
  const semestreId = (semestresDuCycle.find((s) => s.id === semestreChoisi) ?? semestresDuCycle.find((s) => s.ordre === ordreVoulu) ?? semestresDuCycle[0])?.id ?? "";
  const { donnees: creneaux, recharger } = useDonnees<CreneauVue[]>(semestreId ? `creneaux?semestreId=${semestreId}&perimetre=etablissement` : null);

  // Après un changement d'enseignant, le créneau de l'ancien est borné et un créneau jumeau prend le relais : la
  // grille ne montre que le plus récent (avec « dès le … »), l'historique reste sur les séances.
  const duSemestre = useMemo(() => {
    const liste = creneaux ?? [];
    return liste.filter(
      (c) => !c.valableAu || !liste.some((x) => x.id !== c.id && x.classeId === c.classeId && x.jour === c.jour && x.heureDebut === c.heureDebut && x.ueId === c.ueId && !!x.valableDu && x.valableDu > c.valableAu!)
    );
  }, [creneaux]);
  const deLaClasse = duSemestre.filter((c) => c.classeId === classeId);
  const teintesParUe = attribuerTeintes(deLaClasse.map((c) => c.ue.code));
  const brouillons = duSemestre.filter((c) => c.statut === "brouillon");
  const semestre = referentiel?.semestres.find((s) => s.id === semestreId);
  // S5 pour un L3, S7 pour un M1... : le semestre saisi (« Semestre 1 »/« Semestre 2 », ordre dans son cycle)
  // n'est pas le numéro LMD, qui dépend du niveau de LA CLASSE affichée - voir lib/lmd.ts.
  const semestreLmd = classeActuelle && semestre ? libelleSemestreLmd(classeActuelle.niveau, semestre) : null;
  const numeroLmd = classeActuelle && semestre ? numeroSemestreLmd(classeActuelle.niveau, semestre) : null;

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
      setErreurFormulaire("Cet ECUE doit avoir un enseignant titulaire avant de créer un créneau.");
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
      const r = await api<{ creneauxPublies: number; seancesCreees: number; datesSuspendues: number; horsVolume?: number }>(`semestres/${semestreId}/publication`, { methode: "POST" });
      const horsVolume = r.horsVolume ?? 0;
      notifier(
        `${r.creneauxPublies} créneau(x) publié(s), ${r.seancesCreees} séance(s) générée(s)` +
          (r.datesSuspendues > 0 ? `, ${r.datesSuspendues} non générée(s) - congé(s)/session(s) d'examens du calendrier académique` : "") +
          (horsVolume > 0 ? `, ${horsVolume} non générée(s) car le volume horaire de l'ECUE est atteint` : "") +
          ".",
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
        description="Les créneaux sont saisis au brouillon, invisibles des étudiants et des enseignants, puis publiés en une fois : la publication génère les séances de chaque semaine du semestre."
        actions={
          <>
            <Bouton variante="secondaire" icone={<CalendarPlus size={15} />} onClick={() => setFormulaire({ ueId: "", salleId: referentiel.salles[0]?.id ?? "", jour: "lundi", heureDebut: "08:00", heureFin: "10:00" })}>
              Nouveau créneau
            </Bouton>
            <Bouton icone={<Send size={15} />} disabled={brouillons.length === 0} onClick={() => setPublication(true)}>
              Publier ({brouillons.length})
            </Bouton>
          </>
        }
      />
      <section aria-label="Filtres de l’emploi du temps" className="mb-3 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-auto">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#697789]">Année</span>
            <Select className="w-full sm:w-[220px]" variant="pill" value={anneeId} onChange={setAnneeChoisie} options={referentiel.annees.map((a) => ({ value: a.id, label: a.libelle + (a.id === referentiel.anneeCouranteId ? " (en cours)" : "") }))} />
          </div>
          <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-auto">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#697789]">Semestre · {cycle === "licence" ? "calendrier licences" : "calendrier masters"}</span>
            <Select className="w-full sm:w-[265px]" variant="pill" value={semestreId} onChange={setSemestreChoisi} options={semestresDuCycle.map((s) => ({ value: s.id, label: `${(classeActuelle && libelleSemestreLmd(classeActuelle.niveau, s)) || s.libelle} (${formatDateCourte(s.dateDebut)} → ${formatDateCourte(s.dateFin)})` }))} />
          </div>
          <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-auto">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#697789]">Classe</span>
            <Select className="w-full sm:w-[230px]" variant="pill" value={classeId} onChange={setClasseChoisie} options={referentiel.classes.map((c) => ({ value: c.id, label: c.nom }))} />
            {semestreLmd && (
              <span className="text-[11px] text-ink-muted">
                Semestre LMD : <span className="font-semibold text-accent">{semestreLmd}</span>
              </span>
            )}
          </div>
        </div>
        <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2 pb-2 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-dashed border-ink-muted align-middle" /> Brouillon</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-ink-muted align-middle" /> Publié</span>
          <span className="text-ink-muted/70">· couleur = matière</span>
          <span className="hidden text-ink-muted/70 sm:inline">· clique une case vide pour créer un créneau</span>
        </span>
      </section>

      {!semestreId ? (
        <Alerte ton="warning">Aucun semestre {cycle === "licence" ? "de licence" : "de master"} n&apos;est ouvert pour cette année : créez-le dans le calendrier académique.</Alerte>
      ) : !creneaux ? (
        <Chargement />
      ) : (
        <GrilleHoraire
          colonnes={JOURS.map((jour): ColonneHoraire => ({ cle: jour, libelle: jour.slice(0, 3) }))}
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
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-[11px] font-semibold leading-tight text-ink">{c.ue.nom}</p>
                    {c.statut === "brouillon" && <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wide text-warning">Brouillon</span>}
                  </div>
                  <p className="tabular truncate text-[10px] leading-tight text-ink-muted">{c.heureDebut}–{c.heureFin}</p>
                  <p className="truncate text-[10px] leading-tight text-ink-muted">{c.enseignant.nom} · {c.salle.nom}</p>
                  {(c.valableDu || c.valableAu) && (
                    <p className="truncate text-[10px] font-medium leading-tight text-warning">
                      {c.valableDu ? `Dès le ${formatDateCourte(c.valableDu)}` : ""}
                      {c.valableDu && c.valableAu ? " · " : ""}
                      {c.valableAu ? `Jusqu'au ${formatDateCourte(c.valableAu)}` : ""}
                    </p>
                  )}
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
        title={formulaire?.id ? "Modifier le créneau" : "Nouveau créneau"}
        description={`${referentiel.classes.find((c) => c.id === classeId)?.nom} · ${semestre?.libelle}${formulaire?.statut === "publie" ? " · créneau publié : seules les séances à venir seront régénérées" : ""}`}
      >
        {formulaire && (
          <div className="flex flex-col gap-4">
            {erreurFormulaire && <Alerte>{erreurFormulaire}</Alerte>}
            <FormField label="ECUE">
              <Select
                value={formulaire.ueId}
                disabled={Boolean(formulaire.id)}
                onChange={(v) => setFormulaire({ ...formulaire, ueId: v })}
                options={referentiel.ues
                  // Seules les UE du semestre de la classe (S5 pour un L3 au 1er semestre), puis celles encore à classer.
                  .filter((u) => u.id === formulaire.ueId || !u.semestreLmd || numeroLmd === null || u.semestreLmd === numeroLmd)
                  .sort((a, b) => Number(!a.semestreLmd) - Number(!b.semestreLmd) || a.nom.localeCompare(b.nom))
                  .map((u) => ({
                    value: u.id,
                    label: `${u.semestreLmd ? `S${u.semestreLmd} · ` : ""}${u.nom}${u.semestreLmd ? "" : " (à classer)"}${u.titulaireId ? "" : " - sans titulaire"}`,
                    disabled: !u.titulaireId,
                  }))}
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
