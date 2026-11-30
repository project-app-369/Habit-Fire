"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
const modalStack: string[] = [];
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
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  variant?: "dialog" | "drawer";
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () =>
      [
        ...(dialog.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]',
        ) ?? []),
      ].filter((el) => el.getClientRects().length);
    modalStack.push(titleId);
    const frame = requestAnimationFrame(() =>
      (focusable()[0] ?? dialog.current)?.focus(),
    );
    const onKey = (e: KeyboardEvent) => {
      if (modalStack.at(-1) !== titleId) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      }
      if (e.key === "Tab") {
        const items = focusable();
        const first = items[0],
          last = items.at(-1);
        if (!first) {
          e.preventDefault();
          dialog.current?.focus();
        } else if (
          e.shiftKey &&
          (document.activeElement === first ||
            !dialog.current?.contains(document.activeElement))
        ) {
          e.preventDefault();
          last?.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            !dialog.current?.contains(document.activeElement))
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      const index = modalStack.indexOf(titleId);
      if (index >= 0) modalStack.splice(index, 1);
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      if (previous?.isConnected) previous.focus();
    };
  }, [open, titleId]);
  if (!open || typeof document === "undefined") return null;
  const drawer = variant === "drawer";
  // Portal to <body>: the animated page wrapper has a transform, which would trap `position: fixed`.
  return createPortal(
    <div
      className={`animate-fade fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-[2px] ${drawer ? "sm:items-stretch sm:justify-end" : "justify-center sm:items-center"}`}
      onClick={onClose}
      data-no-swipe
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : "Dialog"}
        ref={dialog}
        tabIndex={-1}
        className={`${className} card flex max-h-[88dvh] w-full flex-col rounded-b-none border-b-0 shadow-2xl shadow-black/70 ${
          drawer
            ? "drawer sm:max-h-none sm:w-[420px] sm:rounded-none sm:border-y-0 sm:border-r-0"
            : "sheet-up sm:max-w-md sm:rounded-b-xl sm:border-b"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden"
          aria-hidden
        />
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-2 sm:pt-4">
          <div
            id={titleId}
            className="min-w-0 flex-1 text-sm font-semibold text-zinc-200"
          >
            {<LocaleText text={title} />}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="icon-btn"
            aria-label={tx("Close")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-line px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
