"use client";

import { DURATION } from "@habit-fire/motion/tokens";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { prefersReducedMotion } from "@/components/motion";

/** How long the closing animation runs (matches .sheet-closing in globals.css). */
const EXIT_MS = DURATION.small + 20; // sheet-down (globals.css --dur-small) plus a frame
/** Drag the handle this far down (px), or flick it fast enough, to close. */
const DRAG_CLOSE_PX = 110;
const DRAG_CLOSE_VELOCITY = 0.6;

/**
 * Mobile-first overlay: a bottom sheet on phones. On wider screens `variant="drawer"`
 * docks it to the right edge and `variant="dialog"` centres it.
 * It animates out when closed, and on phones the top bar can be dragged down to close it.
 */
export function Sheet({
  open,
  onClose,
  title,
  variant = "dialog",
  children,
  footer,
  layer = "z-50",
  stable = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  variant?: "dialog" | "drawer";
  children: ReactNode;
  footer?: ReactNode;
  /** Stacking class; raise it for sheets opened from the Pomodoro sheet (z-60) or full screen (z-70). */
  layer?: string;
  /** Desktop dialog keeps one fixed height, so it stays put in the centre when its content grows or shrinks. */
  stable?: boolean;
}) {
  const m = useT();
  // Stay mounted while the exit animation plays; keep the last content so it doesn't blank out.
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const last = useRef({ title, children, footer });
  if (open) last.current = { title, children, footer };
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; dy: number; id: number } | null>(null);
  const draggedOut = useRef(false);

  useEffect(() => {
    if (open) {
      draggedOut.current = false;
      setClosing(false);
      setMounted(true);
      return;
    }
    if (!mounted) return;
    if (prefersReducedMotion()) {
      setMounted(false);
      return;
    }
    setClosing(true);
    const id = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, EXIT_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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

  function onDragStart(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" || window.matchMedia("(min-width: 640px)").matches) return;
    if ((e.target as HTMLElement).closest("button, a, input, textarea")) return;
    drag.current = { y: e.clientY, t: performance.now(), dy: 0, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (panel.current) panel.current.style.transition = "none";
  }
  function onDragMove(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !panel.current) return;
    // Pulling up gives a little resistance; pulling down follows the finger.
    const raw = e.clientY - d.y;
    d.dy = raw < 0 ? raw / 6 : raw;
    panel.current.style.transform = `translate3d(0, ${d.dy}px, 0)`;
  }
  function onDragEnd(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    const el = panel.current;
    if (!d || d.id !== e.pointerId || !el) return;
    const velocity = d.dy / Math.max(1, performance.now() - d.t);
    el.style.transition = "transform var(--dur-small) var(--ease-out)";
    if (d.dy > DRAG_CLOSE_PX || (d.dy > 24 && velocity > DRAG_CLOSE_VELOCITY)) {
      draggedOut.current = true;
      el.style.transform = "translate3d(0, 105%, 0)";
      onClose();
    } else {
      el.style.transform = "";
    }
  }

  if (!mounted || typeof document === "undefined") return null;
  const drawer = variant === "drawer";
  const shown = open ? { title, children, footer } : last.current;
  const exiting = closing && !draggedOut.current;
  // Portal to <body>: the animated page wrapper has a transform, which would trap `position: fixed`.
  return createPortal(
    <div
      className={`${closing ? "sheet-overlay-out" : "animate-fade"} fixed inset-0 ${layer} flex items-end bg-zinc-50/25 backdrop-blur-[2px] ${drawer ? "sm:items-stretch sm:justify-end" : "justify-center sm:items-center"}`}
      onClick={open ? onClose : undefined}
      data-no-swipe
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        className={`card flex max-h-[88dvh] w-full flex-col rounded-b-none border-b-0 shadow-2xl ${
          drawer ? "drawer sm:max-h-none sm:w-[420px] sm:rounded-none sm:border-y-0 sm:border-r-0" : "sheet-up sm:max-w-md sm:rounded-b-xl sm:border-b" + (stable ? " sm:h-[min(44rem,88dvh)]" : "")
        } ${exiting ? "sheet-closing" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grab shrink-0" onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-2 sm:pt-4">
            <div className="min-w-0 flex-1 text-sm font-semibold text-zinc-200">{shown.title}</div>
            <button type="button" onClick={onClose} className="icon-btn" aria-label={m.common.close}>
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{shown.children}</div>
        {shown.footer && <div className="shrink-0 border-t border-line px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{shown.footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
