"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { TimerRing } from "@/components/focus/FocusDock";
import { useT } from "@/lib/i18n";
import { FOCUS_EFFECTS, FX_BLEED, makeScene, setFocusEffect, useFocusEffect, type FocusEffectKind } from "./engine";

type Phase = "focus" | "short" | "long";

/** True when the device asks for less motion; effects then draw one still frame. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return reduced;
}

/**
 * The canvas for one effect, laid over a ring's box and reaching FX_BLEED past it on every side.
 * Animates only while `running` (and motion is allowed); otherwise it holds a still, dimmed frame.
 */
export function FocusEffectLayer({ kind, running, progress, phase }: { kind: Exclude<FocusEffectKind, "none">; running: boolean; progress: number; phase: Phase }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const live = useRef({ progress, phase });
  live.current = { progress, phase };
  const animate = running && !reduced;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scene = makeScene(kind);
    let side = 0;
    let color = "";
    let colorAt = -1;
    const readColor = (now: number) => {
      // The accent eases between trait colours, so read it again every half second.
      if (now - colorAt < 500 && color) return;
      colorAt = now;
      const cs = getComputedStyle(canvas);
      color = (cs.getPropertyValue(live.current.phase === "focus" ? "--accent" : "--info") || cs.color).trim();
    };
    const size = () => {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      side = Math.max(1, Math.round(box.width));
      canvas.width = Math.round(side * dpr);
      canvas.height = Math.round(side * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    let t = 0;
    let last = 0;
    let raf = 0;
    let lastPhase = live.current.phase;
    const draw = (dt: number, now: number) => {
      if (live.current.phase !== lastPhase) {
        lastPhase = live.current.phase;
        colorAt = -1;
      }
      readColor(now);
      ctx.clearRect(0, 0, side, side);
      scene.frame(ctx, side, t, dt, { progress: live.current.progress, color });
    };
    const tick = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      draw(dt, now);
      raf = requestAnimationFrame(tick);
    };
    size();
    const ro = new ResizeObserver(() => {
      size();
      if (!animate) draw(0, performance.now());
    });
    ro.observe(canvas);
    if (animate) raf = requestAnimationFrame(tick);
    else draw(0, performance.now());
    // A still frame still follows the level (water, sand) as seconds tick while paused/ready.
    const still = animate ? 0 : window.setInterval(() => draw(0, performance.now()), 1000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(still);
      ro.disconnect();
    };
  }, [kind, animate]);

  const pad = `${-FX_BLEED * 100}%`;
  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute"
      style={{
        top: pad,
        left: pad,
        width: `${100 + FX_BLEED * 200}%`,
        height: `${100 + FX_BLEED * 200}%`,
        opacity: running ? 1 : 0.45,
        transition: "opacity var(--dur-emphasis) var(--ease-in-out)",
      }}
    />
  );
}

/**
 * Wraps a timer ring and draws the effect picked in Settings → Focus around it. The ring stays on
 * top; the effect sits behind the time so the digits keep their contrast.
 */
export function FocusEffectFrame({
  running,
  progress,
  phase,
  className = "",
  children,
}: {
  running: boolean;
  progress: number;
  phase: Phase;
  className?: string;
  children: ReactNode;
}) {
  const kind = useFocusEffect();
  return (
    <div className={`relative ${className}`}>
      {kind !== "none" && <FocusEffectLayer kind={kind} running={running} progress={progress} phase={phase} />}
      <div className="relative h-full w-full">{children}</div>
    </div>
  );
}

/** A preview's ring drains over 20 s and starts again, so water and sand show their motion too. */
function usePreviewProgress(on: boolean) {
  const [p, setP] = useState(0.62);
  useEffect(() => {
    if (!on) return;
    const start = performance.now();
    const id = window.setInterval(() => setP(1 - (((performance.now() - start) / 20000) % 1)), 250);
    return () => window.clearInterval(id);
  }, [on]);
  return p;
}

/** Settings → Focus: pick the running effect, each tile a live preview on a small ring. */
export function FocusEffectPicker() {
  const m = useT();
  const kind = useFocusEffect();
  const reduced = useReducedMotion();
  const progress = usePreviewProgress(!reduced);
  return (
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-semibold text-zinc-100">{m.focusFx.title}</h3>
        <p className="text-xs leading-snug text-zinc-500">{m.focusFx.hint}</p>
      </div>
      <div role="radiogroup" aria-label={m.focusFx.title} className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {FOCUS_EFFECTS.map((k) => {
          const on = k === kind;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={m.focusFx.previewLabel(m.focusFx.kinds[k])}
              data-on={on}
              onClick={() => setFocusEffect(k)}
              className="flex min-w-0 flex-col items-center gap-1.5 rounded-[0.875rem] bg-[color-mix(in_oklab,var(--surface),var(--accent)_7%)] px-1 pb-2 pt-3 text-zinc-300 shadow-[var(--shadow-soft)] outline-2 outline-offset-0 outline-transparent transition-[outline-color,transform] duration-[var(--dur-small)] ease-[var(--ease-out)] active:scale-[0.97] data-[on=true]:text-zinc-50 data-[on=true]:outline-[var(--accent)] [outline-style:solid]"
            >
              <span className="relative grid place-items-center overflow-hidden p-2" aria-hidden>
                <TimerRing size={64} stroke={5} progress={progress} phase="focus">
                  {k !== "none" && <FocusEffectLayer kind={k} running progress={progress} phase="focus" />}
                </TimerRing>
              </span>
              <span className="max-w-full truncate text-[0.6875rem] font-semibold leading-tight">{m.focusFx.kinds[k]}</span>
            </button>
          );
        })}
      </div>
      <p className="min-h-[2.5em] text-xs leading-snug text-zinc-400" aria-live="polite">
        {reduced ? m.focusFx.reduced : m.focusFx.hints[kind]}
      </p>
    </section>
  );
}
