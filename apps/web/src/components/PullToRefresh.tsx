"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { notifyDataChanged } from "@/lib/dataEvents";
import { devPull, devSyncRun } from "@/lib/devStats";
import { LOCAL_DB, loadSync } from "@/local/flags";
import { useT } from "@/lib/i18n";
import { prefersReducedMotion } from "./motion";

/** How far (px, after damping) the page must be pulled to trigger a refresh. */
const TRIGGER = 64;
/** Furthest the indicator travels. */
const MAX = 96;
/** Finger travel is damped so the pull feels elastic. */
const DAMP = 0.5;

/** True when something between the touch and the page could scroll up by itself, or a dialog/field owns the gesture. */
function ownsGesture(el: Element | null): boolean {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (node.matches("input, textarea, select, [contenteditable='true'], [role='dialog'], [data-no-pull]")) return true;
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1 && node.scrollTop > 0) return true;
  }
  return false;
}

/**
 * Pull down at the top of any page to reload it: the cached API copies are dropped and the page remounts so every screen fetches fresh data.
 * The focus timer lives outside, so a running Pomodoro is not touched. Works the same in the installed app,
 * where the browser's own pull-to-refresh is switched off (globals.css) so the two never fight.
 */
export function PullToRefresh({ children }: { children: ReactNode }) {
  const m = useT();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<{ y: number; x: number } | null>(null);
  const live = useRef(0);
  const working = useRef(false);

  const refresh = useCallback(async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    const minimum = new Promise((r) => setTimeout(r, 500));
    devPull();
    try {
      // Static build signed in to the cloud: compare both sides now (in place, no reload).
      if (LOCAL_DB && localStorage.getItem("hf.sync.on") === "1") {
        devSyncRun();
        await (await loadSync()).syncNow();
      }
    } catch {
      /* offline or sync error: the page still re-reads what is here */
    }
    await minimum;
    // No remount: pages re-read in place and only rows that differ re-render.
    notifyDataChanged();
    setBusy(false);
    setPull(0);
    working.current = false;
  }, []);

  useEffect(() => {
    const set = (v: number) => {
      live.current = v;
      setPull(v);
    };
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      start.current = e.touches.length === 1 && !working.current && window.scrollY <= 0 && !ownsGesture(e.target as Element) ? { y: t!.clientY, x: t!.clientX } : null;
    };
    const onMove = (e: TouchEvent) => {
      const s = start.current;
      if (!s) return;
      const t = e.touches[0]!;
      const dy = t.clientY - s.y;
      if (window.scrollY > 0 || dy <= 0 || Math.abs(t.clientX - s.x) > dy) {
        if (live.current) set(0);
        if (dy <= 0 || window.scrollY > 0) start.current = null;
        return;
      }
      if (e.cancelable) e.preventDefault();
      set(Math.min(MAX, dy * DAMP));
    };
    const onEnd = () => {
      if (!start.current) return;
      start.current = null;
      if (live.current >= TRIGGER) {
        live.current = TRIGGER;
        setPull(TRIGGER);
        void refresh();
      } else set(0);
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  }, [refresh]);

  const ready = pull >= TRIGGER;
  const shown = busy ? TRIGGER : pull;
  return (
    <>
      <div
        className="ptr"
        role="status"
        aria-live="polite"
        aria-label={busy ? m.common.refreshing : undefined}
        style={{ transform: `translate(-50%, ${shown - 44}px)`, opacity: Math.min(1, shown / 40), transition: pull === 0 || busy ? (prefersReducedMotion() ? "none" : "transform .25s, opacity .25s") : "none" }}
      >
        <RefreshCw
          className={`h-5 w-5 ${busy ? "ptr-spin" : ""}`}
          strokeWidth={2.2}
          style={busy ? undefined : { transform: `rotate(${Math.min(1, pull / TRIGGER) * 270}deg)`, color: ready ? "var(--accent)" : undefined }}
          aria-hidden
        />
      </div>
      <div className="contents">
        {children}
      </div>
    </>
  );
}
