"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type SidebarContextValue = {
  /** Replié/déplié en permanence (bouton « Réduire »), forcé à false sur mobile. */
  isExpanded: boolean;
  /** Élargissement temporaire au survol quand la sidebar est repliée. */
  isHovered: boolean;
  /** Tiroir mobile ouvert (sidebar hors-écran sinon, sous le point de rupture lg). */
  isMobileOpen: boolean;
  setIsHovered: (hovered: boolean) => void;
  toggleSidebar: () => void;
  toggleMobileSidebar: () => void;
  closeMobileSidebar: () => void;
  /** Panneau de l'assistant ouvert : sur grand écran (xl), la page se resserre à côté de lui au lieu d'être couverte. */
  panneauOuvert: boolean;
  /** Ouvre ou ferme la place du panneau ; le menu se replie pendant ce temps, puis reprend son état. */
  reserverPanneau: (ouvert: boolean) => void;
};

const SidebarContext = createContext<SidebarContextValue | undefined>(undefined);

export function useSidebar() {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error("useSidebar doit être utilisé sous SidebarProvider");
  return ctx;
}

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [panneauOuvert, setPanneauOuvert] = useState(false);
  const deplieAvant = useRef<boolean | null>(null);

  const reserverPanneau = useCallback((ouvert: boolean) => {
    setPanneauOuvert(ouvert);
    setIsExpanded((deplie) => {
      if (ouvert) {
        if (!window.matchMedia("(min-width: 1280px)").matches) return deplie;
        deplieAvant.current ??= deplie;
        return false;
      }
      return deplieAvant.current ?? deplie;
    });
  }, []);
  useEffect(() => {
    if (!panneauOuvert) deplieAvant.current = null;
  }, [panneauOuvert]);

  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile) setIsMobileOpen(false);
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <SidebarContext.Provider
      value={{
        isExpanded: isMobile ? false : isExpanded,
        isHovered,
        isMobileOpen,
        setIsHovered,
        toggleSidebar: () => setIsExpanded((prev) => !prev),
        toggleMobileSidebar: () => setIsMobileOpen((prev) => !prev),
        closeMobileSidebar: () => setIsMobileOpen(false),
        panneauOuvert,
        reserverPanneau,
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
}
