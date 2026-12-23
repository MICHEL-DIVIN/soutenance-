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
import { libelleNumero, semestreAnneeDe, semestreDeEcue, semestresDates, semestresDeClasse, uniteDe } from "@/lib/lmd";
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

/** Pas de salle : toutes les séances d'une classe ont lieu dans la salle de la classe. */
type Formulaire = { id?: string; statut?: string; ueId: string; jour: Jour; heureDebut: string; heureFin: string };

/** Planifier puis publier l'emploi du temps. Le semestre d'un créneau se lit dans l'UE de son ECUE ; publier un
 * semestre de l'année génère les séances de tous ses créneaux, entre les dates de ce semestre. */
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
  const anneeId = anneeChoisie || referentiel?.anneeCouranteId || referentiel?.annees[0]?.id || "";
  // Les deux semestres du parcours de la classe à son niveau (S5 et S6 pour une Licence 3). Par défaut, celui qui
  // est en cours.
  const semestresClasse = referentiel ? semestresDeClasse(referentiel, classeActuelle) : [];
  // La classe ouverte pour l'année affichée (classes_annees) : sa salle, et c'est elle qui reçoit les créneaux.
  const classeAnnee = referentiel?.classesAnnees.find((ca) => ca.classeId === classeId && ca.anneeId === anneeId);
  const salleClasse = classeAnnee?.salleId ? referentiel?.salles.find((s) => s.id === classeAnnee.salleId) : undefined;
  const aujourdhui = referentiel?.aujourdhui ?? "";
  const enCoursId = referentiel
    ? semestresClasse.find((s) => {
        const d = semestreAnneeDe(referentiel, anneeId, s.id);
        return d && d.dateDebut <= aujourdhui && aujourdhui <= d.dateFin;
      })?.id
    : undefined;
  const semestreId = (semestresClasse.find((s) => s.id === semestreChoisi) ?? semestresClasse.find((s) => s.id === enCoursId) ?? semestresClasse[0])?.id ?? "";
  const semestre = referentiel?.semestres.find((s) => s.id === semestreId);
  // Le semestre de l'année (avec ses dates) : c'est lui qui se publie.
  const semestreAnnee = referentiel && semestreId ? semestreAnneeDe(referentiel, anneeId, semestreId) : undefined;
  const { donnees: creneaux, recharger } = useDonnees<CreneauVue[]>(anneeId ? `creneaux?anneeId=${anneeId}&perimetre=etablissement` : null);

  // Créneaux de l'année (lue dans l'UE de leur ECUE). Après un changement d'enseignant, le créneau de l'ancien est
  // borné et un créneau jumeau prend le relais : la grille ne montre que le plus récent (avec « dès le … »).
  const deLAnnee = useMemo(() => {
    if (!referentiel) return [];
    const liste = (creneaux ?? []).filter((c) => c.anneeId === anneeId);
    return liste.filter(
      (c) => !c.valableAu || !liste.some((x) => x.id !== c.id && x.classeId === c.classeId && x.jour === c.jour && x.heureDebut === c.heureDebut && x.ueId === c.ueId && !!x.valableDu && x.valableDu > c.valableAu!)
    );
  }, [creneaux, referentiel, anneeId]);
  // Semestres d'un créneau : ceux de l'UE de son ECUE au niveau de sa classe (une UE peut en couvrir plusieurs).
  const semestresDuCreneau = (c: CreneauVue): string[] => {
    if (c.semestreIds?.length) return c.semestreIds;
    if (c.semestreId) return [c.semestreId];
    const premier = referentiel ? semestreDeEcue(referentiel, referentiel.ues.find((u) => u.id === c.ueId))?.id : undefined;
    return premier ? [premier] : [];
  };
  const duSemestre = deLAnnee.filter((c) => semestresDuCreneau(c).includes(semestreId));
  // Chevauchements possibles avec tous les semestres de l'année dont les dates recoupent celles du semestre affiché
  // (S1, S3 et S5 tournent en même temps) : un enseignant ou une salle ne se dédouble pas.
  const simultanes =
    referentiel && semestreAnnee
      ? new Set(semestresDates(referentiel, anneeId).filter((s) => s.dateDebut <= semestreAnnee.dateFin && semestreAnnee.dateDebut <= s.dateFin).map((s) => s.semestreId))
      : new Set<string>([semestreId]);
  const enMemeTemps = deLAnnee.filter((c) => semestresDuCreneau(c).some((id) => simultanes.has(id)));
  const deLaClasse = duSemestre.filter((c) => c.classeId === classeId);
  const teintesParUe = attribuerTeintes(deLaClasse.map((c) => c.ue.code));
  const brouillons = duSemestre.filter((c) => c.statut === "brouillon");
  const libelleSemestre = semestre ? libelleNumero(semestre.numero) : "";

  if (!referentiel) return <Chargement />;

  const ue = referentiel.ues.find((u) => u.id === formulaire?.ueId);
  // ECUE proposés : ceux des UE ouvertes pour l'année, du semestre affiché, communes à la filière ou du parcours de la classe (RG3).
  const ecuesProposes = referentiel.ues
    .filter((u) => {
      if (u.id === formulaire?.ueId) return true;
      const unite = uniteDe(referentiel, u);
      return !!unite && unite.anneeIds.includes(anneeId) && unite.semestreId === semestreId && (unite.parcoursId === null || unite.parcoursId === classeActuelle?.parcoursId);
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const titulaire = referentiel.enseignants.find((e) => e.id === ue?.titulaireId);
  const occupationsTitulaire = formulaire
    ? enMemeTemps.filter((c) => c.enseignantId === titulaire?.id && c.jour === formulaire.jour && c.id !== formulaire.id)
    : [];
  const conflitLocal =
    formulaire &&
    enMemeTemps.find(
      (c) =>
        c.id !== formulaire.id &&
        c.jour === formulaire.jour &&
        chevauche(c.heureDebut, c.heureFin, formulaire.heureDebut, formulaire.heureFin) &&
        (c.enseignantId === titulaire?.id || (!!classeAnnee?.salleId && c.salleId === classeAnnee.salleId) || c.classeId === classeId)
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
      await api(id ? `creneaux/${id}` : "creneaux", { methode: id ? "PATCH" : "POST", corps: { ...corps, enseignantId: enseignant.id, ...(classeAnnee ? { classeAnneeId: classeAnnee.id } : { classeId, anneeId }) } });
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
    if (!semestreAnnee) return;
    setEnCours(true);
    try {
      const r = await api<{ creneauxPublies: number; seancesCreees: number; horsVolume?: number }>(`semestres-annees/${semestreAnnee.id}/publication`, { methode: "POST" });
      const horsVolume = r.horsVolume ?? 0;
      notifier(
        `${r.creneauxPublies} créneau(x) publié(s), ${r.seancesCreees} séance(s) générée(s)` +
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
            <Bouton variante="secondaire" icone={<CalendarPlus size={15} />} onClick={() => setFormulaire({ ueId: "", jour: "lundi", heureDebut: "08:00", heureFin: "10:00" })}>
              Nouveau créneau
            </Bouton>
            <Bouton icone={<Send size={15} />} disabled={brouillons.length === 0 || !semestreAnnee} onClick={() => setPublication(true)}>
              Publier {libelleSemestre} ({brouillons.length})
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
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#697789]">Classe</span>
            <Select className="w-full sm:w-[230px]" variant="pill" value={classeId} onChange={setClasseChoisie} options={[...referentiel.classes].sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map((c) => ({ value: c.id, label: c.nom }))} />
          </div>
          <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-auto">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#697789]">Semestre</span>
            <Select
              className="w-full sm:w-[265px]"
              variant="pill"
              value={semestreId}
              onChange={setSemestreChoisi}
              options={semestresClasse.map((s) => {
                const d = semestreAnneeDe(referentiel, anneeId, s.id);
                return { value: s.id, label: `${libelleNumero(s.numero)} ${d ? `(${formatDateCourte(d.dateDebut)} → ${formatDateCourte(d.dateFin)})` : "(dates à saisir)"}` };
              })}
            />
          </div>
        </div>
        <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2 pb-2 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-dashed border-ink-muted align-middle" /> Brouillon</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-ink-muted align-middle" /> Publié</span>
          <span className="text-ink-muted/70">· couleur = matière</span>
          <span className="hidden text-ink-muted/70 sm:inline">· clique une case vide pour créer un créneau</span>
        </span>
      </section>

      {semestreId && !semestreAnnee && (
        <div className="mb-3">
          <Alerte ton="warning">{libelleSemestre} n&apos;a pas encore de dates pour cette année : saisissez-les dans le calendrier académique avant de publier.</Alerte>
        </div>
      )}
      {!semestreId ? (
        <Alerte ton="warning">Choisissez une classe : ses semestres sont ceux de son niveau.</Alerte>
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
              titre: `${c.ue.nom} · ${c.heureDebut}–${c.heureFin} · ${c.enseignant.nom} · ${c.salle?.nom ?? "salle à définir"} · ${c.statut === "brouillon" ? "Brouillon" : "Publié"}`,
              className,
              style,
              onClick: () => {
                setErreurFormulaire(null);
                setFormulaire({ id: c.id, statut: c.statut, ueId: c.ueId, jour: c.jour, heureDebut: c.heureDebut, heureFin: c.heureFin });
              },
              contenu: (
                <>
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-[11px] font-semibold leading-tight text-ink">{c.ue.nom}</p>
                    {c.statut === "brouillon" && <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wide text-warning">Brouillon</span>}
                  </div>
                  <p className="tabular truncate text-[10px] leading-tight text-ink-muted">{c.heureDebut}–{c.heureFin}</p>
                  <p className="truncate text-[10px] leading-tight text-ink-muted">{c.enseignant.nom} · {c.salle?.nom ?? "Salle à définir"}</p>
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
            setFormulaire({ ueId: "", jour: jour as Jour, heureDebut: heure, heureFin: ajouterHeures(heure, 2) });
          }}
        />
      )}
      <Modal
        open={formulaire !== null}
        onClose={() => setFormulaire(null)}
        title={formulaire?.id ? "Modifier le créneau" : "Nouveau créneau"}
        description={`${classeActuelle?.nom ?? ""} · ${libelleSemestre}${formulaire?.statut === "publie" ? " · créneau publié : seules les séances à venir seront régénérées" : ""}`}
      >
        {formulaire && (
          <div className="flex flex-col gap-4">
            {erreurFormulaire && <Alerte>{erreurFormulaire}</Alerte>}
            <FormField label="ECUE">
              <Select
                value={formulaire.ueId}
                disabled={Boolean(formulaire.id)}
                onChange={(v) => setFormulaire({ ...formulaire, ueId: v })}
                placeholder="Choisir l'ECUE"
                options={ecuesProposes.map((u) => ({
                  value: u.id,
                  label: `${u.code} · ${u.nom}${u.titulaireId ? "" : " (sans titulaire)"}`,
                  disabled: !u.titulaireId,
                }))}
              />
            </FormField>
            {ecuesProposes.length === 0 && (
              <p className="-mt-2 text-xs text-warning">
                Aucun ECUE pour ce parcours en {libelleSemestre} cette année : créez d&apos;abord l&apos;UE et ses ECUE dans « UE et ECUE ».
              </p>
            )}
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
            <p className="-mt-1 text-xs text-ink-muted">
              Salle de la classe : <span className="font-medium text-ink">{salleClasse ? `${salleClasse.nom} (${salleClasse.capacite} places)` : classeAnnee ? "non attribuée (classe itinérante)" : "classe non ouverte pour cette année"}</span>
            </p>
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

      <Modal open={publication} onClose={() => setPublication(false)} title={`Publier ${libelleSemestre} ?`}>
        <p className="text-sm text-ink">
          {brouillons.length} créneau(x) au brouillon de {libelleSemestre} de ce parcours, toutes classes confondues, deviendront visibles des étudiants et des enseignants. Les séances seront générées pour
          chaque semaine{semestreAnnee ? `, du ${formatDateCourte(semestreAnnee.dateDebut)} au ${formatDateCourte(semestreAnnee.dateFin)}` : ""}.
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
