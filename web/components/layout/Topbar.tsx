"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Bell, BookOpen, ChevronDown, CircleHelp, GraduationCap, LogOut, Menu, Search, UserRound, X } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { StatusDot } from "@/components/ui/Badge";
import { Onglets } from "@/components/ui/Kit";
import { formatHorodatage } from "@/lib/dates";
import { api, useDonnees, useReferentiel } from "@/lib/client/api";
import { ROLE_ESPACE, ROLE_LIBELLE, type ProfilSession, type Role } from "@/lib/domain";
import type { EtudiantVue, Notification } from "@/lib/api-types";
import { useSidebar } from "./SidebarContext";
import { useDeconnexion } from "./deconnexion";
import { useVisiteGuidee } from "./VisiteGuidee";

/** Libellés courts du bouton de changement d'espace (l'en-tête est étroit ; le menu du profil garde le libellé complet). */
const ESPACE_COURT: Record<Role, string> = { etudiant: "Étudiant", enseignant: "Enseignant", scolarite: "Scolarité et examens", direction: "Affaires pédagogiques", administrateur: "Administration" };

function dateDuJour() {
  const s = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function Topbar({ role, profil, roles }: { role: Role; profil: ProfilSession; roles: Role[] }) {
  // Enseignant qui cumule la Scolarité ou la Direction : les autres espaces du même compte.
  const autresEspaces = roles.filter((r) => r !== role);
  const { isMobileOpen, toggleSidebar, toggleMobileSidebar, panneauOuvert } = useSidebar();
  const { lancer: lancerVisite } = useVisiteGuidee();
  const [notifOpen, setNotifOpen] = useState(false);
  const [ongletNotifs, setOngletNotifs] = useState<"nouvelles" | "archives">("nouvelles");
  const [clesNouvelles, setClesNouvelles] = useState<Set<string>>(new Set());
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const [recherche, setRecherche] = useState("");
  const [rechercheActive, setRechercheActive] = useState(false);
  const [rechercheDebouncee, setRechercheDebouncee] = useState("");
  const { referentiel } = useReferentiel();
  const { donnees: notifications, recharger, setDonnees: setNotifications } = useDonnees<Notification[]>("notifications", 30_000);
  const { donnees: etudiants } = useDonnees<EtudiantVue[]>(role === "scolarite" && rechercheDebouncee.length >= 2 ? `etudiants?q=${encodeURIComponent(rechercheDebouncee)}` : null);
  const nomComplet = `${profil.prenom} ${profil.nom}`;
  const libelleRole = role === "etudiant" && profil.estDelegue ? "Étudiant · délégué" : ROLE_LIBELLE[role];

  useEffect(() => {
    if (!profileOpen) return;
    const onClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [profileOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => setRechercheDebouncee(recherche.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [recherche]);

  useEffect(() => {
    if (!rechercheActive) return;
    const onClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setRechercheActive(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setRechercheActive(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [rechercheActive]);

  const handleToggle = () => (window.innerWidth >= 1024 ? toggleSidebar() : toggleMobileSidebar());
  const nombre = (notifications ?? []).filter((n) => !n.lue).length;

  // Ouvrir la liste vaut lecture : le compteur retombe tout de suite, puis la liste se resynchronise. Les clés non
  // lues à l'ouverture sont retenues pour l'onglet « Nouvelles » (sinon tout passerait aussitôt dans « Archives »).
  const ouvrirNotifications = () => {
    const nouvelles = new Set((notifications ?? []).filter((n) => !n.lue).map((n) => n.cle));
    setClesNouvelles(nouvelles);
    setOngletNotifs(nouvelles.size > 0 ? "nouvelles" : "archives");
    setNotifOpen(true);
    if (nombre === 0) return;
    setNotifications((notifications ?? []).map((n) => ({ ...n, lue: true })));
    void api("notifications/lues", { methode: "POST" }).then(recharger, () => undefined);
  };

  const { demanderDeconnexion, confirmation } = useDeconnexion();
  return (
    <header className="print:hidden flex items-center gap-3 px-4 pb-3 pt-6 sm:gap-4 sm:px-8 sm:pt-8">
      <button
        type="button"
        onClick={handleToggle}
        data-visite="menu"
        aria-label={isMobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"
      >
        {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* La salutation vit désormais dans le bandeau d'accueil des pages d'entrée ; l'en-tête rappelle l'espace et
          la date, comme l'en-tête discret du modèle de tableau de bord. */}
      <div className="min-w-0">
        {/* Sur téléphone, « Espace » est sous-entendu : le nom seul tient à côté des boutons sans être coupé. */}
        <p className="titre-section truncate">
          <span className="hidden sm:inline">Espace </span>
          {ESPACE_COURT[role]}
        </p>
        <p className="mt-0.5 truncate text-[13px] font-medium text-ink-muted">{dateDuJour()}</p>
      </div>

      {/* L'administrateur ne cherche ni classe ni UE : pas de recherche, l'espace reste aligné à droite. */}
      {role === "administrateur" ? (
        <div className="ml-auto" />
      ) : (
        <div ref={searchRef} data-visite="recherche" className="relative ml-auto hidden w-full max-w-[340px] flex-1 md:block">
          <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            role="combobox"
            aria-label="Rechercher dans l’application"
            aria-haspopup="listbox"
            aria-controls="recherche-resultats"
            aria-expanded={rechercheActive && recherche.trim().length > 0}
            onFocus={() => setRechercheActive(true)}
            onChange={(e) => setRecherche(e.target.value)}
            value={recherche}
            placeholder={role === "scolarite" ? "Rechercher un élève, une classe…" : "Rechercher une classe, un ECUE…"}
            className="h-11 w-full rounded-full border border-border/70 bg-surface pl-11 pr-4 text-sm text-ink shadow-sm outline-none transition placeholder:text-ink-muted focus:border-accent/40 focus:ring-4 focus:ring-accent/10"
          />
          {rechercheActive && recherche.trim() && (
            <div id="recherche-resultats" role="listbox" className="select-panel-enter absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-border bg-surface p-2 shadow-xl">
              {role === "scolarite" && (etudiants ?? []).slice(0, 4).map((etudiant) => (
                <Link key={etudiant.id} href={`/scolarite/etudiants/${etudiant.id}`} onClick={() => setRechercheActive(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-paper">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"><GraduationCap size={17} /></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-medium text-ink">{etudiant.prenom} {etudiant.nom}</span><span className="block truncate text-xs text-ink-muted">{etudiant.matricule} · {etudiant.inscription?.classe ?? "Sans classe"}</span></span>
                </Link>
              ))}
              {(referentiel?.classes ?? []).filter((c) => c.nom.toLocaleLowerCase("fr").includes(recherche.trim().toLocaleLowerCase("fr"))).slice(0, 3).map((c) => (
                <Link key={c.id} href={role === "scolarite" ? `/scolarite/etudiants?classeId=${encodeURIComponent(c.id)}` : role === "enseignant" ? `/enseignant/seances?classeId=${encodeURIComponent(c.id)}` : role === "etudiant" ? "/etudiant/emploi-du-temps" : `/direction/emploi-du-temps?classeId=${encodeURIComponent(c.id)}`} onClick={() => setRechercheActive(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-paper">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper text-ink-muted"><GraduationCap size={17} /></span><span className="text-sm font-medium text-ink">{c.nom}<span className="ml-2 text-xs font-normal text-ink-muted">Classe</span></span>
                </Link>
              ))}
              {(referentiel?.ues ?? []).filter((ue) => `${ue.code} ${ue.nom}`.toLocaleLowerCase("fr").includes(recherche.trim().toLocaleLowerCase("fr"))).slice(0, 3).map((ue) => (
                <Link key={ue.id} href={role === "enseignant" ? `/enseignant/seances?ueId=${encodeURIComponent(ue.id)}` : role === "etudiant" ? "/etudiant/emploi-du-temps" : role === "scolarite" ? "/scolarite/etudiants" : "/direction/ues"} onClick={() => setRechercheActive(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-paper">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper text-ink-muted"><BookOpen size={17} /></span><span className="min-w-0 truncate text-sm font-medium text-ink">{ue.code} · {ue.nom}<span className="ml-2 text-xs font-normal text-ink-muted">ECUE</span></span>
                </Link>
              ))}
              {(!referentiel || ((referentiel.classes.filter((c) => c.nom.toLocaleLowerCase("fr").includes(recherche.trim().toLocaleLowerCase("fr"))).length === 0) && (referentiel.ues.filter((ue) => `${ue.code} ${ue.nom}`.toLocaleLowerCase("fr").includes(recherche.trim().toLocaleLowerCase("fr"))).length === 0) && (role !== "scolarite" || !etudiants?.length))) && (
                <p className="px-3 py-3 text-sm text-ink-muted">Aucun résultat pour « {recherche.trim()} »</p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-3 sm:gap-4 md:ml-0">
        {autresEspaces.map((r, i) => (
          <Link
            key={r}
            href={ROLE_ESPACE[r]}
            data-visite={i === 0 ? "espaces" : undefined}
            title={`Passer à l'espace ${ROLE_LIBELLE[r]}`}
            aria-label={`Passer à l'espace ${ROLE_LIBELLE[r]}`}
            className="flex h-10 items-center gap-2 rounded-full bg-surface px-3 text-[13px] font-semibold text-ink-muted shadow-[0_1px_3px_rgba(30,42,59,0.06)] hover:text-ink"
          >
            <ArrowLeftRight size={16} />
            <span className="hidden xl:inline">Espace {ESPACE_COURT[r]}</span>
          </Link>
        ))}
        <button
          type="button"
          onClick={lancerVisite}
          data-visite="aide"
          title="Revoir la visite guidée"
          aria-label="Revoir la visite guidée"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-muted shadow-[0_1px_3px_rgba(30,42,59,0.06)] hover:text-ink"
        >
          <CircleHelp size={18} />
        </button>
        <button
          type="button"
          onClick={ouvrirNotifications}
          data-visite="notifications"
          className="relative flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-muted shadow-[0_1px_3px_rgba(30,42,59,0.06)] hover:text-ink"
          aria-label={`Notifications (${nombre})`}
        >
          <Bell size={18} />
          {nombre > 0 && (
            <span className="tabular absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white ring-2 ring-surface">
              {nombre}
            </span>
          )}
        </button>

        <div ref={profileRef} data-visite="profil" className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className={`flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2.5 transition-colors ${profileOpen ? "bg-paper" : "hover:bg-paper"}`}
          >
            <Avatar name={nomComplet} />
            <div className={`hidden leading-tight ${panneauOuvert ? "lg:block xl:hidden" : "lg:block"}`}>
              <p className="text-[13px] font-semibold text-ink">{nomComplet}</p>
              <p className="text-[11px] text-ink-muted">{libelleRole}</p>
            </div>
            <ChevronDown size={15} className={`hidden shrink-0 text-ink-muted transition-transform duration-200 lg:block ${profileOpen ? "rotate-180" : ""}`} />
          </button>
          {profileOpen && (
            <div className="select-panel-enter absolute right-0 top-full z-20 mt-2 w-60 overflow-hidden rounded-2xl border border-border bg-surface shadow-lg">
              <div className="border-b border-line p-4 leading-tight">
                <p className="truncate text-sm font-semibold text-ink">{nomComplet}</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {libelleRole} · {profil.identifiant}
                </p>
              </div>
              {autresEspaces.length > 0 && (
                <div className="border-b border-line py-1">
                  <p className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Changer d&apos;espace</p>
                  {autresEspaces.map((r) => (
                    <Link key={r} href={ROLE_ESPACE[r]} onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper">
                      <ArrowLeftRight size={16} /> Espace {ROLE_LIBELLE[r]}
                    </Link>
                  ))}
                </div>
              )}
              <Link href="/compte" onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-ink hover:bg-paper">
                <UserRound size={16} /> Mon compte
              </Link>
              <button type="button" onClick={demanderDeconnexion} className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-medium text-danger hover:bg-danger-soft">
                <LogOut size={16} /> Déconnexion
              </button>
            </div>
          )}
        </div>
      </div>

      <Modal open={notifOpen} onClose={() => setNotifOpen(false)} title="Notifications">
        {(() => {
          const toutes = notifications ?? [];
          const nouvelles = toutes.filter((n) => clesNouvelles.has(n.cle));
          const archives = toutes.filter((n) => !clesNouvelles.has(n.cle));
          const affichees = ongletNotifs === "nouvelles" ? nouvelles : archives;
          return (
            <>
              <div className="mb-3">
                <Onglets
                  valeur={ongletNotifs}
                  onChange={setOngletNotifs}
                  options={[
                    { valeur: "nouvelles", libelle: "Nouvelles", compteur: nouvelles.length },
                    { valeur: "archives", libelle: "Archives", compteur: archives.length },
                  ]}
                />
              </div>
              <div className="flex flex-col divide-y divide-line">
                {affichees.map((n) => (
                  <Link key={n.cle} href={n.lien} onClick={() => setNotifOpen(false)} className="flex items-start gap-3 rounded-xl px-2 py-3 text-sm hover:bg-paper">
                    <StatusDot tone={n.ton} />
                    <p className="min-w-0 flex-1 text-ink">
                      {n.titre && <span className="block font-semibold">{n.titre}</span>}
                      {n.texte}
                      {n.creeLe && <span className="mt-0.5 block text-xs text-ink-muted">{formatHorodatage(n.creeLe)}</span>}
                    </p>
                  </Link>
                ))}
                {affichees.length === 0 && (
                  <p className="py-6 text-center text-sm text-ink-muted">{ongletNotifs === "nouvelles" ? "Rien de nouveau depuis votre dernière visite." : "Aucune notification archivée."}</p>
                )}
              </div>
            </>
          );
        })()}
      </Modal>
      {confirmation}
    </header>
  );
}
