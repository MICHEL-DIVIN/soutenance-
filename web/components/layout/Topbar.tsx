"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, ChevronDown, LogOut, Menu, UserRound, X } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { StatusDot } from "@/components/ui/Badge";
import { useDonnees } from "@/lib/client/api";
import { ROLE_LIBELLE, type ProfilSession, type Role } from "@/lib/domain";
import type { Notification } from "@/lib/api-types";
import { useSidebar } from "./SidebarContext";
import { deconnecter } from "./deconnexion";

function salutation(prenom: string) {
  const heure = new Date().getHours();
  return `${heure < 12 ? "Bonjour" : heure < 18 ? "Bon après-midi" : "Bonsoir"}, ${prenom}`;
}

function dateDuJour() {
  const s = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function Topbar({ role, profil }: { role: Role; profil: ProfilSession }) {
  const { isMobileOpen, toggleSidebar, toggleMobileSidebar } = useSidebar();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const { donnees: notifications } = useDonnees<Notification[]>("notifications", 30_000);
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

  const handleToggle = () => (window.innerWidth >= 1024 ? toggleSidebar() : toggleMobileSidebar());
  const nombre = notifications?.length ?? 0;

  return (
    <header className="print:hidden flex items-center gap-3 px-4 pb-3 pt-6 sm:gap-4 sm:px-8 sm:pt-8">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isMobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"
      >
        {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      <div className="min-w-0">
        <p className="truncate font-display text-xl font-medium leading-tight text-ink sm:text-[26px]">{salutation(profil.prenom)}</p>
        <p className="mt-0.5 text-[12px] font-medium uppercase tracking-[0.08em] text-ink-muted">{dateDuJour()}</p>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setNotifOpen(true)}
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

        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className={`flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2.5 transition-colors ${profileOpen ? "bg-paper" : "hover:bg-paper"}`}
          >
            <Avatar name={nomComplet} />
            <div className="hidden leading-tight lg:block">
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
              <Link href="/compte" onClick={() => setProfileOpen(false)} className="flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-ink hover:bg-paper">
                <UserRound size={16} /> Mon compte
              </Link>
              <button type="button" onClick={deconnecter} className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-medium text-danger hover:bg-danger-soft">
                <LogOut size={16} /> Déconnexion
              </button>
            </div>
          )}
        </div>
      </div>

      <Modal open={notifOpen} onClose={() => setNotifOpen(false)} title="Notifications">
        <div className="flex flex-col divide-y divide-line">
          {(notifications ?? []).map((n, i) => (
            <Link key={i} href={n.lien} onClick={() => setNotifOpen(false)} className="flex items-start gap-3 rounded-xl px-2 py-3 text-sm hover:bg-paper">
              <StatusDot tone={n.ton} />
              <p className="text-ink">{n.texte}</p>
            </Link>
          ))}
          {nombre === 0 && <p className="py-4 text-center text-sm text-ink-muted">Aucune notification pour le moment.</p>}
        </div>
      </Modal>
    </header>
  );
}
