"use client";

import { useEffect, useRef, useState } from "react";
import { Search, Bell, Menu, X, ChevronDown, LogOut } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { StatusDot, type BadgeTone } from "@/components/ui/Badge";
import type { CurrentUser } from "@/lib/nav-config";
import { useSidebar } from "./SidebarContext";
import { useSharedSessions, TODAY_ISO } from "@/lib/shared-sessions";
import { useSharedEcuePrograms } from "@/lib/shared-ecue";
import { useSharedIncidents } from "@/lib/shared-incidents";
import { justificationRequests, deliveryOverview, schedulingConflicts } from "@/lib/mock-data";

type Notification = { tone: BadgeTone; text: string };

/** Dérivées des mêmes données réelles que chaque dashboard de rôle affiche
 * déjà — pas un flux de notifications inventé séparément, qui divergerait
 * vite de ce que la page d'accueil du rôle raconte. */
function useNotifications(role: CurrentUser["role"]): Notification[] {
  const { sessions } = useSharedSessions();
  const { ecuePrograms } = useSharedEcuePrograms();
  const { incidents } = useSharedIncidents();

  if (role === "Scolarité") {
    const items: Notification[] = [];
    if (justificationRequests.length > 0) {
      items.push({
        tone: "warning",
        text: `${justificationRequests.length} justification${justificationRequests.length > 1 ? "s" : ""} en attente de traitement.`,
      });
    }
    if (deliveryOverview.failedToday > 0) {
      items.push({
        tone: "danger",
        text: `${deliveryOverview.failedToday} message${deliveryOverview.failedToday > 1 ? "s" : ""} SMS échoué${deliveryOverview.failedToday > 1 ? "s" : ""} aujourd'hui.`,
      });
    }
    return items;
  }

  if (role === "Direction Pédagogique") {
    const items: Notification[] = [];
    if (schedulingConflicts.length > 0) {
      items.push({
        tone: "danger",
        text: `${schedulingConflicts.length} conflit${schedulingConflicts.length > 1 ? "s" : ""} horaire${schedulingConflicts.length > 1 ? "s" : ""} à résoudre.`,
      });
    }
    const groupsWithoutTeacher = ecuePrograms.reduce(
      (sum, e) => sum + e.groups.filter((g) => !g.teacher || g.teacher === "À assigner").length,
      0
    );
    if (groupsWithoutTeacher > 0) {
      items.push({
        tone: "warning",
        text: `${groupsWithoutTeacher} groupe${groupsWithoutTeacher > 1 ? "s" : ""} sans enseignant affecté.`,
      });
    }
    return items;
  }

  if (role === "Bureau de Classe") {
    const items: Notification[] = [];
    const sessionsToConfirm = sessions.filter((s) => s.date === TODAY_ISO && s.ficheStatus === "non-effectuee").length;
    if (sessionsToConfirm > 0) {
      items.push({
        tone: "warning",
        text: `${sessionsToConfirm} séance${sessionsToConfirm > 1 ? "s" : ""} à confirmer.`,
      });
    }
    const openIncidents = incidents.filter((i) => i.source === "Bureau de Classe" && i.status === "ouvert").length;
    if (openIncidents > 0) {
      items.push({
        tone: "danger",
        text: `${openIncidents} incident${openIncidents > 1 ? "s" : ""} ouvert${openIncidents > 1 ? "s" : ""}.`,
      });
    }
    return items;
  }

  // Enseignant
  const items: Notification[] = [];
  const pendingFiches = sessions.filter((s) => s.fiche?.approval.status === "en-attente").length;
  if (pendingFiches > 0) {
    items.push({
      tone: "warning",
      text: `${pendingFiches} fiche${pendingFiches > 1 ? "s" : ""} de séance en attente de signature.`,
    });
  }
  const openIncidents = incidents.filter((i) => i.source === "Enseignant" && i.status === "ouvert").length;
  if (openIncidents > 0) {
    items.push({
      tone: "danger",
      text: `${openIncidents} incident${openIncidents > 1 ? "s" : ""} signalé${openIncidents > 1 ? "s" : ""}.`,
    });
  }
  return items;
}

function greetingFor(name: string) {
  const firstName = name.split(" ")[0].replace(/^(Dr\.|Pr\.|M\.|Mme\.)$/, "") || name;
  const hour = new Date().getHours();
  const moment = hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";
  return `${moment}, ${firstName} \u{1F44B}`;
}

function todayLabel() {
  const formatted = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function Topbar({ user }: { user: CurrentUser }) {
  const { isMobileOpen, toggleSidebar, toggleMobileSidebar } = useSidebar();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifications = useNotifications(user.role);

  const [profileOpen, setProfileOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileOpen) return;
    const onClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [profileOpen]);

  const handleLogout = () => {
    setProfileOpen(false);
    setFeedback("Vous avez été déconnecté(e).");
    setTimeout(() => setFeedback(null), 3000);
  };

  // En dessous de lg (1024px) la sidebar est un tiroir hors-écran : ce bouton
  // l'ouvre/la ferme. Au-dessus, il replie/déplie la sidebar en permanence —
  // même geste que le lien « Réduire » en pied de sidebar.
  const handleToggle = () => {
    if (window.innerWidth >= 1024) {
      toggleSidebar();
    } else {
      toggleMobileSidebar();
    }
  };

  return (
    <header className="print:hidden flex items-center gap-4 px-8 pb-3 pt-8">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isMobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"
      >
        {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      <div className="min-w-0">
        <h1 className="truncate font-display text-[26px] font-medium leading-tight text-ink">
          {greetingFor(user.name)}
        </h1>
        <p className="mt-0.5 text-[12px] font-medium uppercase tracking-[0.08em] text-ink-muted">
          {todayLabel()}
        </p>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-4">
        <div className="relative hidden w-64 xl:block">
          <Search
            size={16}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="text"
            placeholder="Rechercher un élève, une classe..."
            className="w-full rounded-full bg-surface py-2.5 pl-11 pr-4 text-[13px] text-ink shadow-[0_1px_3px_rgba(30,42,59,0.06)] transition-shadow placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/25"
          />
        </div>

        <button
          type="button"
          onClick={() => setNotifOpen(true)}
          className="relative flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-muted shadow-[0_1px_3px_rgba(30,42,59,0.06)] hover:text-ink"
          aria-label="Notifications"
        >
          <Bell size={18} />
          {notifications.length > 0 && (
            <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-danger ring-2 ring-surface" />
          )}
        </button>

        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className={`flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2.5 transition-colors ${
              profileOpen ? "bg-paper" : "hover:bg-paper"
            }`}
          >
            <Avatar name={user.name} />
            <div className="hidden leading-tight lg:block">
              <p className="text-[13px] font-semibold text-ink">{user.name}</p>
              <p className="text-[11px] text-ink-muted">{user.role}</p>
            </div>
            <ChevronDown
              size={15}
              className={`hidden shrink-0 text-ink-muted transition-transform duration-200 lg:block ${profileOpen ? "rotate-180" : ""}`}
            />
          </button>
          {profileOpen && (
            <div className="select-panel-enter absolute right-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-2xl border border-border bg-surface shadow-lg">
              <div className="flex items-center gap-3 border-b border-line p-4">
                <Avatar name={user.name} />
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                  <p className="text-xs text-ink-muted">{user.role}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-medium text-danger hover:bg-danger-soft"
              >
                <LogOut size={16} /> Déconnexion
              </button>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <p className="fixed bottom-6 right-6 z-50 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-xl">
          {feedback}
        </p>
      )}

      <Modal open={notifOpen} onClose={() => setNotifOpen(false)} title="Notifications">
        <div className="flex flex-col divide-y divide-line">
          {notifications.map((n, i) => (
            <div key={i} className="flex items-start gap-3 py-3 text-sm">
              <StatusDot tone={n.tone} />
              <p className="text-ink">{n.text}</p>
            </div>
          ))}
          {notifications.length === 0 && (
            <p className="py-4 text-center text-sm text-ink-muted">Aucune notification pour le moment.</p>
          )}
        </div>
      </Modal>
    </header>
  );
}
