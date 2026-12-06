"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n";

/**
 * Mobile-first overlay: a bottom sheet on phones. On wider screens `variant="drawer"`
 * docks it to the right edge and `variant="dialog"` centres it.
 */
export function Sheet({
  open,
  onClose,
  title,
  variant = "dialog",
  children,
  footer,
  layer = "z-50",
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  variant?: "dialog" | "drawer";
  children: ReactNode;
  footer?: ReactNode;
  /** Stacking class; raise it for sheets opened from the Pomodoro sheet (z-60) or full screen (z-70). */
  layer?: string;
}) {
  const m = useT();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  const drawer = variant === "drawer";
  // Portal to <body>: the animated page wrapper has a transform, which would trap `position: fixed`.
  return createPortal(
    <div
      className={`animate-fade fixed inset-0 ${layer} flex items-end bg-black/60 backdrop-blur-[2px] ${drawer ? "sm:items-stretch sm:justify-end" : "justify-center sm:items-center"}`}
      onClick={onClose}
      data-no-swipe
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`card flex max-h-[88dvh] w-full flex-col rounded-b-none border-b-0 shadow-2xl shadow-black/70 ${
          drawer ? "drawer sm:max-h-none sm:w-[420px] sm:rounded-none sm:border-y-0 sm:border-r-0" : "sheet-up sm:max-w-md sm:rounded-b-xl sm:border-b"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-2 sm:pt-4">
          <div className="min-w-0 flex-1 text-sm font-semibold text-zinc-200">{title}</div>
          <button type="button" onClick={onClose} className="icon-btn" aria-label={m.common.close}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{children}</div>
        {footer && <div className="shrink-0 border-t border-line px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
