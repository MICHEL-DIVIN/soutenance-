"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, FileUp, FilterX, GraduationCap, Plus, Trash2, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatutSms } from "@/components/auth/StatutSms";
import { ImportInscriptions } from "@/components/dossier/ImportInscriptions";
import { Alerte, BadgeCompte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { EtudiantVue, ReponseSms } from "@/lib/api-types";
import { LIBELLE_INSCRIPTION, type StatutInscription } from "@/lib/domain";
import { BarreFiltres, LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ChampRecherche } from "@/components/ui/ChampRecherche";
import { AUCUNE_CLASSE, ChampsFiltreClasses, classesFiltrees, correspond, type FiltreClasses } from "@/components/ui/FiltreClasses";
import { ErreurChargement } from "@/components/ui/EcranErreur";
import { MESSAGE_FORMAT_TELEPHONE, MOTIF_TELEPHONE } from "@/lib/telephone";

type ParentSaisi = { nom: string; prenom: string; contact: string; lienFiliation: string };
const PARENT_VIDE: ParentSaisi = { nom: "", prenom: "", contact: "", lienFiliation: "Mère" };

function ModalInscription({ ouvert, onFermer, onInscrit }: { ouvert: boolean; onFermer: () => void; onInscrit: () => void }) {
  const { referentiel } = useReferentiel();
  const notifier = useToast();
  const [form, setForm] = useState({ nom: "", prenom: "", matricule: "", dateNaissance: "", contact: "", classeId: "", dateInscription: "" });
  const [parents, setParents] = useState<ParentSaisi[]>([{ ...PARENT_VIDE }]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [resultat, setResultat] = useState<{ etudiant: EtudiantVue } & ReponseSms>();

  const fermer = () => {
    setForm({ nom: "", prenom: "", matricule: "", dateNaissance: "", contact: "", classeId: "", dateInscription: "" });
    setParents([{ ...PARENT_VIDE }]);
    setResultat(undefined);
    setErreur(null);
    onFermer();
  };

  // Sur téléphone, le bouton « Inscrire » est en bas de la fenêtre et l'alerte en haut : on la ramène à l'écran.
  const alerte = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (erreur) alerte.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [erreur]);

  const soumettre = async () => {
    const manquants = [
      !form.nom.trim() && "le nom",
      !form.prenom.trim() && "le prénom",
      !form.dateNaissance && "la date de naissance",
      !form.classeId && "la classe",
      !form.matricule.trim() && "le matricule de la liste",
    ].filter(Boolean);
    if (manquants.length) {
      setErreur(`Renseignez ${manquants.join(", ")}.`);
      return;
    }
    setErreur(null);
    setEnCours(true);
    try {
      const r = await api<{ etudiant: EtudiantVue } & ReponseSms>("etudiants", {
        methode: "POST",
        corps: {
          ...form,
          matricule: form.matricule.trim() || undefined,
          contact: form.contact.trim() || undefined,
          dateInscription: form.dateInscription || referentiel?.aujourdhui,
          parents: parents.filter((p) => p.nom || p.contact),
        },
      });
      setResultat(r);
      notifier(`${r.etudiant.prenom} ${r.etudiant.nom} inscrit(e) - matricule ${r.etudiant.matricule}.`);
      onInscrit();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const champ = (cle: keyof typeof form) => ({ value: form[cle], onChange: (e: { target: { value: string } }) => setForm({ ...form, [cle]: e.target.value }) });

  return (
    <Modal
      open={ouvert}
      onClose={fermer}
      title="Inscrire un étudiant"
      description="Pour une inscription tardive ou isolée - la liste de la secrétaire s'importe en une fois. Le matricule de la liste de la Scolarité est obligatoire (l'application n'en attribue pas) ; le compte est ouvert en attente d'activation."
    >
      {resultat ? (
        <div className="flex flex-col gap-4">
          <Alerte ton="success">
            Matricule : <span className="font-mono">{resultat.etudiant.matricule}</span>. L&apos;étudiant activera lui-même son compte depuis l&apos;application mobile.
          </Alerte>
          <StatutSms sms={resultat.sms} />
          <ModalFooter>
            <Bouton onClick={fermer}>Terminer</Bouton>
          </ModalFooter>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {erreur && (
            <div ref={alerte} role="alert">
              <Alerte>{erreur}</Alerte>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nom">
              <input maxLength={120} className={inputClasses} {...champ("nom")} />
            </FormField>
            <FormField label="Prénom">
              <input maxLength={120} className={inputClasses} {...champ("prenom")} />
            </FormField>
            <FormField label="Matricule de la liste">
              <input maxLength={32} className={`${inputClasses} font-mono uppercase`} placeholder="LIC-INFO1A-AP-01-26" autoCapitalize="characters" spellCheck={false} {...champ("matricule")} />
            </FormField>
            <FormField label="Date de naissance">
              <input type="date" className={inputClasses} {...champ("dateNaissance")} />
            </FormField>
            <FormField label="Téléphone de l'étudiant (facultatif)">
              <input maxLength={30} className={inputClasses} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} {...champ("contact")} />
            </FormField>
            <FormField label={`Classe (${referentiel?.annees.find((a) => a.id === referentiel.anneeCouranteId)?.libelle ?? "année en cours"})`}>
              <Select value={form.classeId} onChange={(v) => setForm({ ...form, classeId: v })} options={(referentiel?.classes ?? []).map((c) => ({ value: c.id, label: c.nom }))} />
            </FormField>
            <FormField label="Date d'inscription">
              <input type="date" className={inputClasses} value={form.dateInscription || referentiel?.aujourdhui || ""} onChange={(e) => setForm({ ...form, dateInscription: e.target.value })} />
            </FormField>
          </div>
          <div className="flex items-center justify-between border-t border-line pt-4">
            <p className="text-sm font-semibold text-ink">Parents à notifier</p>
            <Bouton taille="sm" variante="fantome" icone={<Plus size={13} />} onClick={() => setParents([...parents, { ...PARENT_VIDE }])}>
              Ajouter
            </Bouton>
          </div>
          {parents.map((p, i) => (
            <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_110px_auto]">
              {(["nom", "prenom", "contact"] as const).map((cle) => (
                <FormField key={cle} label={cle === "contact" ? "Téléphone" : cle === "nom" ? "Nom" : "Prénom"}>
                  <input maxLength={cle === "contact" ? 30 : 120} className={inputClasses} value={p[cle]} onChange={(e) => setParents(parents.map((x, j) => (j === i ? { ...x, [cle]: e.target.value } : x)))} />
                </FormField>
              ))}
              <FormField label="Lien">
                <Select value={p.lienFiliation} onChange={(v) => setParents(parents.map((x, j) => (j === i ? { ...x, lienFiliation: v } : x)))} options={["Mère", "Père", "Tuteur"].map((l) => ({ value: l, label: l }))} />
              </FormField>
              <button type="button" aria-label="Retirer ce parent" onClick={() => setParents(parents.filter((_, j) => j !== i))} className="mb-1 flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <ModalFooter>
            <Bouton variante="secondaire" onClick={fermer}>
              Annuler
            </Bouton>
            <Bouton icone={<UserPlus size={15} />} chargement={enCours} onClick={soumettre}>
              Inscrire
            </Bouton>
          </ModalFooter>
        </div>
      )}
    </Modal>
  );
}

type Filtres = { q: string; classe: FiltreClasses; inscription: string; compte: string; telephone: string };
const AUCUN_FILTRE: Filtres = { q: "", classe: AUCUNE_CLASSE, inscription: "", compte: "", telephone: "" };

export default function PageInscriptions() {
  const { referentiel } = useReferentiel();
  const searchParams = useSearchParams();
  const [filtres, setFiltres] = useState<Filtres>(() => ({ ...AUCUN_FILTRE, classe: { ...AUCUNE_CLASSE, classeId: searchParams.get("classeId") ?? "" } }));
  const [ouvert, setOuvert] = useState(false);
  const [importOuvert, setImportOuvert] = useState(false);
  // Liste complète chargée une fois, filtrée ici : pas d'appel à l'API à chaque frappe.
  const { donnees, erreur, nature, recharger } = useDonnees<EtudiantVue[]>("etudiants");

  // Resynchronise depuis l'URL quand elle change (navigation via un lien avec classeId) - ajustement pendant
  // le rendu plutôt que dans un effet, pas de rendu supplémentaire en cascade.
  const paramsActuels = searchParams.toString();
  const [derniersParams, setDerniersParams] = useState(paramsActuels);
  if (paramsActuels !== derniersParams) {
    setDerniersParams(paramsActuels);
    setFiltres((f) => ({ ...f, classe: { ...AUCUNE_CLASSE, classeId: searchParams.get("classeId") ?? "" } }));
  }

  const changer = (cle: Exclude<keyof Filtres, "classe">) => (valeur: string) => setFiltres((f) => ({ ...f, [cle]: valeur }));
  const { retientId, actif: filtreDeClasse } = classesFiltrees(referentiel, filtres.classe);
  const visibles = (donnees ?? []).filter((e) => {
    const parents = e.parents.flatMap((p) => [`${p.prenom} ${p.nom}`, p.contact]);
    if (!correspond(filtres.q, e.nom, e.prenom, `${e.prenom} ${e.nom}`, `${e.nom} ${e.prenom}`, e.matricule, e.contact, ...parents)) return false;
    if (!retientId(e.inscription?.classeId)) return false;
    if (filtres.inscription === "aucune" ? e.inscription : filtres.inscription && e.inscription?.statut !== filtres.inscription) return false;
    if (filtres.compte && e.statutCompte !== filtres.compte) return false;
    if (filtres.telephone === "renseigne" && !e.contact) return false;
    if (filtres.telephone === "a-completer" && e.contact) return false;
    return true;
  });
  const filtresActifs = Boolean(filtres.q || filtreDeClasse || filtres.inscription || filtres.compte || filtres.telephone);

  return (
    <div>
      <PageHeader
        titre="Inscriptions"
        cas="CU15"
        description="La liste des inscriptions tenue par la secrétaire s'importe ici ; chaque dossier réunit l'inscription annuelle, les parents, l'historique et l'assiduité."
        actions={
          <div className="flex flex-wrap gap-2">
            <Bouton variante="secondaire" icone={<UserPlus size={15} />} onClick={() => setOuvert(true)}>
              Inscrire un étudiant
            </Bouton>
            <Bouton icone={<FileUp size={15} />} onClick={() => setImportOuvert(true)}>
              Importer la liste
            </Bouton>
          </div>
        }
      />
      <BarreFiltres>
        <div className="w-full min-w-[220px] flex-1 sm:max-w-xs">
          <LibelleFiltre>Recherche</LibelleFiltre>
          <ChampRecherche label="Rechercher un étudiant par nom, matricule, téléphone ou parent" placeholder="Nom, matricule, parent…" value={filtres.q} onChange={changer("q")} />
        </div>
        <ChampsFiltreClasses referentiel={referentiel} valeur={filtres.classe} onChange={(classe) => setFiltres((f) => ({ ...f, classe }))} />
        <div className="w-full min-w-[160px] sm:w-auto">
          <LibelleFiltre>Inscription</LibelleFiltre>
          <Select
            className="w-full"
            variant="pill"
            value={filtres.inscription}
            onChange={changer("inscription")}
            options={[{ value: "", label: "Toutes" }, ...(Object.keys(LIBELLE_INSCRIPTION) as StatutInscription[]).map((s) => ({ value: s, label: LIBELLE_INSCRIPTION[s] })), { value: "aucune", label: "Non inscrit cette année" }]}
          />
        </div>
        <div className="w-full min-w-[170px] sm:w-auto">
          <LibelleFiltre>Compte</LibelleFiltre>
          <Select
            className="w-full"
            variant="pill"
            value={filtres.compte}
            onChange={changer("compte")}
            options={[
              { value: "", label: "Tous" },
              { value: "actif", label: "Actif" },
              { value: "en_attente_activation", label: "En attente d'activation" },
              { value: "suspendu", label: "Suspendu" },
            ]}
          />
        </div>
        <div className="w-full min-w-[160px] sm:w-auto">
          <LibelleFiltre>Téléphone</LibelleFiltre>
          <Select
            className="w-full"
            variant="pill"
            value={filtres.telephone}
            onChange={changer("telephone")}
            options={[
              { value: "", label: "Tous" },
              { value: "renseigne", label: "Renseigné" },
              { value: "a-completer", label: "À compléter" },
            ]}
          />
        </div>
        {filtresActifs && (
          <Bouton variante="fantome" taille="sm" icone={<FilterX size={14} />} onClick={() => setFiltres(AUCUN_FILTRE)}>
            Réinitialiser
          </Bouton>
        )}
      </BarreFiltres>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={donnees !== null} onReessayer={recharger} accueil="/scolarite" />
      {!donnees && !erreur && <Chargement />}
      {donnees && (
        <p className="mb-3 text-sm text-ink-muted">
          {visibles.length} étudiant{visibles.length > 1 ? "s" : ""}
          {filtresActifs && ` sur ${donnees.length}`}
        </p>
      )}
      {donnees && visibles.length === 0 && <EtatVide icone={<GraduationCap size={20} />} titre="Aucun étudiant trouvé" />}
      {donnees && visibles.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="data-table table-cartes w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-5 py-3 font-medium">Étudiant</th>
                <th className="px-3 py-3 font-medium">Classe</th>
                <th className="px-3 py-3 font-medium">Inscription</th>
                <th className="px-3 py-3 font-medium">Compte</th>
                <th className="px-3 py-3 font-medium">Parents</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visibles.map((e) => (
                <tr key={e.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-3">
                    <Link href={`/scolarite/etudiants/${e.id}`} className="font-medium text-ink hover:text-accent">
                      {e.nom} {e.prenom}
                    </Link>
                    <p className="font-mono text-[11px] text-ink-muted">
                      {e.matricule}
                      {!e.contact && <span className="font-sans text-warning"> · téléphone à compléter</span>}
                    </p>
                  </td>
                  <td data-label="Classe" className="px-3 py-3 text-ink">{e.inscription?.classe ?? "-"}</td>
                  <td data-label="Inscription" className="px-3 py-3">{e.inscription ? <Badge tone={e.inscription.statut === "actif" ? "success" : "warning"}>{LIBELLE_INSCRIPTION[e.inscription.statut]}</Badge> : "-"}</td>
                  <td data-label="Compte" className="px-3 py-3">
                    <BadgeCompte statut={e.statutCompte} />
                  </td>
                  <td data-label="Parents" className="px-3 py-3 text-ink-muted">{e.parents.map((p) => `${p.prenom} ${p.nom} (${p.lienFiliation})`).join(", ") || "-"}</td>
                  <td className="cellule-ordi px-3 py-3 text-right">
                    <Link href={`/scolarite/etudiants/${e.id}`} aria-label="Ouvrir le dossier" className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink">
                      <ChevronRight size={16} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <ModalInscription ouvert={ouvert} onFermer={() => setOuvert(false)} onInscrit={() => void recharger()} />
      <ImportInscriptions ouvert={importOuvert} onFermer={() => setImportOuvert(false)} onImporte={() => void recharger()} />
    </div>
  );
}
