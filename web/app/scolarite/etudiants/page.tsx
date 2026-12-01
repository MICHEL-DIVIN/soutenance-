"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, FileUp, GraduationCap, Plus, Trash2, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatutSms } from "@/components/auth/StatutSms";
import { ImportInscriptions } from "@/components/dossier/ImportInscriptions";
import { Alerte, BadgeCompte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { EtudiantVue, ReponseSms } from "@/lib/api-types";
import { LIBELLE_INSCRIPTION } from "@/lib/domain";
import { BarreFiltres, LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ChampRecherche } from "@/components/ui/ChampRecherche";

type ParentSaisi = { nom: string; prenom: string; contact: string; lienFiliation: string };
const PARENT_VIDE: ParentSaisi = { nom: "", prenom: "", contact: "", lienFiliation: "Mère" };

function ModalInscription({ ouvert, onFermer, onInscrit }: { ouvert: boolean; onFermer: () => void; onInscrit: () => void }) {
  const { referentiel } = useReferentiel();
  const notifier = useToast();
  const [form, setForm] = useState({ nom: "", prenom: "", dateNaissance: "", contact: "", classeId: "", dateInscription: "" });
  const [parents, setParents] = useState<ParentSaisi[]>([{ ...PARENT_VIDE }]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [resultat, setResultat] = useState<{ etudiant: EtudiantVue } & ReponseSms>();

  const fermer = () => {
    setForm({ nom: "", prenom: "", dateNaissance: "", contact: "", classeId: "", dateInscription: "" });
    setParents([{ ...PARENT_VIDE }]);
    setResultat(undefined);
    setErreur(null);
    onFermer();
  };

  const soumettre = async () => {
    setErreur(null);
    setEnCours(true);
    try {
      const r = await api<{ etudiant: EtudiantVue } & ReponseSms>("etudiants", {
        methode: "POST",
        corps: {
          ...form,
          contact: form.contact.trim() || undefined,
          dateInscription: form.dateInscription || referentiel?.aujourdhui,
          parents: parents.filter((p) => p.nom || p.contact),
        },
      });
      setResultat(r);
      notifier(`${r.etudiant.prenom} ${r.etudiant.nom} inscrit(e) — matricule ${r.etudiant.matricule}.`);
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
      width="max-w-2xl"
      title="Inscrire un étudiant"
      description="Pour une inscription tardive ou isolée — la liste de la secrétaire s'importe en une fois. Un matricule unique est attribué et le compte est ouvert en attente d'activation."
    >
      {resultat ? (
        <div className="flex flex-col gap-4">
          <Alerte ton="success">
            Matricule attribué : <span className="font-mono">{resultat.etudiant.matricule}</span>. L&apos;étudiant activera lui-même son compte depuis l&apos;application mobile.
          </Alerte>
          <StatutSms sms={resultat.sms} />
          <ModalFooter>
            <Bouton onClick={fermer}>Terminer</Bouton>
          </ModalFooter>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {erreur && <Alerte>{erreur}</Alerte>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nom">
              <input className={inputClasses} {...champ("nom")} />
            </FormField>
            <FormField label="Prénom">
              <input className={inputClasses} {...champ("prenom")} />
            </FormField>
            <FormField label="Date de naissance">
              <input type="date" className={inputClasses} {...champ("dateNaissance")} />
            </FormField>
            <FormField label="Téléphone de l'étudiant (facultatif)">
              <input className={inputClasses} placeholder="+242 06 …" inputMode="tel" {...champ("contact")} />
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
                  <input className={inputClasses} value={p[cle]} onChange={(e) => setParents(parents.map((x, j) => (j === i ? { ...x, [cle]: e.target.value } : x)))} />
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

export default function PageInscriptions() {
  const { referentiel } = useReferentiel();
  const searchParams = useSearchParams();
  const [q, setQ] = useState("");
  const [classeId, setClasseId] = useState(() => searchParams.get("classeId") ?? "");
  const [ouvert, setOuvert] = useState(false);
  const [importOuvert, setImportOuvert] = useState(false);
  const query = new URLSearchParams({ ...(q && { q }), ...(classeId && { classeId }) });
  const { donnees, erreur, recharger } = useDonnees<EtudiantVue[]>(`etudiants?${query}`);

  // Resynchronise depuis l'URL quand elle change (navigation via un lien avec classeId) — ajustement pendant
  // le rendu plutôt que dans un effet, pas de rendu supplémentaire en cascade.
  const paramsActuels = searchParams.toString();
  const [derniersParams, setDerniersParams] = useState(paramsActuels);
  if (paramsActuels !== derniersParams) {
    setDerniersParams(paramsActuels);
    setClasseId(searchParams.get("classeId") ?? "");
  }

  return (
    <div>
      <PageHeader
        titre="Inscriptions"
        cas="CU9 · CU31"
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
        <div className="w-full min-w-[220px] flex-1 sm:max-w-sm"><LibelleFiltre>Recherche</LibelleFiltre><ChampRecherche label="Rechercher un étudiant par nom ou matricule" placeholder="Nom ou matricule" value={q} onChange={setQ} /></div>
        <div className="w-full min-w-[190px] sm:w-auto"><LibelleFiltre>Classe</LibelleFiltre><Select className="w-full" variant="pill" value={classeId} onChange={setClasseId} options={[{ value: "", label: "Toutes les classes" }, ...(referentiel?.classes ?? []).map((c) => ({ value: c.id, label: c.nom }))]} /></div>
      </BarreFiltres>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.length === 0 && <EtatVide icone={<GraduationCap size={20} />} titre="Aucun étudiant trouvé" />}
      {donnees && donnees.length > 0 && (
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
              {donnees.map((e) => (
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
                  <td data-label="Classe" className="px-3 py-3 text-ink">{e.inscription?.classe ?? "—"}</td>
                  <td data-label="Inscription" className="px-3 py-3">{e.inscription ? <Badge tone={e.inscription.statut === "actif" ? "success" : "warning"}>{LIBELLE_INSCRIPTION[e.inscription.statut]}</Badge> : "—"}</td>
                  <td data-label="Compte" className="px-3 py-3">
                    <BadgeCompte statut={e.statutCompte} />
                  </td>
                  <td data-label="Parents" className="px-3 py-3 text-ink-muted">{e.parents.map((p) => `${p.prenom} ${p.nom} (${p.lienFiliation})`).join(", ") || "—"}</td>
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
