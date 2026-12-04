"use client";

import { useSyncExternalStore } from "react";
import { EASE } from "@habit-fire/motion/tokens";

/**
 * Pomodoro running effects: five canvas animations drawn around (or inside) the timer ring while a
 * block runs. Kept apart from the timer code on purpose: FocusDock / the Focus tab only wrap their
 * ring in <FocusEffectFrame>, and Settings → Focus shows the picker with live previews.
 *
 * Geometry: the canvas is the ring's box grown by FX_BLEED on every side, so the ring's centre line
 * sits at radius R = side / 2 / (1 + 2 * FX_BLEED) * RING_R, where RING_R is where the stroke runs.
 */
export const FOCUS_EFFECTS = ["none", "ember", "wave", "orbit", "breath", "sand"] as const;
export type FocusEffectKind = (typeof FOCUS_EFFECTS)[number];
export const DEFAULT_EFFECT: FocusEffectKind = "ember";

/** How far the canvas reaches past the ring, as a share of the ring's size on each side. */
export const FX_BLEED = 0.12;
/** The ring's stroke runs a little inside its box (the stroke is ~3-5% of the size). */
const RING_R = 0.97;

// ---------- the saved choice (per device, like the other timer options) ----------

const KEY = "hf.focus.effect";
const listeners = new Set<() => void>();
let cache: FocusEffectKind | null = null;

function read(): FocusEffectKind {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY) as FocusEffectKind | null;
    cache = raw && (FOCUS_EFFECTS as readonly string[]).includes(raw) ? raw : DEFAULT_EFFECT;
  } catch {
    cache = DEFAULT_EFFECT;
  }
  return cache;
}

export function getFocusEffect(): FocusEffectKind {
  return typeof window === "undefined" ? DEFAULT_EFFECT : read();
}

export function setFocusEffect(kind: FocusEffectKind) {
  cache = kind;
  try {
    localStorage.setItem(KEY, kind);
  } catch {
    /* private mode: kept for this visit */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFocusEffect(): FocusEffectKind {
  return useSyncExternalStore(subscribe, getFocusEffect, () => DEFAULT_EFFECT);
}

// ---------- drawing ----------

/** What a frame needs to know. `progress` is the share of the block still to go (1 → 0). */
export interface FxState {
  progress: number;
  color: string;
}

export interface FxScene {
  /** Advance by `dt` seconds (0 for a still frame) and draw. `t` is seconds since the scene started. */
  frame(ctx: CanvasRenderingContext2D, side: number, t: number, dt: number, s: FxState): void;
}

/** cubic-bezier(x1, y1, x2, y2) evaluated at x, so canvas curves match the CSS motion tokens. */
function bezier([x1, y1, x2, y2]: readonly number[], x: number) {
  const at = (a: number, b: number, u: number) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < x) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}
const easeInOut = (x: number) => bezier(EASE.inOut, Math.min(1, Math.max(0, x)));

/**
 * The same colour at another opacity. Canvas gradients blend unpremultiplied, so fading to plain
 * "transparent" (transparent black) leaves a grey band; fade to the colour at alpha 0 instead.
 */
const parsed = new Map<string, [number, number, number]>();
let probe: CanvasRenderingContext2D | null = null;
export function withAlpha(color: string, a: number) {
  let rgb = parsed.get(color);
  if (!rgb) {
    probe ??= document.createElement("canvas").getContext("2d");
    rgb = [0, 0, 0];
    if (probe) {
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = "#000";
      probe.fillStyle = color;
      probe.fillRect(0, 0, 1, 1);
      const d = probe.getImageData(0, 0, 1, 1).data;
      rgb = [d[0]!, d[1]!, d[2]!];
    }
    parsed.set(color, rgb);
  }
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;
}

/** Centre and ring radius of a canvas of the given side. */
function geom(side: number) {
  const c = side / 2;
  const R = (side / 2 / (1 + 2 * FX_BLEED)) * RING_R;
  return { c, R, k: R / 100 };
}

/** A seeded random source, so still frames (reduced motion, paused) look the same every time. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Embers: sparks leave the ring and drift up, swaying, shrinking and flickering out. */
function ember(): FxScene {
  type P = { x: number; y: number; vx: number; vy: number; life: number; age: number; size: number; seed: number };
  const ps: P[] = [];
  const rand = rng(7);
  let carry = 0;
  let warmed = false;
  const spawn = (c: number, R: number, k: number) => {
    // Mostly from the upper half of the ring, the way flames lick upward.
    const a = -Math.PI / 2 + (rand() - 0.5) * Math.PI * 1.5;
    const r = R + (rand() - 0.5) * 6 * k;
    ps.push({
      x: c + Math.cos(a) * r,
      y: c + Math.sin(a) * r,
      vx: Math.cos(a) * 6 * k + (rand() - 0.5) * 8 * k,
      vy: -(18 + rand() * 26) * k,
      life: 1.3 + rand() * 1.4,
      age: 0,
      size: (1.3 + rand() * 2.2) * k,
      seed: rand() * 10,
    });
  };
  const step = (dt: number, c: number, R: number, k: number, t: number) => {
    carry += dt * 32;
    while (carry >= 1) {
      spawn(c, R, k);
      carry -= 1;
    }
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        ps.splice(i, 1);
        continue;
      }
      p.vx += Math.sin(t * 2.2 + p.seed) * 14 * k * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  };
  return {
    frame(ctx, side, t, dt, s) {
      const { c, R, k } = geom(side);
      if (!warmed) {
        // Start with a full fire, not an empty ring (also what a still frame shows).
        for (let i = 0; i < 75; i++) step(1 / 30, c, R, k, i / 30);
        warmed = true;
      }
      if (dt > 0) step(Math.min(dt, 0.1), c, R, k, t);
      ctx.save();
      // A soft warm halo along the ring that breathes a little.
      const flick = 0.5 + 0.5 * Math.sin(t * 3.1) * Math.sin(t * 1.7 + 1);
      ctx.globalAlpha = 0.22 + 0.12 * flick;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 10 * k;
      ctx.filter = `blur(${6 * k}px)`;
      ctx.beginPath();
      ctx.arc(c, c, R, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.filter = "none";
      ctx.fillStyle = s.color;
      for (const p of ps) {
        const u = p.age / p.life;
        const flicker = 0.75 + 0.25 * Math.sin(t * 18 + p.seed * 7);
        ctx.globalAlpha = Math.max(0, (1 - u) * (u < 0.12 ? u / 0.12 : 1) * 0.9 * flicker);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.3, p.size * (1 - u * 0.7)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
  };
}

/** Water: the ring holds water that drains with the time left, its surface rolling gently. */
function wave(): FxScene {
  let shown = -1;
  return {
    frame(ctx, side, t, dt, s) {
      const { c, R, k } = geom(side);
      const r = R - 7 * k;
      // Ease the level toward the target so a skipped second or a new block does not jump.
      shown = shown < 0 || dt === 0 ? s.progress : shown + (s.progress - shown) * Math.min(1, dt * 3);
      const level = c + r - 2 * r * Math.min(1, Math.max(0, shown));
      ctx.save();
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = s.color;
      const layers = [
        { a: 0.1, amp: 4.5, len: 1.15, speed: 1.1, off: 0 },
        { a: 0.16, amp: 3.2, len: 0.8, speed: -1.6, off: 2 },
      ];
      for (const L of layers) {
        ctx.globalAlpha = L.a;
        ctx.beginPath();
        ctx.moveTo(c - r, c + r);
        for (let x = -r; x <= r; x += 2 * k) {
          const y = level + Math.sin(x / (L.len * 40 * k) + t * L.speed + L.off) * L.amp * k + Math.sin(x / (26 * k) - t * 0.7) * 1.2 * k;
          ctx.lineTo(c + x, y);
        }
        ctx.lineTo(c + r, c + r);
        ctx.closePath();
        ctx.fill();
      }
      // A few bubbles rising through the water.
      ctx.globalAlpha = 0.22;
      for (let i = 0; i < 6; i++) {
        const cycle = (t * (0.18 + i * 0.03) + i * 0.37) % 1;
        const by = c + r - cycle * (c + r - level);
        if (by < level + 4 * k) continue;
        const bx = c + Math.sin(i * 2.4) * r * 0.55 + Math.sin(t * 1.3 + i) * 3 * k;
        ctx.beginPath();
        ctx.arc(bx, by, (1.2 + (i % 3) * 0.6) * k, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
  };
}

/** Orbit: three lights circle just outside the ring at different speeds, each with a fading tail. */
function orbit(): FxScene {
  const bodies = [
    { speed: 0.55, r: 1.075, size: 3.2, off: 0 },
    { speed: -0.36, r: 1.14, size: 2.3, off: 2.1 },
    { speed: 0.82, r: 1.03, size: 1.8, off: 4.2 },
  ];
  return {
    frame(ctx, side, t, _dt, s) {
      const { c, R, k } = geom(side);
      ctx.save();
      ctx.fillStyle = s.color;
      for (const b of bodies) {
        const head = b.off + t * b.speed * (Math.PI / 2);
        const dir = Math.sign(b.speed);
        const rr = R * b.r;
        // Tail: short stroked arcs, thinner and fainter further back.
        ctx.lineCap = "round";
        ctx.strokeStyle = s.color;
        const N = 18;
        for (let j = N; j > 0; j--) {
          const u = j / N;
          const a0 = head - dir * j * 0.05;
          const a1 = head - dir * (j - 1) * 0.05;
          ctx.globalAlpha = (1 - u) ** 1.5 * 0.8;
          ctx.lineWidth = b.size * 2 * k * (1 - u * 0.75);
          ctx.beginPath();
          ctx.arc(c, c, rr, Math.min(a0, a1), Math.max(a0, a1));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(c + Math.cos(head) * rr, c + Math.sin(head) * rr, b.size * k, 0, Math.PI * 2);
        ctx.fill();
        // Glow around the head.
        const hx = c + Math.cos(head) * rr;
        const hy = c + Math.sin(head) * rr;
        const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, b.size * 5 * k);
        g.addColorStop(0, withAlpha(s.color, 0.5));
        g.addColorStop(1, withAlpha(s.color, 0));
        ctx.globalAlpha = 1;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(hx, hy, b.size * 5 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = s.color;
      }
      ctx.restore();
    },
  };
}

/** Breath: a halo that swells for 4 s and settles for 4 s (the motion tokens' in-out curve). */
function breath(): FxScene {
  return {
    frame(ctx, side, t, dt, s) {
      const { c, R, k } = geom(side);
      const cyc = (t % 8) / 8;
      // Still frame: halfway in, so the halo is visible.
      const b = dt === 0 && t === 0 ? 0.6 : cyc < 0.5 ? easeInOut(cyc * 2) : 1 - easeInOut((cyc - 0.5) * 2);
      ctx.save();
      const outer = R * (1.03 + 0.17 * b);
      const g = ctx.createRadialGradient(c, c, R * 0.86, c, c, outer);
      g.addColorStop(0, withAlpha(s.color, 0));
      g.addColorStop(0.35, withAlpha(s.color, 1));
      g.addColorStop(1, withAlpha(s.color, 0));
      ctx.globalAlpha = 0.12 + 0.26 * b;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c, c, outer, 0, Math.PI * 2);
      ctx.fill();
      // A faint inner disc that fills as you breathe in.
      ctx.globalAlpha = 0.03 + 0.07 * b;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(c, c, (R - 8 * k) * (0.82 + 0.18 * b), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  };
}

/** Sand: grains fall from the top of the ring and pile up as the block goes by, like an hourglass. */
function sand(): FxScene {
  type G = { x: number; y: number; vy: number; drift: number };
  const grains: G[] = [];
  const rand = rng(11);
  let carry = 0;
  let shown = -1;
  return {
    frame(ctx, side, t, dt, s) {
      const { c, R, k } = geom(side);
      const r = R - 7 * k;
      shown = shown < 0 || dt === 0 ? 1 - s.progress : shown + (1 - s.progress - shown) * Math.min(1, dt * 3);
      const filled = Math.min(1, Math.max(0, shown));
      // Pile: a mound, highest in the middle. At 0 a thin layer still shows where it lands.
      const base = c + r - Math.max(4 * k, 2 * r * filled * 0.92);
      const mound = Math.min(r * 0.22, 6 * k + r * 0.3 * Math.sin(Math.PI * Math.min(1, filled * 1.4)));
      const surface = (x: number) => base - mound * Math.max(0, 1 - (x / (r * 0.95)) ** 2);
      ctx.save();
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = s.color;
      ctx.globalAlpha = 0.17;
      ctx.beginPath();
      ctx.moveTo(c - r, c + r);
      for (let x = -r; x <= r; x += 2 * k) ctx.lineTo(c + x, surface(x));
      ctx.lineTo(c + r, c + r);
      ctx.closePath();
      ctx.fill();
      // Speckle on the pile so it reads as sand, not water.
      const speck = rng(3);
      ctx.globalAlpha = 0.22;
      for (let i = 0; i < 70; i++) {
        const x = (speck() * 2 - 1) * r;
        const y = surface(x) + speck() * (c + r - surface(x));
        ctx.fillRect(c + x, y, 1.1 * k, 1.1 * k);
      }
      if (filled < 1) {
        if (dt > 0) {
          carry += Math.min(dt, 0.1) * 40;
          while (carry >= 1) {
            grains.push({ x: (rand() - 0.5) * 3 * k, y: c - r, vy: 20 * k + rand() * 20 * k, drift: (rand() - 0.5) * 10 * k });
            carry -= 1;
          }
          for (let i = grains.length - 1; i >= 0; i--) {
            const g = grains[i]!;
            g.vy += 260 * k * dt;
            g.y += g.vy * dt;
            g.x += g.drift * dt;
            if (g.y >= surface(g.x)) grains.splice(i, 1);
          }
        }
        // The stream: a thin column with grains on it.
        const top = surface(0);
        const lg = ctx.createLinearGradient(0, c - r, 0, top);
        lg.addColorStop(0, withAlpha(s.color, 0));
        lg.addColorStop(1, withAlpha(s.color, 1));
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = lg;
        ctx.fillRect(c - 0.6 * k, c - r, 1.2 * k, Math.max(0, top - (c - r)));
        ctx.fillStyle = s.color;
        ctx.globalAlpha = 0.4;
        for (const g of grains) ctx.fillRect(c + g.x - 0.7 * k, g.y, 1.4 * k, 1.4 * k);
        // A small puff where it lands.
        ctx.globalAlpha = 0.25 + 0.1 * Math.sin(t * 9);
        ctx.beginPath();
        ctx.ellipse(c, top, 5 * k, 1.6 * k, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
  };
}

export function makeScene(kind: Exclude<FocusEffectKind, "none">): FxScene {
  switch (kind) {
    case "ember":
      return ember();
    case "wave":
      return wave();
    case "orbit":
      return orbit();
    case "breath":
      return breath();
    case "sand":
      return sand();
  }
}
