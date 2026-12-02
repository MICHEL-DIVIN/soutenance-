"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { createPortal } from "react-dom";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  width = "max-w-lg",
  variant = "default",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  width?: string;
  variant?: "default" | "flat";
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="modal-backdrop-enter absolute inset-0 bg-ink/35 backdrop-blur-[3px]"
        onClick={onClose}
      />
      <div
        className={`modal-panel-enter scrollbar-hidden relative z-10 w-full ${width} ${
          variant === "flat"
            ? "flex max-h-[90vh] flex-col overflow-hidden rounded-lg border border-border bg-surface p-0 shadow-none"
            : "max-h-[85vh] overflow-y-auto rounded-2xl bg-surface p-6 shadow-xl"
        }`}
        style={variant === "flat" ? { boxShadow: "none" } : undefined}
      >
        <div className={`flex shrink-0 items-start justify-between gap-4 ${variant === "flat" ? "border-b border-line px-6 py-4" : "mb-5"}`}>
          <div>
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-ink/[0.06] hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>
        {variant === "flat" ? <div className="scrollbar-hidden min-h-0 flex-1 overflow-y-auto p-5">{children}</div> : children}
      </div>
    </div>,
    document.body
  );
}

export function FormField({
  label,
  htmlFor,
  labelClassName,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  labelClassName?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={htmlFor} className={`text-xs font-medium text-ink-muted ${labelClassName ?? ""}`}>{label}</label>
      {children}
    </div>
  );
}

export const inputClasses =
  "w-full rounded-md border border-border bg-white px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/30";

export function ModalFooter({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 flex justify-end gap-3 border-t border-line pt-5">{children}</div>;
}

const MODAL_BUTTON_CLASSES = {
  primary: "rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-white hover:bg-accent/90",
  ghost: "rounded-full border border-border px-5 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]",
  danger: "rounded-full bg-danger px-5 py-2.5 text-sm font-medium text-white hover:bg-danger/90",
};

export function ModalButton({
  children,
  variant = "primary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  return (
    <button type="button" {...props} className={MODAL_BUTTON_CLASSES[variant]}>
      {children}
    </button>
  );
}
