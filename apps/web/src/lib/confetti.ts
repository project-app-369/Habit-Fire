/**
 * A short confetti burst on a transparent canvas laid over the page (no dependency).
 * Two cannons from the bottom corners plus a light shower from the top; pieces are small
 * rectangles and discs that tumble, drift and fade. The canvas removes itself when done,
 * never takes a tap, and nothing plays with "reduce motion" turned on.
 */

export interface ConfettiOptions {
  /** Piece colours; defaults to the app accent plus a warm palette. */
  colors?: string[];
  /** Pieces in the full burst (a small burst uses about a third). */
  count?: number;
  /** "small" for badges, "big" for chapters. */
  size?: "small" | "big";
}

const PALETTE = ["#ff8a3d", "#f5b014", "#34c27a", "#3d9bff", "#a86bff", "#ff5d8f"];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vr: number;
  color: string;
  round: boolean;
  life: number;
  wobble: number;
}

function accent(): string | null {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  return v || null;
}

let active: HTMLCanvasElement | null = null;

/** Fires the burst. Returns false when it did not play (reduced motion, no canvas). */
export function fireConfetti(opts: ConfettiOptions = {}): boolean {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  active?.remove();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "95" });
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  active = canvas;
  ctx.scale(dpr, dpr);

  const big = opts.size !== "small";
  const total = opts.count ?? (big ? 150 : 50);
  const base = opts.colors?.length ? opts.colors : [accent(), ...PALETTE].filter((c): c is string => !!c);
  const scale = Math.max(0.7, Math.min(1.3, width / 700));
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const pieces: Piece[] = [];
  const add = (x: number, y: number, angle: number, speed: number, delay = 0) => {
    pieces.push({
      x,
      y,
      vx: Math.cos(angle) * speed * rand(0.6, 1),
      vy: Math.sin(angle) * speed * rand(0.6, 1),
      w: rand(6, 11) * scale,
      h: rand(4, 7) * scale,
      rot: rand(0, Math.PI * 2),
      vr: rand(-0.3, 0.3),
      color: base[Math.floor(Math.random() * base.length)]!,
      round: Math.random() < 0.3,
      life: -delay,
      wobble: rand(0, Math.PI * 2),
    });
  };
  const cannon = Math.round(total * 0.38);
  for (let i = 0; i < cannon; i++) {
    add(0, height, rand(-1.45, -0.95), rand(16, 26) * scale, rand(0, 6));
    add(width, height, rand(-2.2, -1.7), rand(16, 26) * scale, rand(0, 6));
  }
  for (let i = 0; i < total - cannon * 2; i++) add(rand(0, width), rand(-40, -10), Math.PI / 2, rand(1, 4), rand(8, 50));

  const gravity = 0.42 * scale;
  const drag = 0.985;
  const maxLife = big ? 190 : 130;
  let frame = 0;
  const step = () => {
    ctx.clearRect(0, 0, width, height);
    let alive = 0;
    for (const p of pieces) {
      p.life++;
      if (p.life < 0) {
        alive++;
        continue;
      }
      p.vx *= drag;
      p.vy = p.vy * drag + gravity;
      p.x += p.vx + Math.sin((p.life + p.wobble) / 7) * 0.7;
      p.y += p.vy;
      p.rot += p.vr;
      const fade = p.life > maxLife - 40 ? Math.max(0, (maxLife - p.life) / 40) : 1;
      if (fade <= 0 || p.y > height + 30) continue;
      alive++;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      // Pieces flip as they turn: squash the height with the rotation phase.
      const flip = Math.abs(Math.cos(p.life / 6 + p.wobble)) * 0.8 + 0.2;
      if (p.round) {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.w / 2, (p.w / 2) * flip, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, (-p.h / 2) * flip, p.w, p.h * flip);
      }
      ctx.restore();
    }
    if (alive > 0 && frame++ < maxLife + 70) requestAnimationFrame(step);
    else {
      canvas.remove();
      if (active === canvas) active = null;
    }
  };
  requestAnimationFrame(step);
  return true;
}
