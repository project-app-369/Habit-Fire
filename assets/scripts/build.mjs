#!/usr/bin/env node
/**
 * HabitFire asset generator: low-poly 3D, rendered to animated SVG.
 *
 * Every model is built here from a few low-poly primitives (boxes, prisms/cones,
 * icospheres, gems, extruded shapes). A tiny renderer projects them with a fixed
 * camera, flat-shades every face from one light, sorts faces back to front and
 * writes one <path> per face. Moving parts become <g> groups animated with CSS
 * keyframes inside the SVG (they play in <img>, inline SVG and CSS backgrounds,
 * and stop when the viewer prefers reduced motion).
 *
 * Outputs (all committed, regenerate with `pnpm assets:build`):
 *   assets/svg/<category>/<key>.svg   individual files
 *   assets/manifest.json              keys, names, sizes, files, animations, map nodes
 *   assets/index.ts                   typed module with the SVG markup inlined (web + Expo)
 *   assets/preview.html               self-contained gallery
 *
 * Flame-skin colours and weekly boss names come from @habit-fire/core so the art
 * always matches the catalog. Build core first (`pnpm --filter @habit-fire/core build`).
 */
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

let core;
try {
  const corePath = process.env.HABITFIRE_CORE
    ? pathToFileURL(process.env.HABITFIRE_CORE).href
    : new URL("../../packages/core/dist/index.js", import.meta.url).href;
  core = await import(corePath);
} catch {
  console.error("Could not load @habit-fire/core. Run `pnpm --filter @habit-fire/core build` first.");
  process.exit(1);
}
const { SHOP_ITEMS, WEEKLY_BOSSES, DEFAULT_FLAME_SKIN } = core;

/* ------------------------------------------------------------------ palette */

const PALETTE = {
  obsidian: "#0b0c10",
  slag: "#262936",
  ash: "#3f3f46",
  ashLight: "#71717a",
  bone: "#e7e2d8",
  white: "#fff7ed",
  ember: "#ff6b2c",
  emberDeep: "#c2410c",
  gold: "#ffb84d",
  goldPale: "#fde68a",
  inferno: "#38bdf8",
  infernoDeep: "#0369a1",
  ice: "#a5f3fc",
  violet: "#a855f7",
  violetDeep: "#6b21a8",
  verdant: "#22c55e",
  red: "#ef4444",
  redDeep: "#7f1d1d",
  skin: "#f2c6a0",
  leather: "#8a4b1c",
  wood: "#5b2e0e",
  steel: "#cbd5e1",
  steelDark: "#64748b",
  lava: "#ff7a1a",
  dirt: "#6b4a2b",
  rock: "#4b4f5c",
  ground: "#2c2f3b",
};
const C = PALETTE;

/* --------------------------------------------------------------- vec / rng */

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const rad = (d) => (d * Math.PI) / 180;

function rng(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ meshes */

/** Newell normal of a polygon (works for any planar-ish polygon, any vertex count). */
function newell(pts) {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return norm([x, y, z]);
}

/** A mesh: vertices, faces (index lists), a colour, and whether it glows. */
const mesh = (v, f, color, opts = {}) => ({ v, f, color, emissive: false, opacity: 1, ...opts });

/*
 * Level of detail. Models are written as chunky low-poly primitives; the primitives then add
 * polygons until each curved facet is about EDGE_PX on screen, so a head or a boss belly reads as
 * round at the size it is drawn while tiny parts (eyes, sparks, map props) stay cheap. PXU is the
 * on-screen pixels per world unit of the asset being built and is set per category before its
 * scenes are made. Pass `lod: false` to a primitive to keep it exactly as written,
 * or (spheres) a number to cap how many extra subdivision levels it may get.
 */
let PXU = 45;
const EDGE_PX = 7;
const MAX_SEG = 24;
const MAX_ICO_DETAIL = 2;

/** Segment count for a ring of radius r: a multiple of the authored count, so authored vertices stay put. */
function lodSeg(r, seg, opts = {}) {
  if (opts.lod === false || seg < 5) return seg; // 3- and 4-sided cones are spikes and arrowheads, not round things
  const want = (2 * Math.PI * r * PXU) / EDGE_PX;
  const k = Math.max(1, Math.min(Math.floor(MAX_SEG / seg), Math.ceil(want / seg)));
  return seg * k;
}

/** Sorts the vertex indices of a planar convex face into a ring around `n`. */
function ringAround(v, idx, n) {
  const c = idx.reduce((acc, i) => add(acc, v[i]), [0, 0, 0]).map((x) => x / idx.length);
  const u = norm(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const w = cross(n, u);
  return [...idx].sort((a, b) => {
    const pa = sub(v[a], c);
    const pb = sub(v[b], c);
    return Math.atan2(dot(pa, w), dot(pa, u)) - Math.atan2(dot(pb, w), dot(pb, u));
  });
}

/** Makes every face of a (roughly) convex mesh wind outward. */
function orient(m) {
  const c = m.v.reduce((acc, p) => add(acc, p), [0, 0, 0]).map((x) => x / m.v.length);
  m.f = m.f.map((face) => {
    const pts = face.map((i) => m.v[i]);
    const fc = pts.reduce((acc, p) => add(acc, p), [0, 0, 0]).map((x) => x / pts.length);
    return dot(newell(pts), sub(fc, c)) < 0 ? [...face].reverse() : face;
  });
  return m;
}

/** Box with softly chamfered edges (26 faces) once it is big enough on screen for the bevel to show. */
function box(w, h, d, color, opts = {}) {
  const [x, y, z] = [w / 2, h / 2, d / 2];
  const b = opts.lod === false ? 0 : Math.min(Math.min(w, h, d) * 0.18, 1.6 / PXU);
  if (b * PXU < 0.6) {
    const v = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
    const f = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]];
    return orient(mesh(v, f, color, { convex: true, ...opts }));
  }
  // Each corner splits into three vertices, one pulled in along each pair of the other axes.
  const half = [x, y, z];
  const v = [];
  const at = new Map();
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1])
        for (let a = 0; a < 3; a++) {
          const s = [sx, sy, sz];
          at.set(`${sx}${sy}${sz}${a}`, v.length);
          v.push(s.map((sg, i) => sg * (i === a ? half[i] : half[i] - b)));
        }
  const id = (s, a) => at.get(`${s[0]}${s[1]}${s[2]}${a}`);
  const corners = [-1, 1].flatMap((sx) => [-1, 1].flatMap((sy) => [-1, 1].map((sz) => [sx, sy, sz])));
  const f = [];
  for (let a = 0; a < 3; a++)
    for (const sg of [-1, 1]) {
      const n = [0, 0, 0];
      n[a] = sg;
      f.push(ringAround(v, corners.filter((c) => c[a] === sg).map((c) => id(c, a)), n));
    }
  for (let a = 0; a < 3; a++) {
    const [p, q] = [0, 1, 2].filter((i) => i !== a);
    for (const sp of [-1, 1])
      for (const sq of [-1, 1]) {
        const n = [0, 0, 0];
        n[p] = sp;
        n[q] = sq;
        const cs = corners.filter((c) => c[p] === sp && c[q] === sq);
        f.push(ringAround(v, cs.flatMap((c) => [id(c, p), id(c, q)]), norm(n)));
      }
  }
  for (const c of corners) f.push([id(c, 0), id(c, 1), id(c, 2)]);
  return orient(mesh(v, f, color, { convex: true, ...opts }));
}

/**
 * Cylinder / cone / frustum. rTop = 0 gives a cone. `seg` is the authored (low-poly) side count;
 * the level of detail multiplies it, and the hand-cut jitter is drawn per authored vertex and
 * blended across the new ones so a rounder shape keeps the same silhouette.
 */
function prism(rTop, rBot, h, seg, color, opts = {}) {
  const rand = rng(opts.seed ?? `${rTop}${rBot}${h}${seg}`);
  const j = opts.jitter ?? 0;
  const phase = rad(opts.phase ?? 0);
  const n = lodSeg(Math.max(rTop, rBot), seg, opts);
  const k = n / seg;
  const v = [];
  const ring = (r, y) => {
    const start = v.length;
    const jr = [];
    const jy = [];
    for (let i = 0; i < seg; i++) {
      jr.push((rand() - 0.5) * 2 * j);
      jy.push((rand() - 0.5) * j * h);
    }
    for (let i = 0; i < n; i++) {
      const a = phase + (i / n) * Math.PI * 2;
      const i0 = Math.floor(i / k);
      const i1 = (i0 + 1) % seg;
      const t = (i % k) / k;
      const rr = r * (1 + jr[i0] * (1 - t) + jr[i1] * t);
      v.push([Math.cos(a) * rr, y + jy[i0] * (1 - t) + jy[i1] * t, Math.sin(a) * rr]);
    }
    return start;
  };
  const b = ring(rBot, -h / 2);
  const f = [];
  if (rTop === 0) {
    const apex = v.length;
    v.push([0, h / 2, 0]);
    for (let i = 0; i < n; i++) f.push([b + i, b + ((i + 1) % n), apex]);
  } else {
    const t = ring(rTop, h / 2);
    for (let i = 0; i < n; i++) f.push([b + i, b + ((i + 1) % n), t + ((i + 1) % n), t + i]);
    f.push(Array.from({ length: n }, (_, i) => t + i));
  }
  if (rBot > 0) f.push(Array.from({ length: n }, (_, i) => b + i));
  return orient(mesh(v, f, color, { convex: true, ...opts }));
}

const ICO_V = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  return [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
})();
const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];

/** Splits every triangle in four. `place(a, b)` positions the new midpoint vertex. */
function subdivide(v, f, place) {
  const cache = new Map();
  const mid = (a, b) => {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (!cache.has(k)) {
      v.push(place(v[a], v[b]));
      cache.set(k, v.length - 1);
    }
    return cache.get(k);
  };
  return f.flatMap(([a, b, c]) => {
    const ab = mid(a, b);
    const bc = mid(b, c);
    const ca = mid(c, a);
    return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]];
  });
}

/**
 * Sphere: an icosahedron (optionally subdivided once) with radial jitter for a hand-cut look.
 * That jittered shape is the authored cage; the level of detail then subdivides it further,
 * placing each new vertex on the ray through the edge midpoint at the mean radius of its ends,
 * which rounds the surface out without adding new lumps.
 */
function ico(r, color, opts = {}) {
  let v = ICO_V.map((p) => [...p]);
  let f = ICO_F.map((x) => [...x]);
  const base = opts.detail ? 1 : 0;
  if (base) f = subdivide(v, f, (a, b) => norm(add(a, b)));
  const rand = rng(opts.seed ?? `ico${r}`);
  const j = opts.jitter ?? 0.08;
  v = v.map((p) => p.map((x) => x * r * (1 + (rand() - 0.5) * 2 * j)));
  if (opts.lod !== false) {
    const edgePx = (1.05 * r * PXU) / 2 ** base;
    const cap = typeof opts.lod === "number" ? opts.lod : MAX_ICO_DETAIL - base; // a number caps the extra levels
    const extra = Math.max(0, Math.min(cap, Math.ceil(Math.log2(edgePx / EDGE_PX))));
    for (let i = 0; i < extra; i++) f = subdivide(v, f, (a, b) => norm(add(a, b)).map((x) => (x * (len(a) + len(b))) / 2));
  }
  return orient(mesh(v, f, color, { convex: true, ...opts }));
}

/** Bipyramid crystal. */
function gem(r, hTop, hBot, seg, color, opts = {}) {
  const v = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2 + rad(opts.phase ?? 0);
    v.push([Math.cos(a) * r, 0, Math.sin(a) * r]);
  }
  v.push([0, hTop, 0], [0, -hBot, 0]);
  const f = [];
  for (let i = 0; i < seg; i++) {
    f.push([i, (i + 1) % seg, seg]);
    f.push([i, (i + 1) % seg, seg + 1]);
  }
  return orient(mesh(v, f, color, { convex: true, ...opts }));
}

/**
 * Extrudes a 2D outline (x, y) along z. Handles concave outlines. Once it is thick enough on
 * screen, the front and back edges get a small bevel that catches the light.
 */
function extrude(pts, depth, color, opts = {}) {
  let p = pts;
  const area = p.reduce((s, a, i) => s + (a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1]), 0);
  if (area < 0) p = [...p].reverse(); // counter-clockwise
  const n = p.length;
  const d = depth / 2;
  const minEdge = Math.min(...p.map((a, i) => Math.hypot(p[(i + 1) % n][0] - a[0], p[(i + 1) % n][1] - a[1])));
  const b = opts.lod === false ? 0 : Math.min(depth * 0.25, minEdge * 0.35, 1.6 / PXU);
  const inward = (i) => {
    const a = p[i];
    const c = p[(i + 1) % n];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    return [-(c[1] - a[1]) / l, (c[0] - a[0]) / l];
  };
  const inset = p.map((pt, i) => {
    const n1 = inward((i - 1 + n) % n);
    const n2 = inward(i);
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    let m = [(n1[0] + n2[0]) / Math.max(k, 0.16), (n1[1] + n2[1]) / Math.max(k, 0.16)];
    const ml = Math.hypot(m[0], m[1]);
    if (ml > 2.5) m = [(m[0] / ml) * 2.5, (m[1] / ml) * 2.5];
    return [pt[0] + m[0] * b, pt[1] + m[1] * b];
  });
  const bevel = b * PXU >= 0.6;
  const layers = bevel
    ? [[inset, d, 1], [p, d - b, 0], [p, -(d - b), 0], [inset, -d, -1]]
    : [[p, d, 0], [p, -d, 0]];
  const v = layers.flatMap(([ring, z]) => ring.map(([x, y]) => [x, y, z]));
  const last = (layers.length - 1) * n;
  const f = [Array.from({ length: n }, (_, i) => i), Array.from({ length: n }, (_, i) => last + (n - 1 - i))];
  for (let L = 0; L < layers.length - 1; L++) {
    const tilt = layers[L][2] + layers[L + 1][2];
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      let face = [L * n + i, L * n + k, (L + 1) * n + k, (L + 1) * n + i];
      const [ax, ay] = p[i];
      const [bx, by] = p[k];
      const out = [by - ay, -(bx - ax), tilt * Math.hypot(bx - ax, by - ay)];
      if (dot(newell(face.map((q) => v[q])), out) < 0) face = face.reverse();
      f.push(face);
    }
  }
  return mesh(v, f, color, opts);
}

/** Scale (number or [x,y,z]) -> rotate X, Y, Z (degrees) -> translate. */
function tf(m, { s = 1, r = [0, 0, 0], t = [0, 0, 0] } = {}) {
  const sc = typeof s === "number" ? [s, s, s] : s;
  const [rx, ry, rz] = r.map(rad);
  const v = m.v.map(([x, y, z]) => {
    x *= sc[0];
    y *= sc[1];
    z *= sc[2];
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    return [x + t[0], y + t[1], z + t[2]];
  });
  const flip = sc[0] * sc[1] * sc[2] < 0;
  return { ...m, v, f: flip ? m.f.map((x) => [...x].reverse()) : m.f };
}

/** Mirror a list of meshes across x = 0. */
const mirror = (ms) => ms.map((m) => tf(m, { s: [-1, 1, 1] }));

/* ------------------------------------------------------------------ render */

function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgbHex = (c) => "#" + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
const LIGHT = norm([-0.45, 0.8, 0.55]);
const r1 = (x) => Math.round(x * 10) / 10;

/**
 * Renders a scene to SVG.
 * scene = { parts: [{ meshes, anim?: Anim[], pivot?: [x,y,z], z?: number }], root?: Anim[], shadow?: {r, y} }
 * A mesh's `bias` pushes its faces forward in the depth sort (a belly patch sunk into a body).
 * Anim = { type: "bob"|"sway"|"scale"|"pulse"|"spin"|"fall"|"rise", ... }
 */
function render(key, scene, { size, yaw = -28, pitch = 16, pad = 0.08, title, unit, anchor = [0, 0, 0], anchorPx }) {
  const W = size[0];
  const H = size[1];
  const cy = Math.cos(rad(yaw));
  const sy = Math.sin(rad(yaw));
  const cp = Math.cos(rad(pitch));
  const sp = Math.sin(rad(pitch));
  const cam = ([x, y, z]) => {
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
  };

  // Shadow ellipse on the ground plane.
  const shadowPts = scene.shadow
    ? Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return cam([Math.cos(a) * scene.shadow.r, scene.shadow.y ?? 0, Math.sin(a) * scene.shadow.r * 0.8]);
      })
    : null;

  const parts = scene.parts.map((part, pi) => {
    const faces = [];
    let zsum = 0;
    let zn = 0;
    for (const m of part.meshes) {
      const cv = m.v.map(cam);
      for (const p of cv) {
        zsum += p[2];
        zn++;
      }
      for (const face of m.f) {
        const pts = face.map((i) => cv[i]);
        const n = newell(pts);
        if (n[2] <= 1e-4) continue;
        // Light is quantised into bands: neighbouring facets of a smooth surface then share a
        // colour and can share one <path>, which keeps the extra polygons cheap to repaint.
        const d = Math.round(Math.max(0, dot(n, LIGHT)) * (m.emissive ? 10 : 28)) / (m.emissive ? 10 : 28);
        const base = hexRgb(m.color);
        const k = m.emissive ? 0.9 + 0.2 * Math.max(0, d) : 0.34 + 0.78 * Math.max(0, d);
        const lift = m.emissive ? 0 : Math.max(0, d) ** 6 * 40; // a touch of highlight
        const col = rgbHex(base.map((c) => c * k + lift));
        faces.push({ pts, depth: pts.reduce((s, p) => s + p[2], 0) / pts.length + (m.bias ?? 0), col, opacity: m.opacity, mesh: m.convex ? m : null });
      }
    }
    faces.sort((a, b) => a.depth - b.depth);
    return { ...part, faces, depth: part.z ?? zsum / Math.max(1, zn), index: pi };
  });

  // Fit to the canvas.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (p) => {
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minY = Math.min(minY, -p[1]);
    maxY = Math.max(maxY, -p[1]);
  };
  for (const p of parts) for (const f of p.faces) f.pts.forEach(grow);
  if (shadowPts) shadowPts.forEach(grow);
  let scale = Math.min((W * (1 - 2 * pad)) / (maxX - minX), (H * (1 - 2 * pad)) / (maxY - minY));
  let ox = W / 2 - ((minX + maxX) / 2) * scale;
  let oy = H / 2 - ((minY + maxY) / 2) * scale;
  if (unit) {
    // Fixed scale (e.g. flame stages that must grow from one icon to the next).
    const a = cam(anchor);
    scale = unit;
    ox = anchorPx[0] - a[0] * scale;
    oy = anchorPx[1] + a[1] * scale;
  }
  const scr = (p) => [r1(p[0] * scale + ox), r1(-p[1] * scale + oy)];
  const pathOf = (pts) => "M" + pts.map((p) => scr(p).join(" ")).join("L") + "Z";
  // Compact face path: tenths of a pixel, relative moves, no spaces before minus signs.
  // Returns "" for faces that round away to nothing.
  const num = (t) => {
    const a = Math.abs(t);
    const s = a < 10 ? (a ? `.${a}` : "0") : a % 10 ? `${Math.floor(a / 10)}.${a % 10}` : `${a / 10}`;
    return t < 0 ? `-${s}` : s;
  };
  const seq = (ns) => ns.map((x, i) => (i && !x.startsWith("-") ? " " : "") + x).join("");
  const facePath = (pts) => {
    const q = [];
    for (const p of pts) {
      const [x, y] = scr(p).map((c) => Math.round(c * 10));
      const prev = q[q.length - 1];
      if (!prev || prev[0] !== x || prev[1] !== y) q.push([x, y]);
    }
    if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop();
    if (q.length < 3) return "";
    const area = q.reduce((s, a, i) => s + a[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * a[1], 0);
    if (Math.abs(area) < 4) return ""; // under 0.02 px²
    const out = [num(q[0][0]), num(q[0][1])];
    for (let i = 1; i < q.length; i++) out.push(num(q[i][0] - q[i - 1][0]), num(q[i][1] - q[i - 1][1]));
    return `M${num(q[0][0])}${q[0][1] < 0 ? "" : " "}${num(q[0][1])}l${seq(out.slice(2))}z`;
  };

  // CSS animations.
  const css = [];
  let ai = 0;
  const animNames = new Set();
  const wrap = (inner, anims) => {
    let out = inner;
    for (const a of anims ?? []) {
      const cls = `${key.replace(/[^a-z0-9]/gi, "")}${ai++}`;
      const pv = a.pivot ? scr(cam(a.pivot)) : [W / 2, H / 2];
      const amp = (a.amp ?? 0) * scale;
      let frames;
      switch (a.type) {
        case "bob":
          frames = `0%,100%{transform:translateY(0)}50%{transform:translateY(${r1(-amp)}px)}`;
          break;
        case "sway":
          frames = `0%,100%{transform:rotate(${-a.deg}deg)}50%{transform:rotate(${a.deg}deg)}`;
          break;
        case "scale":
          frames = `0%,100%{transform:scale(${(a.from ?? [1, 1]).join(",")})}50%{transform:scale(${a.to.join(",")})}`;
          break;
        case "pulse":
          frames = `0%,100%{opacity:1}50%{opacity:${a.min ?? 0.55}}`;
          break;
        case "spin":
          frames = `to{transform:rotate(360deg)}`;
          break;
        case "fall":
          frames = `0%{transform:translateY(0);opacity:0}20%{opacity:1}100%{transform:translateY(${r1(amp)}px);opacity:0}`;
          break;
        case "rise":
          frames = `0%{transform:translate(0,0) scale(.6);opacity:0}25%{opacity:1}100%{transform:translate(${r1((a.dx ?? 0) * scale)}px,${r1(-amp)}px) scale(1);opacity:0}`;
          break;
        default:
          throw new Error(`unknown anim ${a.type}`);
      }
      const timing = a.type === "spin" || a.type === "fall" || a.type === "rise" ? "linear" : "ease-in-out";
      css.push(
        `.${cls}{transform-box:view-box;transform-origin:${pv[0]}px ${pv[1]}px;animation:${cls}k ${a.dur ?? 2}s ${timing} ${a.delay ?? 0}s infinite}@keyframes ${cls}k{${frames}}`,
      );
      animNames.add(a.type);
      out = `<g class="${cls}">${out}</g>`;
    }
    return out;
  };

  const partSvg = [...parts]
    .sort((a, b) => a.depth - b.depth || a.index - b.index)
    .map((p) => {
      // One <path> per run of same-coloured opaque faces (all front-facing, so they share a
      // winding and union cleanly); translucent faces stay separate so they blend as before.
      // A face may also join an earlier run of its colour when nothing drawn since that run
      // overlaps it on screen, since moving it down the stack then changes nothing. Front faces
      // of one convex mesh never overlap each other; anything else gets a bounding-box check and
      // then a separating-axis test on the projected polygons.
      const runs = [];
      const apart = (a, b) => {
        if (a.bb[0] >= b.bb[2] || b.bb[0] >= a.bb[2] || a.bb[1] >= b.bb[3] || b.bb[1] >= a.bb[3]) return true;
        for (const poly of [a.sp, b.sp])
          for (let i = 0; i < poly.length; i++) {
            const p0 = poly[i];
            const p1 = poly[(i + 1) % poly.length];
            const ax = [p0[1] - p1[1], p1[0] - p0[0]];
            const pa = a.sp.map((q) => q[0] * ax[0] + q[1] * ax[1]);
            const pb = b.sp.map((q) => q[0] * ax[0] + q[1] * ax[1]);
            const l = Math.hypot(ax[0], ax[1]) || 1;
            if (Math.min(...pb) - Math.max(...pa) >= -0.3 * l || Math.min(...pa) - Math.max(...pb) >= -0.3 * l) return true;
          }
        return false;
      };
      for (const f of p.faces) {
        const d = facePath(f.pts);
        if (!d) continue;
        const sp = f.pts.map(scr);
        const item = { sp, mesh: f.mesh, bb: [Math.min(...sp.map((q) => q[0])), Math.min(...sp.map((q) => q[1])), Math.max(...sp.map((q) => q[0])), Math.max(...sp.map((q) => q[1]))] };
        const clear = (o) => (item.mesh && o.mesh === item.mesh) || apart(o, item);
        let target = null;
        if (f.opacity === 1) {
          for (let i = runs.length - 1; i >= 0; i--) {
            const r = runs[i];
            if (r.col === f.col && r.opacity === 1) {
              target = r;
              break;
            }
            if (!r.items.every(clear)) break;
          }
        }
        if (target) {
          target.d += d;
          target.items.push(item);
        } else runs.push({ col: f.col, opacity: f.opacity, d, items: [item] });
      }
      const body = runs
        .map((r) => `<path fill="${r.col}" stroke="${r.col}"${r.opacity < 1 ? ` opacity="${r.opacity}"` : ""} d="${r.d}"/>`)
        .join("");
      return wrap(body, p.anim);
    })
    .join("");

  const shadow = shadowPts
    ? wrap(`<path fill="#000" opacity=".35" d="${pathOf(shadowPts)}"/>`, scene.shadowAnim)
    : "";
  const glow = scene.glow
    ? (() => {
        const [gx, gy] = scr(cam(scene.glow.at));
        const gr = r1(Math.max(4, Math.min(scene.glow.r * scale, gx, W - gx, gy, H - gy)));
        return `<defs><radialGradient id="${key}g"><stop offset="0" stop-color="${scene.glow.color}" stop-opacity=".55"/><stop offset="1" stop-color="${scene.glow.color}" stop-opacity="0"/></radialGradient></defs>${wrap(`<circle cx="${gx}" cy="${gy}" r="${gr}" fill="url(#${key}g)"/>`, scene.glowAnim)}`;
      })()
    : "";
  const body = `${glow}${shadow}${wrap(partSvg, scene.root)}`;
  const style = css.length ? `<style>${css.join("")}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" stroke-width=".5" stroke-linejoin="round"><title>${title}</title>${style}${body}</svg>`;
  return { svg, width: W, height: H, animations: [...animNames], project: (p) => scr(cam(p)), scale, faces: parts.reduce((s, p) => s + p.faces.length, 0) };
}

/* -------------------------------------------------------------- characters */

const part = (meshes, extra = {}) => ({ meshes: meshes.flat(), ...extra });

/** Shared low-poly hero rig. Height ~2.3 units, feet on y = 0, facing +z. */
function heroRig(c) {
  const legs = [-1, 1].flatMap((sx) => [
    tf(box(0.26, 0.55, 0.3, c.legs), { t: [sx * 0.17, 0.36, 0] }),
    tf(box(0.32, 0.18, 0.4, c.feet), { t: [sx * 0.17, 0.09, 0.04] }),
  ]);
  const torso = [
    tf(prism(0.4, 0.33, 0.78, 6, c.clothes, { phase: 30 }), { t: [0, 1.02, 0] }),
    tf(prism(0.37, 0.37, 0.12, 6, c.accent, { phase: 30 }), { t: [0, 0.7, 0] }),
  ];
  const head = [tf(ico(0.36, C.skin, { seed: "head", jitter: 0.05 }), { s: [1, 1.05, 1], t: [0, 1.72, 0] })];
  const eyes = [-1, 1].map((sx) => tf(box(0.07, 0.09, 0.04, c.eyes ?? C.obsidian, { emissive: Boolean(c.eyes) }), { t: [sx * 0.13, 1.74, 0.34] }));
  const arm = (sx) => [
    tf(box(0.17, 0.6, 0.2, c.clothes), { r: [0, 0, sx * 10], t: [sx * 0.5, 1.02, 0] }),
    tf(ico(0.11, C.skin, { seed: `hand${sx}` }), { t: [sx * 0.56, 0.68, 0.02] }),
  ];
  return { legs, torso, head, eyes, armL: arm(-1), armR: arm(1) };
}

function heroScene(c, extras) {
  const r = heroRig(c);
  const parts = [
    part(r.legs),
    part(r.torso),
    part(r.armL),
    part(r.armR),
    part(r.head),
    part(r.eyes, { z: 9 }),
    ...extras,
  ];
  return {
    parts,
    root: [{ type: "bob", amp: 0.05, dur: 2.4 }],
    shadow: { r: 0.62 },
    shadowAnim: [{ type: "scale", to: [0.92, 0.92], dur: 2.4, pivot: [0, 0, 0] }],
  };
}

const HAND_R = [0.56, 0.68, 0.02];
const HAND_L = [-0.56, 0.68, 0.02];

const HEROES = [
  {
    key: "forgewright",
    name: "Forgewright",
    description: "Craft hero. Hammers raw effort into finished work.",
    attribute: "craft",
    scene: () => heroScene({ legs: C.steelDark, feet: C.wood, clothes: C.leather, accent: C.ember }, [
      part([tf(prism(0.2, 0.4, 0.26, 7, C.wood, { seed: "fwhair" }), { t: [0, 2.02, -0.03] }), tf(prism(0.385, 0.385, 0.08, 8, C.ember), { t: [0, 1.9, 0] })]),
      part([tf(box(0.5, 0.62, 0.05, C.wood), { t: [0, 0.86, 0.36] })], { z: 5 }),
      part([tf(prism(0.11, 0.06, 0.25, 6, C.leather), { t: [0, 1.5, 0.32], r: [70, 0, 0] })], { z: 9 }), // beard
      part(
        [tf(prism(0.045, 0.045, 0.95, 6, C.wood), { t: [0.58, 1.02, 0.05] }), tf(box(0.42, 0.24, 0.24, C.steel), { t: [0.58, 1.5, 0.05] }), tf(box(0.1, 0.26, 0.26, C.steelDark), { t: [0.82, 1.5, 0.05] })],
        { anim: [{ type: "sway", deg: 7, dur: 2.4, pivot: HAND_R }], z: 10 },
      ),
    ]),
  },
  {
    key: "ironheart",
    name: "Ironheart",
    description: "Vitality hero. Shield up, never skips a rep.",
    attribute: "vitality",
    scene: () => heroScene({ legs: C.steelDark, feet: C.slag, clothes: C.red, accent: C.gold }, [
      part([tf(prism(0.3, 0.41, 0.34, 6, C.steel, { phase: 30 }), { t: [0, 2.0, 0] }), tf(prism(0, 0.09, 0.32, 5, C.red), { t: [0, 2.32, -0.05] })]),
      part(
        [
          tf(prism(0.46, 0.46, 0.06, 6, C.steel, { phase: 30 }), { r: [90, 0, 0], t: [-0.7, 1.0, 0.2] }),
          tf(prism(0.38, 0.38, 0.08, 6, C.red, { phase: 30 }), { r: [90, 0, 0], t: [-0.7, 1.0, 0.24] }),
          tf(ico(0.1, C.gold, { seed: "boss" }), { t: [-0.7, 1.0, 0.3] }),
        ],
        { z: 10, anim: [{ type: "bob", amp: 0.03, dur: 2.4, delay: 0.3 }] },
      ),
      part(
        [tf(box(0.08, 0.95, 0.03, C.steel), { t: [0.58, 1.3, 0.08] }), tf(box(0.36, 0.06, 0.09, C.gold), { t: [0.58, 0.82, 0.08] }), tf(prism(0.04, 0.04, 0.18, 6, C.wood), { t: [0.58, 0.7, 0.08] })],
        { anim: [{ type: "sway", deg: 5, dur: 2.4, pivot: HAND_R }], z: 10 },
      ),
    ]),
  },
  {
    key: "ember_ranger",
    name: "Ember Ranger",
    description: "Focus hero. One target, one arrow, no distractions.",
    attribute: "focus",
    scene: () => heroScene({ legs: C.slag, feet: C.wood, clothes: C.inferno, accent: C.gold, eyes: C.ice }, [
      part([tf(prism(0.04, 0.42, 0.6, 6, C.infernoDeep, { seed: "hood", jitter: 0.05 }), { t: [0, 2.08, -0.08] })]),
      part([tf(box(0.62, 0.95, 0.06, C.infernoDeep), { t: [0, 1.0, -0.26], r: [-6, 0, 0] })], { z: -9 }), // cape
      part([tf(prism(0.1, 0.1, 0.6, 6, C.leather), { t: [-0.2, 1.25, -0.3], r: [0, 0, -25] }), ...[0, 1, 2].map((i) => tf(prism(0, 0.05, 0.16, 4, C.ember), { t: [-0.33 + i * 0.05, 1.6 + i * 0.03, -0.3] }))], { z: -10 }),
      part(
        [
          ...Array.from({ length: 7 }, (_, i) => {
            const a = rad(-70 + (i * 140) / 6);
            return tf(box(0.06, 0.24, 0.06, C.wood), { r: [0, 0, (-70 + (i * 140) / 6) * 0.9], t: [0.62 + Math.cos(a) * 0.12, 1.0 + Math.sin(a) * 0.55, 0.1] });
          }),
          tf(box(0.015, 1.1, 0.015, C.white), { t: [0.6, 1.0, 0.1] }),
        ],
        { anim: [{ type: "sway", deg: 4, dur: 2.4, pivot: HAND_R }], z: 10 },
      ),
    ]),
  },
  {
    key: "ash_sage",
    name: "Ash Sage",
    description: "Mind hero. Reads the runes, remembers everything.",
    attribute: "mind",
    scene: () => {
      const s = heroScene({ legs: C.violetDeep, feet: C.slag, clothes: C.violet, accent: C.goldPale }, [
        part([tf(prism(0, 0.45, 0.95, 6, C.violetDeep, { seed: "sagehat", jitter: 0.06 }), { t: [0, 2.2, -0.03], r: [-6, 0, 0] }), tf(prism(0.6, 0.6, 0.05, 8, C.violetDeep), { t: [0, 1.88, 0] })]),
        part([tf(prism(0.42, 0.55, 0.62, 7, C.violetDeep, { seed: "robe" }), { t: [0, 0.32, 0] })], { z: 0.5 }),
        part([tf(prism(0, 0.2, 0.5, 6, C.bone), { r: [180, 0, 0], t: [0, 1.38, 0.24] })], { z: 9 }), // beard
        part([tf(prism(0.045, 0.045, 2.1, 6, C.wood), { t: [0.6, 1.05, 0.08] })], { z: 10 }),
        part([tf(ico(0.17, C.ice, { emissive: true, seed: "orb" }), { t: [0.6, 2.22, 0.08] })], {
          z: 11,
          anim: [
            { type: "bob", amp: 0.06, dur: 1.8 },
            { type: "pulse", min: 0.6, dur: 1.8 },
          ],
        }),
      ]);
      s.parts.shift(); // robe replaces legs
      s.glow = { at: [0.6, 2.22, 0.08], r: 0.5, color: C.ice };
      s.glowAnim = [{ type: "pulse", min: 0.4, dur: 1.8 }];
      return s;
    },
  },
];

/** Cinder, the flame companion, in any flame skin. */
function cinderScene(core, glowColor) {
  const body = [
    tf(ico(0.55, core, { emissive: true, seed: "cbody", jitter: 0.06 }), { s: [1, 0.85, 0.9], t: [0, 0.55, 0] }),
    tf(prism(0, 0.48, 1.0, 7, core, { emissive: true, seed: "ctop", jitter: 0.08 }), { t: [0, 1.25, -0.02], r: [-8, 0, 6] }),
  ];
  const belly = [tf(ico(0.32, glowColor, { emissive: true, seed: "cbelly" }), { s: [1, 0.9, 0.5], t: [0, 0.48, 0.32] })];
  const eyes = [-1, 1].map((sx) => tf(box(0.1, 0.16, 0.06, C.obsidian), { t: [sx * 0.17, 0.82, 0.48] }));
  const shine = [-1, 1].map((sx) => tf(box(0.04, 0.05, 0.02, C.white, { emissive: true }), { t: [sx * 0.17 + 0.025, 0.86, 0.52] }));
  const tongue = (sx, d) =>
    part([tf(prism(0, 0.14, 0.5, 5, glowColor, { emissive: true, seed: `ct${sx}` }), { r: [0, 0, -sx * 35], t: [sx * 0.55, 1.0, 0] })], {
      anim: [{ type: "sway", deg: 10, dur: 0.9, delay: d, pivot: [sx * 0.45, 0.8, 0] }],
    });
  return {
    parts: [
      part(body, { anim: [{ type: "scale", to: [0.96, 1.07], dur: 0.9, pivot: [0, 0, 0] }] }),
      part(belly, { z: 5 }),
      part(eyes, { z: 9 }),
      part(shine, { z: 10 }),
      tongue(-1, 0),
      tongue(1, 0.45),
    ],
    root: [{ type: "bob", amp: 0.08, dur: 1.8 }],
    shadow: { r: 0.55 },
    shadowAnim: [{ type: "scale", to: [0.85, 0.85], dur: 1.8, pivot: [0, 0, 0] }],
    glow: { at: [0, 0.8, 0], r: 1.2, color: core },
    glowAnim: [{ type: "pulse", min: 0.6, dur: 0.9 }],
  };
}

/* ------------------------------------------------------------------ bosses */

const zLetter = () => extrude([[-0.15, 0.15], [0.15, 0.15], [0.15, 0.09], [-0.05, -0.09], [0.15, -0.09], [0.15, -0.15], [-0.15, -0.15], [-0.15, -0.09], [0.05, 0.09], [-0.15, 0.09]], 0.05, C.goldPale, { emissive: true });

const BOSS_SCENES = {
  procrastination_wyrm: () => {
    const wing = (sx) =>
      part([tf(extrude([[0, 0], [1.3, 0.9], [1.1, 0.3], [1.5, 0.2], [1.05, -0.2], [1.2, -0.55], [0.3, -0.3]], 0.06, C.violetDeep), { s: [sx, 1, 1], r: [0, sx * 25, 0], t: [sx * 0.55, 1.45, -0.35] })], {
        anim: [{ type: "scale", to: [0.75, 1], dur: 2.6, pivot: [sx * 0.55, 1.45, -0.35] }],
        z: -5,
      });
    const z = (i) => part([tf(zLetter(), { s: 1 - i * 0.2, t: [0.75, 2.3, 0.4] })], { anim: [{ type: "rise", amp: 0.8, dx: 0.4, dur: 3, delay: i * 1 }], z: 20 });
    return {
      parts: [
        wing(-1),
        wing(1),
        part([tf(prism(0.05, 0.3, 1.3, 6, C.violet, { seed: "tail" }), { r: [70, 30, 0], t: [-0.5, 0.35, -0.7] })], { z: -8 }),
        part(
          [
            tf(ico(0.95, C.violet, { seed: "wbody", detail: 1, jitter: 0.06 }), { s: [1.15, 0.85, 1], t: [0, 0.85, 0] }),
            tf(ico(0.62, C.goldPale, { seed: "wbelly", jitter: 0.05, bias: 1 }), { s: [0.9, 0.95, 0.5], t: [0, 0.8, 0.55] }),
          ],
          { anim: [{ type: "scale", to: [1.03, 1.05], dur: 2.6, pivot: [0, 0, 0] }] },
        ),
        part([-1, 1].map((sx) => tf(prism(0.16, 0.2, 0.32, 6, C.violetDeep), { t: [sx * 0.62, 0.16, 0.35] }))),
        part(
          [
            tf(ico(0.52, C.violet, { seed: "whead" }), { s: [1.1, 0.9, 1], t: [0, 1.75, 0.45] }),
            tf(box(0.5, 0.3, 0.45, C.violet), { t: [0, 1.62, 0.9] }),
            ...[-1, 1].map((sx) => tf(prism(0, 0.09, 0.5, 5, C.gold), { r: [-30, 0, sx * -30], t: [sx * 0.3, 2.2, 0.35] })),
            ...[-1, 1].map((sx) => tf(box(0.16, 0.04, 0.05, C.gold, { emissive: true }), { t: [sx * 0.2, 1.82, 0.92] })),
            ...[-1, 1].map((sx) => tf(box(0.05, 0.05, 0.04, C.obsidian), { t: [sx * 0.11, 1.66, 1.13] })),
          ],
          { z: 8, anim: [{ type: "sway", deg: 3, dur: 2.6, pivot: [0, 1.4, 0.4] }] },
        ),
        z(0),
        z(1),
        z(2),
      ],
      shadow: { r: 1.25 },
    };
  },
  slag_golem: () => {
    const rockArm = (sx, d) =>
      part(
        [
          tf(ico(0.36, C.rock, { seed: `sh${sx}`, lod: 1 }), { t: [sx * 1.0, 1.6, 0] }),
          tf(ico(0.3, C.ash, { seed: `fa${sx}`, lod: 1 }), { t: [sx * 1.15, 1.05, 0.1] }),
          tf(ico(0.36, C.rock, { seed: `fi${sx}`, lod: 1 }), { t: [sx * 1.2, 0.5, 0.15] }),
          tf(gem(0.1, 0.12, 0.12, 5, C.lava, { emissive: true }), { t: [sx * 1.22, 0.5, 0.48] }),
        ],
        { anim: [{ type: "sway", deg: 4, dur: 3.2, delay: d, pivot: [sx * 1.0, 1.7, 0] }], z: sx },
      );
    return {
      parts: [
        part([-1, 1].map((sx) => tf(ico(0.38, C.ash, { seed: `lg${sx}`, lod: 1 }), { s: [1, 1.2, 1], t: [sx * 0.42, 0.38, 0] }))),
        part([tf(ico(0.95, C.rock, { seed: "gbody", detail: 1, jitter: 0.1, lod: 1 }), { s: [1.1, 1, 0.85], t: [0, 1.35, 0] })]),
        part([tf(gem(0.32, 0.3, 0.3, 6, C.lava, { emissive: true }), { t: [0, 1.35, 0.78] }), tf(gem(0.18, 0.18, 0.18, 6, C.goldPale, { emissive: true }), { t: [0, 1.35, 0.92] })], {
          z: 6,
          anim: [{ type: "pulse", min: 0.55, dur: 1.6 }],
        }),
        rockArm(-1, 0),
        rockArm(1, 1.6),
        part(
          [
            tf(ico(0.42, C.ash, { seed: "ghead", jitter: 0.12, lod: 1 }), { s: [1.1, 0.9, 1], t: [0, 2.35, 0.1] }),
            ...[-1, 1].map((sx) => tf(box(0.13, 0.07, 0.05, C.gold, { emissive: true }), { t: [sx * 0.15, 2.38, 0.5] })),
          ],
          { z: 7 },
        ),
      ],
      root: [{ type: "bob", amp: 0.04, dur: 3.2 }],
      shadow: { r: 1.3 },
      glow: { at: [0, 1.35, 0.8], r: 1.1, color: C.lava },
      glowAnim: [{ type: "pulse", min: 0.5, dur: 1.6 }],
    };
  },
  ash_wraith: () => ({
    parts: [
      part([tf(prism(0.32, 0.85, 1.7, 7, C.ashLight, { seed: "robe", jitter: 0.07, opacity: 0.95 }), { t: [0, 1.15, 0] })]),
      part(Array.from({ length: 5 }, (_, i) => tf(prism(0, 0.2, 0.5, 4, C.ashLight, { seed: `wisp${i}` }), { r: [180, 0, 0], t: [Math.cos(i * 1.3) * 0.55, 0.12, Math.sin(i * 1.3) * 0.45] }))),
      ...[-1, 1].map((sx) =>
        part([tf(prism(0.05, 0.16, 0.95, 5, C.ashLight, { seed: `warm${sx}` }), { r: [60, 0, sx * -40], t: [sx * 0.65, 1.55, 0.35] }), tf(ico(0.11, C.bone, { seed: `wh${sx}` }), { t: [sx * 0.98, 1.4, 0.75] })], {
          anim: [{ type: "sway", deg: 6, dur: 2.2, delay: sx > 0 ? 1.1 : 0, pivot: [sx * 0.35, 1.8, 0] }],
          z: 6,
        }),
      ),
      part([tf(ico(0.48, C.ashLight, { seed: "whood" }), { s: [1, 1.15, 1], t: [0, 2.2, 0] }), tf(prism(0, 0.25, 0.4, 5, C.ashLight), { t: [0, 2.6, -0.15], r: [-30, 0, 0] })]),
      part([tf(ico(0.34, C.obsidian, { seed: "wface" }), { s: [1, 1.05, 0.6], t: [0, 2.12, 0.28] })], { z: 7 }),
      part([-1, 1].map((sx) => tf(gem(0.06, 0.09, 0.09, 4, C.ice, { emissive: true }), { t: [sx * 0.12, 2.15, 0.52] })), { z: 8, anim: [{ type: "pulse", min: 0.35, dur: 1.4 }] }),
    ],
    root: [{ type: "bob", amp: 0.16, dur: 2.2 }],
    shadow: { r: 0.8, y: -0.3 },
    shadowAnim: [{ type: "scale", to: [0.75, 0.75], dur: 2.2, pivot: [0, -0.3, 0] }],
  }),
  burnout_hydra: () => {
    const neck = (x, lean, h, d) => {
      const top = [x + lean, 1.2 + h, 0.25];
      return part(
        [
          tf(prism(0.13, 0.2, h, 6, C.red, { seed: `n${x}` }), { r: [12, 0, -lean * 40], t: [x + lean / 2, 1.2 + h / 2, 0.15] }),
          tf(ico(0.3, C.red, { seed: `h${x}` }), { s: [1, 0.85, 1.15], t: top }),
          tf(prism(0, 0.16, 0.38, 5, C.redDeep), { r: [90, 0, 0], t: [top[0], top[1] - 0.06, top[2] + 0.38] }),
          ...[-1, 1].map((sx) => tf(box(0.07, 0.05, 0.05, C.gold, { emissive: true }), { t: [top[0] + sx * 0.12, top[1] + 0.08, top[2] + 0.27] })),
          ...[-1, 1].map((sx) => tf(prism(0, 0.05, 0.22, 4, C.goldPale), { r: [-20, 0, sx * -20], t: [top[0] + sx * 0.14, top[1] + 0.28, top[2] - 0.08] })),
        ],
        { anim: [{ type: "sway", deg: 7, dur: 2, delay: d, pivot: [x, 1.2, 0.15] }], z: 5 + (x === 0 ? 1 : 0) },
      );
    };
    return {
      parts: [
        part([tf(prism(0.05, 0.28, 1.2, 6, C.red, { seed: "htail" }), { r: [75, -30, 0], t: [0.4, 0.35, -0.8] })], { z: -8 }),
        part([-1, 1].flatMap((sx) => [tf(prism(0.17, 0.22, 0.4, 6, C.redDeep), { t: [sx * 0.6, 0.2, 0.25] }), tf(prism(0.17, 0.22, 0.4, 6, C.redDeep), { t: [sx * 0.6, 0.2, -0.35] })])),
        part([tf(ico(0.95, C.red, { seed: "hbody", detail: 1, jitter: 0.06 }), { s: [1.2, 0.8, 1], t: [0, 0.85, 0] }), tf(ico(0.6, C.ember, { seed: "hbelly", bias: 1 }), { s: [1, 0.8, 0.5], t: [0, 0.75, 0.6] })], {
          anim: [{ type: "scale", to: [1.03, 1.05], dur: 2, pivot: [0, 0, 0] }],
        }),
        neck(-0.6, -0.35, 1.0, 0.4),
        neck(0.6, 0.35, 1.0, 0.9),
        neck(0, 0, 1.45, 0),
      ],
      shadow: { r: 1.3 },
    };
  },
};

const BOSS_DESCRIPTIONS = {
  procrastination_wyrm: "Sleeps on a hoard of 'later'. Every finished task pries one eye open.",
  slag_golem: "Cooled slag and heavy habits. Chip it down one rep at a time.",
  ash_wraith: "Drifts in when streaks go cold. Daylight and done-lists burn it away.",
  burnout_hydra: "Cut one head of overwork and two grow back. Rest days are its weakness.",
};

/* ---------------------------------------------------------------- elements */

/** Low-poly flame: stacked glowing cones around a hot core. */
function flameParts(size, core, glow, { tongues = 0, sparks = 0, seed = "f" } = {}) {
  const s = size;
  const parts = [
    part([tf(prism(0, 0.55 * s, 1.5 * s, 7, core, { emissive: true, seed: `${seed}o`, jitter: 0.1 }), { t: [0, 0.75 * s, 0] }), tf(ico(0.5 * s, core, { emissive: true, seed: `${seed}b` }), { s: [1, 0.7, 1], t: [0, 0.35 * s, 0] })], {
      anim: [{ type: "scale", to: [0.94, 1.08], dur: 0.8, pivot: [0, 0, 0] }],
    }),
    part([tf(prism(0, 0.34 * s, 0.95 * s, 6, glow, { emissive: true, seed: `${seed}m` }), { t: [0, 0.6 * s, 0.22 * s] })], {
      z: 5,
      anim: [{ type: "scale", to: [1.05, 0.9], dur: 0.8, delay: 0.2, pivot: [0, 0, 0] }],
    }),
    part([tf(ico(0.16 * s, C.white, { emissive: true, seed: `${seed}w` }), { s: [1, 1.3, 1], t: [0, 0.35 * s, 0.38 * s] })], { z: 6 }),
  ];
  for (let i = 0; i < tongues; i++) {
    const sx = i % 2 ? 1 : -1;
    parts.push(
      part([tf(prism(0, 0.16 * s, 0.7 * s, 5, core, { emissive: true, seed: `${seed}t${i}` }), { r: [0, 0, -sx * 25], t: [sx * 0.5 * s, 0.55 * s, 0] })], {
        anim: [{ type: "sway", deg: 12, dur: 0.7, delay: i * 0.3, pivot: [sx * 0.4 * s, 0.2 * s, 0] }],
      }),
    );
  }
  for (let i = 0; i < sparks; i++) {
    parts.push(
      part([tf(gem(0.06 * s, 0.08 * s, 0.08 * s, 4, glow, { emissive: true }), { t: [(i - (sparks - 1) / 2) * 0.35 * s, 1.2 * s, 0.1] })], {
        anim: [{ type: "rise", amp: 0.9 * s, dx: (i % 2 ? 0.2 : -0.2) * s, dur: 1.6, delay: i * 0.5 }],
        z: 10,
      }),
    );
  }
  return parts;
}

const flameScene = (size, core, glow, opts) => ({
  parts: flameParts(size, core, glow, opts),
  shadow: { r: 0.55 * size + 0.1 },
  glow: { at: [0, 0.6 * size, 0], r: 1.3 * size + 0.2, color: core },
  glowAnim: [{ type: "pulse", min: 0.6, dur: 0.8 }],
});

const HEART = Array.from({ length: 48 }, (_, i) => {
  const t = (i / 48) * Math.PI * 2;
  return [(16 * Math.sin(t) ** 3) / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17];
});
const STAR4 = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
  const r = i % 2 ? 0.28 : 1;
  return [Math.cos(a) * r, Math.sin(a) * r];
});
const SHIELD = [[-0.8, 0.9], [0.8, 0.9], [0.8, 0.1], [0.55, -0.45], [0, -0.95], [-0.55, -0.45], [-0.8, 0.1]];
const EMBLEM = [[0, 0.62], [0.28, 0.12], [0.22, -0.3], [0, -0.5], [-0.22, -0.3], [-0.28, 0.12]];
const ANVIL = [[-1, 0.5], [0.75, 0.5], [1.15, 0.3], [0.45, 0.12], [0.3, -0.15], [0.55, -0.5], [-0.55, -0.5], [-0.3, -0.15], [-0.45, 0.12], [-1, 0.3]];
const EYE = Array.from({ length: 40 }, (_, i) => {
  const t = (i / 40) * Math.PI * 2;
  return [Math.cos(t), Math.sin(t) * 0.48 * (1 - 0.15 * Math.cos(t) ** 2)];
});

const spinView = (parts, extra = {}) => ({ parts, root: [{ type: "bob", amp: 0.06, dur: 2.2 }], ...extra });

const ELEMENTS = [
  { key: "flame_cold_ash", name: "Flame: cold ash", group: "flame_stage", description: "Daily flame stage icon: nothing done yet.", scene: () => ({
      parts: [
        part(Array.from({ length: 6 }, (_, i) => tf(ico(0.22, i % 2 ? C.ash : C.ashLight, { seed: `ash${i}` }), { s: [1, 0.6, 1], t: [Math.cos(i) * 0.3, 0.1 + (i === 5 ? 0.18 : 0), Math.sin(i) * 0.25] }))),
        part([tf(gem(0.06, 0.08, 0.08, 4, C.ember, { emissive: true }), { t: [0.05, 0.45, 0.1] })], { z: 9, anim: [{ type: "pulse", min: 0.15, dur: 2.4 }] }),
        part([tf(ico(0.08, C.ashLight, { seed: "smoke" }), { t: [0, 0.6, 0] })], { z: 10, anim: [{ type: "rise", amp: 0.8, dx: 0.2, dur: 3 }] }),
      ],
      shadow: { r: 0.55 },
    }) },
  { key: "flame_spark", name: "Flame: spark", group: "flame_stage", description: "Daily flame stage icon (up to 25% of the day done).", scene: () => flameScene(0.45, C.ember, C.gold) },
  { key: "flame_ember", name: "Flame: ember", group: "flame_stage", description: "Daily flame stage icon (25-50%).", scene: () => flameScene(0.7, C.ember, C.gold, { tongues: 1 }) },
  { key: "flame_blaze", name: "Flame: blaze", group: "flame_stage", description: "Daily flame stage icon (50-99%).", scene: () => flameScene(1, C.ember, C.gold, { tongues: 2, sparks: 1 }) },
  { key: "flame_inferno", name: "Flame: inferno", group: "flame_stage", description: "Daily flame stage icon: everything done, the flame turns blue.", scene: () => flameScene(1.1, C.inferno, C.ice, { tongues: 2, sparks: 3, seed: "inf" }) },
  { key: "attr_vitality", name: "Vitality", group: "attribute", description: "Attribute icon: body, health, movement.", scene: () =>
      spinView([part([tf(extrude(HEART, 0.4, C.red), { r: [0, 20, 0], t: [0, 0.9, 0] })], { anim: [{ type: "scale", to: [1.1, 1.1], dur: 1, pivot: [0, 0.9, 0] }] })], { shadow: { r: 0.7 } }) },
  { key: "attr_focus", name: "Focus", group: "attribute", description: "Attribute icon: deep work, attention.", scene: () =>
      spinView(
        [
          part([[1, C.infernoDeep], [0.78, C.inferno], [0.56, C.ice], [0.34, C.inferno], [0.14, C.gold]].map(([r, col], i) => tf(prism(r, r, 0.12, 12, col, { emissive: i === 4 }), { r: [90, 0, 0], t: [0, 1, i * 0.065] })).map((m) => tf(m, { r: [0, 25, 0] }))),
          part([tf(prism(0.03, 0.03, 1.1, 5, C.wood), { r: [90, 0, 0], t: [0, 1, 0.75] }), tf(prism(0, 0.08, 0.2, 4, C.steel), { r: [-90, 0, 0], t: [0, 1, 0.2] })].map((m) => tf(m, { r: [0, 25, 0] })), {
            z: 9,
            anim: [{ type: "bob", amp: 0.03, dur: 0.6 }],
          }),
        ],
        { shadow: { r: 0.7 } },
      ) },
  { key: "attr_craft", name: "Craft", group: "attribute", description: "Attribute icon: making, building, shipping.", scene: () => ({
      parts: [
        part([tf(extrude(ANVIL, 0.7, C.steelDark), { t: [0, 0.5, 0] }), tf(box(2, 0.08, 0.72, C.steel), { t: [-0.08, 1.02, 0] })]),
        ...[0, 1, 2].map((i) => part([tf(gem(0.07, 0.1, 0.1, 4, i === 1 ? C.goldPale : C.ember, { emissive: true }), { t: [0.1 + i * 0.12, 1.2, 0] })], { z: 10, anim: [{ type: "rise", amp: 0.7, dx: (i - 1) * 0.4, dur: 1.2, delay: i * 0.4 }] })),
      ],
      shadow: { r: 1 },
    }) },
  { key: "attr_mind", name: "Mind", group: "attribute", description: "Attribute icon: learning, reflection.", scene: () =>
      spinView(
        [
          part([tf(extrude(EYE, 0.3, C.violet), { s: 0.95, r: [0, 20, 0], t: [0, 1, 0] })]),
          part([tf(prism(0.36, 0.36, 0.12, 10, C.ice, { emissive: true }), { r: [90, 0, 0], t: [0, 1, 0.18] }), tf(prism(0.16, 0.16, 0.14, 8, C.violetDeep), { r: [90, 0, 0], t: [0, 1, 0.26] })].map((m) => tf(m, { r: [0, 20, 0] })), {
            z: 9,
            anim: [{ type: "pulse", min: 0.7, dur: 2 }],
          }),
        ],
        { shadow: { r: 0.7 } },
      ) },
  { key: "item_spark", name: "Spark", group: "item", description: "Currency. Earned from completions, spent in the shop.", scene: () =>
      spinView([part([tf(extrude(STAR4, 0.3, C.gold, { emissive: true }), { r: [0, 25, 0], t: [0, 1, 0] }), tf(extrude(STAR4.map(([x, y]) => [x * 0.45, y * 0.45]), 0.34, C.goldPale, { emissive: true }), { r: [0, 25, 0], t: [0, 1, 0.02] })], { anim: [{ type: "scale", to: [0.9, 1.1], dur: 1.2, pivot: [0, 1, 0] }] })], {
        shadow: { r: 0.6 },
        glow: { at: [0, 1, 0], r: 1.4, color: C.gold },
        glowAnim: [{ type: "pulse", min: 0.4, dur: 1.2 }],
      }) },
  { key: "item_streak_shield", name: "Streak Shield", group: "item", description: "Saves a streak on one missed day.", scene: () =>
      spinView(
        [
          part([tf(extrude(SHIELD, 0.2, C.steel), { s: 1.08, r: [0, 22, 0], t: [0, 1, -0.05] }), tf(extrude(SHIELD, 0.24, C.infernoDeep), { s: 0.9, r: [0, 22, 0], t: [0, 1, 0] })]),
          part([tf(extrude(EMBLEM, 0.12, C.ember, { emissive: true }), { r: [0, 22, 0], t: [0.06, 0.98, 0.16] })], { z: 9, anim: [{ type: "pulse", min: 0.6, dur: 1.6 }] }),
        ],
        { shadow: { r: 0.7 } },
      ) },
  { key: "item_xp_crystal", name: "XP Crystal", group: "item", description: "Experience. Fills the level bar.", scene: () => ({
      parts: [part([tf(gem(0.5, 0.75, 0.75, 6, C.inferno), { t: [0, 1.1, 0] }), tf(gem(0.25, 0.4, 0.4, 6, C.ice, { emissive: true, phase: 30 }), { t: [0, 1.1, 0.12] })], { anim: [{ type: "sway", deg: 6, dur: 2.4, pivot: [0, 1.1, 0] }] })],
      root: [{ type: "bob", amp: 0.12, dur: 2.4 }],
      shadow: { r: 0.5 },
      shadowAnim: [{ type: "scale", to: [0.8, 0.8], dur: 2.4, pivot: [0, 0, 0] }],
      glow: { at: [0, 1.1, 0], r: 1.2, color: C.inferno },
    }) },
  { key: "item_quest_scroll", name: "Quest Scroll", group: "item", description: "Daily quest marker.", scene: () =>
      spinView(
        [
          part([tf(box(1.1, 1.2, 0.04, C.goldPale), { r: [0, 20, 0], t: [0, 1, 0] }), ...[0.25, 0, -0.25].map((y, i) => tf(box(0.7 - i * 0.12, 0.06, 0.02, C.leather), { r: [0, 20, 0], t: [-0.05, 1 + y, 0.04] }))]),
          part([-1, 1].map((sy) => tf(prism(0.1, 0.1, 1.3, 8, C.wood), { r: [0, 0, 90], t: [0, 1 + sy * 0.62, 0] })).map((m) => tf(m, { r: [0, 20, 0] })), { z: 5 }),
          part([tf(ico(0.13, C.red, { seed: "seal" }), { s: [1, 1, 0.5], t: [0.32, 0.62, 0.15] })], { z: 9 }),
        ],
        { shadow: { r: 0.7 } },
      ) },
  { key: "item_trophy", name: "Trophy", group: "item", description: "Achievement unlocked.", scene: () =>
      spinView(
        [
          part([tf(box(0.8, 0.22, 0.6, C.wood), { t: [0, 0.11, 0] }), tf(prism(0.08, 0.12, 0.45, 6, C.gold), { t: [0, 0.45, 0] })]),
          part([tf(prism(0.55, 0.22, 0.75, 8, C.gold, { phase: 22 }), { t: [0, 1.05, 0] }), ...[-1, 1].map((sx) => tf(box(0.1, 0.4, 0.1, C.gold), { t: [sx * 0.62, 1.1, 0] }))]),
          part([tf(gem(0.06, 0.12, 0.12, 4, C.white, { emissive: true }), { t: [-0.25, 1.25, 0.45] })], { z: 9, anim: [{ type: "pulse", min: 0, dur: 1.4 }] }),
        ],
        { shadow: { r: 0.6 } },
      ) },
  { key: "item_boss_skull", name: "Boss Mark", group: "item", description: "Weekly boss quest marker.", scene: () =>
      spinView(
        [
          part([tf(ico(0.6, C.bone, { seed: "skull" }), { s: [1, 0.95, 1], t: [0, 1.1, 0] }), tf(box(0.6, 0.3, 0.45, C.bone), { t: [0, 0.62, 0.15] })]),
          part([-1, 1].map((sx) => tf(ico(0.14, C.redDeep, { seed: `es${sx}` }), { t: [sx * 0.22, 1.08, 0.5] })), { z: 8 }),
          part([-1, 1].map((sx) => tf(gem(0.05, 0.07, 0.07, 4, C.red, { emissive: true }), { t: [sx * 0.22, 1.08, 0.62] })), { z: 9, anim: [{ type: "pulse", min: 0.3, dur: 1.2 }] }),
        ],
        { shadow: { r: 0.6 } },
      ) },
  { key: "sound_forge_rain", name: "Forge Rain", group: "soundscape", description: "Soundscape icon (shop item forge_rain).", scene: () => ({
      parts: [
        part([[-0.5, 1.4, 0.3], [0.1, 1.6, 0.42], [0.55, 1.35, 0.3], [0, 1.3, 0.1]].map(([x, y, r], i) => tf(ico(r * 1.4, i === 1 ? C.ashLight : C.ash, { seed: `cl${i}` }), { s: [1, 0.8, 0.8], t: [x, y, 0] }))),
        ...Array.from({ length: 5 }, (_, i) => part([tf(gem(0.05, 0.1, 0.1, 4, C.inferno, { emissive: true }), { t: [-0.6 + i * 0.3, 0.95, 0.2] })], { z: 10, anim: [{ type: "fall", amp: 0.8, dur: 1.1, delay: i * 0.22 }] })),
      ],
      root: [{ type: "bob", amp: 0.04, dur: 3 }],
    }) },
  { key: "sound_crackling_hearth", name: "Crackling Hearth", group: "soundscape", description: "Soundscape icon (shop item crackling_hearth).", scene: () => ({
      parts: [
        part([tf(box(1.8, 1.5, 0.6, C.redDeep), { t: [0, 0.75, -0.3] }), tf(box(2, 0.2, 0.8, C.ash), { t: [0, 1.55, -0.2] })]),
        part([tf(box(1.1, 0.95, 0.1, C.obsidian), { t: [0, 0.55, 0.02] })], { z: 1 }),
        part([-1, 1].map((sx) => tf(prism(0.09, 0.09, 0.9, 6, C.wood), { r: [0, sx * 30, 90], t: [0, 0.18, 0.2] })), { z: 2 }),
        ...flameParts(0.45, C.ember, C.gold, { seed: "hearth", tongues: 1 }).map((p) => ({ ...p, meshes: p.meshes.map((m) => tf(m, { t: [0, 0.2, 0.2] })), anim: p.anim?.map((a) => ({ ...a, pivot: a.pivot && add(a.pivot, [0, 0.2, 0.2]) })), z: 3 + (p.z ?? 0) })),
      ],
      glow: { at: [0, 0.4, 0.3], r: 1.1, color: C.ember },
      glowAnim: [{ type: "pulse", min: 0.5, dur: 0.8 }],
    }) },
];

/* -------------------------------------------------------------------- maps */

function noise(w, h, rand, passes = 2) {
  let g = Array.from({ length: h }, () => Array.from({ length: w }, () => rand()));
  for (let p = 0; p < passes; p++) {
    g = g.map((row, y) =>
      row.map((_, x) => {
        let sum = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const v = g[y + dy]?.[x + dx];
            if (v !== undefined) {
              sum += v;
              n++;
            }
          }
        return sum / n;
      }),
    );
  }
  const flat = g.flat();
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  return g.map((row) => row.map((v) => (v - lo) / (hi - lo || 1)));
}

const MAPS = [
  {
    key: "map_ember_vale",
    name: "Ember Vale",
    description: "Starting region: the forge village and the road to the first lair.",
    w: 18,
    h: 12,
    seed: "ember-vale",
    lava: 0.16,
    forest: 0.72,
    rocks: 0.86,
    nodes: [[1, 10], [4, 8], [7, 5], [10, 7], [13, 4], [16, 2]],
    houses: [[1, 7], [3, 10], [0, 9]],
    anvils: [[2, 8]],
  },
  {
    key: "map_ashen_wastes",
    name: "Ashen Wastes",
    description: "Middle region: lava rivers, slag fields and broken roads.",
    w: 18,
    h: 12,
    seed: "ashen-wastes",
    lava: 0.24,
    forest: 0.68,
    rocks: 0.84,
    nodes: [[1, 2], [4, 4], [6, 9], [10, 7], [13, 10], [15, 5], [17, 2]],
    houses: [],
    anvils: [[10, 8]],
  },
  {
    key: "map_wyrm_caldera",
    name: "Wyrm's Caldera",
    description: "Boss arena: an obsidian island inside a ring of lava.",
    w: 18,
    h: 12,
    seed: "wyrm-caldera",
    arena: true,
    nodes: [[1, 6], [5, 6], [9, 6]],
    houses: [],
    anvils: [],
  },
];

function mapScene(def) {
  const rand = rng(def.seed);
  const n = noise(def.w, def.h, rand);
  const type = n.map((row) => row.map(() => "ground"));
  const height = n.map((row) => row.map((v) => 0.15 + v * 0.55));
  const cx = (def.w - 1) / 2;
  const cy = (def.h - 1) / 2;
  for (let y = 0; y < def.h; y++)
    for (let x = 0; x < def.w; x++) {
      const v = n[y][x];
      if (def.arena) {
        const d = Math.hypot((x - cx) / 1.5, y - cy) + (v - 0.5) * 1.4;
        type[y][x] = d < 2.4 ? "obsidian" : d < 4.3 ? "lava" : v > 0.55 ? "rock" : "ground";
        height[y][x] = d < 2.4 ? 0.5 : d < 4.3 ? 0.05 : 0.3 + v * 0.7 + Math.max(0, d - 4.3) * 0.12;
      } else if (v < def.lava) {
        type[y][x] = "lava";
        height[y][x] = 0.05;
      } else if (v > def.rocks) type[y][x] = "rock";
      else if (v > def.forest) type[y][x] = "tree";
    }
  // Road between the stops; lava under the road becomes a bridge.
  for (let i = 0; i < def.nodes.length - 1; i++) {
    let [x, y] = def.nodes[i];
    const [tx, ty] = def.nodes[i + 1];
    while (x !== tx || y !== ty) {
      type[y][x] = type[y][x] === "lava" ? "bridge" : "path";
      if (x !== tx && (y === ty || rand() < 0.6)) x += Math.sign(tx - x);
      else y += Math.sign(ty - y);
    }
    type[y][x] = "path";
  }
  for (const [x, y] of [...def.houses, ...def.anvils]) type[y][x] = "ground";
  for (const [x, y] of def.nodes) if (type[y][x] !== "obsidian") type[y][x] = "path";

  // Corner heights averaged from neighbouring cells -> a continuous low-poly surface.
  const hAt = (x, y) => {
    let s = 0;
    let k = 0;
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const yy = y + dy;
      const xx = x + dx;
      if (height[yy]?.[xx] !== undefined) {
        const t = type[yy][xx];
        s += t === "lava" || t === "bridge" ? 0.05 : height[yy][xx];
        k++;
      }
    }
    return s / k;
  };
  // Smooth surface through those corner heights (Catmull-Rom both ways), so each cell can be
  // split into finer triangles that roll instead of folding at every cell edge.
  const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  const corner = (x, y) => hAt(Math.max(0, Math.min(def.w, x)), Math.max(0, Math.min(def.h, y)));
  const H = (u, v) => {
    const ix = Math.min(def.w - 1, Math.floor(u));
    const iy = Math.min(def.h - 1, Math.floor(v));
    const fx = u - ix;
    const fy = v - iy;
    if (fx === 0 && fy === 0) return hAt(ix, iy);
    const row = (yy) => cr(corner(ix - 1, yy), corner(ix, yy), corner(ix + 1, yy), corner(ix + 2, yy), fx);
    return Math.max(0.05, cr(row(iy - 1), row(iy), row(iy + 1), row(iy + 2), fy));
  };
  const SUB = Math.max(1, Math.min(3, Math.round(PXU / (EDGE_PX * 1.5))));
  const X = (x) => x - def.w / 2;
  const Z = (y) => y - def.h / 2;
  const colorOf = { ground: C.ground, tree: C.ground, rock: C.rock, path: C.dirt, lava: C.lava, bridge: C.lava, obsidian: C.obsidian };
  const terrain = [];
  const lava = [];
  for (let y = 0; y < def.h; y++)
    for (let x = 0; x < def.w; x++) {
      const t = type[y][x];
      const flat = t === "lava" || t === "bridge";
      const col = colorOf[t] ?? C.ground;
      // jitter colour a little per cell for a hand-painted look
      const jitter = 1 + (rand() - 0.5) * 0.12;
      const shade = rgbHex(hexRgb(col).map((c) => c * jitter));
      const n = flat ? 1 : SUB;
      const v = [];
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const u = x + i / n;
          const w = y + j / n;
          v.push([X(u), flat ? 0.05 : H(u, w), Z(w)]);
        }
      const f = [];
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = j * (n + 1) + i;
          const q = [a, a + 1, a + n + 2, a + n + 1];
          const tri = (x * n + i + y * n + j) % 2 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
          for (const tr of tri) f.push([q[tr[0]], q[tr[2]], q[tr[1]]]);
        }
      (flat ? lava : terrain).push(mesh(v, f, shade, { emissive: flat }));
      if (t === "bridge") lava.push(tf(box(0.9, 0.06, 0.95, C.wood), { t: [X(x) + 0.5, 0.12, Z(y) + 0.5] }));
    }
  // Side skirt so the map reads as a floating slab: one face per side, its top edge following the surface.
  const front = Array.from({ length: def.w * SUB + 1 }, (_, i) => [X(i / SUB), H(i / SUB, def.h), Z(def.h)]);
  const side = Array.from({ length: def.h * SUB + 1 }, (_, i) => [X(def.w), H(def.w, i / SUB), Z(i / SUB)]);
  const slab = (top) => {
    const v = [...top, [top[top.length - 1][0], -0.6, top[top.length - 1][2]], [top[0][0], -0.6, top[0][2]]];
    return mesh(v, [v.map((_, i) => i)], C.slag);
  };
  const skirt = [slab(front), slab(side)];
  // Faces must point outward: +z for the front slab, +x for the side slab.
  skirt[0] = newell(skirt[0].v)[2] > 0 ? skirt[0] : { ...skirt[0], f: [[...skirt[0].f[0]].reverse()] };
  skirt[1] = newell(skirt[1].v)[0] > 0 ? skirt[1] : { ...skirt[1], f: [[...skirt[1].f[0]].reverse()] };

  const parts = [part(skirt, { z: -100 }), part(terrain, { z: -99 }), part(lava, { z: -98, anim: [{ type: "pulse", min: 0.75, dur: 2.2 }] })];
  const center = (x, y) => [X(x) + 0.5, type[y][x] === "lava" || type[y][x] === "bridge" ? 0.05 : H(x + 0.5, y + 0.5), Z(y) + 0.5];
  for (let y = 0; y < def.h; y++)
    for (let x = 0; x < def.w; x++) {
      const [px, py, pz] = center(x, y);
      if (type[y][x] === "tree") {
        parts.push(part([tf(prism(0.05, 0.07, 0.4, 5, C.wood), { t: [px, py + 0.2, pz] }), tf(prism(0, 0.3, 0.75, 5, rand() < 0.5 ? "#3b2f2a" : "#4a3328", { seed: `tr${x}${y}` }), { t: [px, py + 0.7, pz] })]));
      } else if (type[y][x] === "rock") {
        parts.push(part([tf(ico(0.38, C.rock, { seed: `rk${x}${y}`, jitter: 0.18 }), { s: [1, 0.75, 1], t: [px, py + 0.15, pz] })]));
      } else if (type[y][x] === "obsidian" && rand() < 0.25) {
        parts.push(part([tf(gem(0.12, 0.45, 0.05, 5, C.violet, { emissive: true }), { t: [px, py + 0.1, pz] })]));
      }
    }
  for (const [x, y] of def.houses) {
    const [px, py, pz] = center(x, y);
    parts.push(part([tf(box(0.7, 0.5, 0.6, C.leather), { t: [px, py + 0.25, pz] }), tf(extrude([[-0.45, 0], [0.45, 0], [0, 0.42]], 0.72, C.emberDeep), { t: [px, py + 0.5, pz] }), tf(box(0.14, 0.16, 0.02, C.gold, { emissive: true }), { t: [px + 0.15, py + 0.28, pz + 0.31] })]));
  }
  for (const [x, y] of def.anvils) {
    const [px, py, pz] = center(x, y);
    parts.push(part([tf(extrude(ANVIL, 0.3, C.steelDark), { s: 0.3, t: [px, py + 0.15, pz] })]));
  }
  const nodes = def.nodes.map(([x, y], i) => {
    const last = i === def.nodes.length - 1;
    const [px, py, pz] = center(x, y);
    const top = [px, py + 0.85, pz];
    parts.push(part([tf(prism(0.3, 0.36, 0.12, 8, last ? C.redDeep : C.ash), { t: [px, py + 0.06, pz] })]));
    parts.push(
      part([tf(gem(0.2, 0.3, 0.3, 5, last ? C.red : C.gold, { emissive: true }), { t: top })], {
        anim: [{ type: "bob", amp: 0.12, dur: 2, delay: i * 0.25 }],
      }),
    );
    return { index: i, boss: last, at: top };
  });
  if (!def.arena) {
    const [x, y] = def.nodes[def.nodes.length - 1];
    const [px, py, pz] = center(x, y);
    parts.push(part(Array.from({ length: 6 }, (_, i) => tf(prism(0, 0.1, 0.55, 4, C.obsidian), { r: [0, 0, Math.cos(i) * 12], t: [px + Math.cos((i / 6) * Math.PI * 2) * 0.42, py + 0.25, pz + Math.sin((i / 6) * Math.PI * 2) * 0.42] }))));
  }
  return { scene: { parts }, nodes };
}

/* ------------------------------------------------------------------- build */

const CANVAS = { characters: [128, 128], bosses: [192, 192], elements: [96, 96], maps: [480, 320] };
const assets = [];
/**
 * Builds a scene twice: once at a guessed level of detail to learn how many pixels a world unit
 * covers on this canvas, then again at that exact density so every primitive picks its own
 * polygon count. `make` must be deterministic (all randomness is seeded).
 */
function renderAtLod(key, make, view) {
  PXU = 45;
  const probe = render(key, make(), view);
  PXU = probe.scale;
  return render(key, make(), view);
}

function addAsset(category, a, make, view = {}) {
  const out = renderAtLod(a.key, make, { size: CANVAS[category], title: a.name, ...view });
  if (process.env.ASSET_STATS) console.log(a.key.padEnd(28), 'px/unit', out.scale.toFixed(1), 'faces', out.faces, 'KB', (out.svg.length / 1024).toFixed(1));
  assets.push({ category, ...a, svg: out.svg, width: out.width, height: out.height, meta: { ...(a.meta ?? {}), animations: out.animations }, project: out.project });
  return out;
}

for (const h of HEROES) addAsset("characters", { key: h.key, name: h.name, description: h.description, meta: { role: "hero", attribute: h.attribute } }, h.scene);

for (const skin of SHOP_ITEMS.filter((i) => i.category === "flame_skin")) {
  const isDefault = skin.key === DEFAULT_FLAME_SKIN;
  addAsset(
    "characters",
    { key: isDefault ? "cinder" : `cinder_${skin.key}`, name: isDefault ? "Cinder" : `Cinder (${skin.name})`, description: `Flame companion wearing the ${skin.name} skin.`, meta: { role: "companion", flameSkin: skin.key } },
    () => cinderScene(skin.colors.core, skin.colors.glow),
  );
  addAsset(
    "elements",
    { key: `flame_skin_${skin.key}`, name: skin.name, description: `Shop flame skin icon (${skin.key}).`, meta: { group: "flame_skin", flameSkin: skin.key } },
    () => flameScene(1, skin.colors.core, skin.colors.glow, { tongues: 2, seed: skin.key }),
  );
}

for (const boss of WEEKLY_BOSSES) {
  const make = BOSS_SCENES[boss.key];
  if (!make) throw new Error(`No boss model for ${boss.key}`);
  addAsset("bosses", { key: boss.key, name: boss.name, description: BOSS_DESCRIPTIONS[boss.key], meta: { role: "weekly_boss" } }, make, { yaw: -24, pitch: 14 });
}

for (const e of ELEMENTS) {
  const fixed = e.group === "flame_stage" ? { unit: 40, anchorPx: [48, 86] } : {};
  addAsset("elements", { key: e.key, name: e.name, description: e.description, meta: { group: e.group } }, e.scene, { yaw: -20, pitch: 18, pad: 0.1, ...fixed });
}

for (const m of MAPS) {
  let nodes;
  const out = renderAtLod(m.key, () => {
    const built = mapScene(m);
    nodes = built.nodes;
    return built.scene;
  }, { size: CANVAS.maps, yaw: -40, pitch: 38, pad: 0.04, title: m.name });
  if (process.env.ASSET_STATS) console.log(m.key.padEnd(28), 'px/unit', out.scale.toFixed(1), 'faces', out.faces, 'KB', (out.svg.length / 1024).toFixed(1));
  assets.push({
    category: "maps",
    key: m.key,
    name: m.name,
    description: m.description,
    svg: out.svg,
    width: out.width,
    height: out.height,
    meta: {
      animations: out.animations,
      grid: { w: m.w, h: m.h },
      // Stops along the road in SVG pixel coordinates (where the floating marker sits). The last one is the boss.
      nodes: nodes.map((nd) => {
        const [x, y] = out.project(nd.at);
        return { index: nd.index, x, y, boss: nd.boss };
      }),
    },
  });
}

for (const a of assets) {
  a.file = `svg/${a.category}/${a.key}.svg`;
  delete a.project;
}

rmSync(join(ROOT, "svg"), { recursive: true, force: true });
for (const a of assets) {
  const out = join(ROOT, a.file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, a.svg + "\n");
}

const pub = (a) => ({ key: a.key, category: a.category, name: a.name, description: a.description, width: a.width, height: a.height, file: a.file, meta: a.meta });

writeFileSync(
  join(ROOT, "manifest.json"),
  JSON.stringify({ $comment: "Generated by assets/scripts/build.mjs. Do not edit by hand.", style: "low-poly 3D, flat shaded, CSS-animated SVG", palette: PALETTE, assets: assets.map(pub) }, null, 2) + "\n",
);

const ts = `/* Generated by assets/scripts/build.mjs. Do not edit by hand. */

export type AssetCategory = "characters" | "bosses" | "elements" | "maps";

export interface MapNode {
  index: number;
  /** Position of the floating stop marker, in SVG pixel coordinates. */
  x: number;
  y: number;
  boss: boolean;
}

export interface GameAsset {
  key: string;
  category: AssetCategory;
  name: string;
  description: string;
  /** viewBox size; the art is vector, so scale freely. */
  width: number;
  height: number;
  /** Path of the SVG file relative to the assets folder. */
  file: string;
  /**
   * Full SVG markup with its own CSS animations (paused for prefers-reduced-motion).
   * Web: \`<img src={toDataUri(svg)}>\` or inline it. Expo: \`<SvgXml xml={svg} />\` from react-native-svg (renders the first frame, static).
   */
  svg: string;
  meta: Record<string, unknown> & { animations: string[]; nodes?: MapNode[] };
}

export const PALETTE = ${JSON.stringify(PALETTE, null, 2)} as const;

export const ASSETS: readonly GameAsset[] = ${JSON.stringify(assets.map((a) => ({ ...pub(a), svg: a.svg })), null, 2)};

const BY_KEY = new Map(ASSETS.map((a) => [a.key, a]));

export function getAsset(key: string): GameAsset | undefined {
  return BY_KEY.get(key);
}

export function assetsIn(category: AssetCategory): GameAsset[] {
  return ASSETS.filter((a) => a.category === category);
}

/** Model for a weekly boss quest, matched by the boss key from @habit-fire/core WEEKLY_BOSSES. */
export function bossAsset(bossKey: string): GameAsset | undefined {
  return BY_KEY.get(bossKey);
}

/** Cinder companion for a flame skin key from the shop catalog. */
export function cinderAsset(flameSkinKey: string): GameAsset | undefined {
  return ASSETS.find((a) => a.meta.role === "companion" && a.meta.flameSkin === flameSkinKey);
}

export function toDataUri(svg: string): string {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
`;
writeFileSync(join(ROOT, "index.ts"), ts);

const CATEGORY_LABEL = { characters: "Characters", bosses: "Bosses", elements: "Elements & items", maps: "Maps" };
const card = (a) => {
  const scale = a.category === "maps" ? 1.5 : a.category === "bosses" ? 1 : a.category === "characters" ? 1.25 : 1.4;
  const extra = a.meta.nodes ? ` · ${a.meta.nodes.length} stops` : "";
  return `<figure class="card ${a.category}"><div class="art"><img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(a.svg)}" alt="${a.name}" width="${Math.round(a.width * scale)}" height="${Math.round(a.height * scale)}"></div><figcaption><b>${a.name}</b><code>${a.key}</code><span>${(a.svg.length / 1024).toFixed(1)} KB${extra}</span><p>${a.description}</p></figcaption></figure>`;
};
const sections = Object.entries(CATEGORY_LABEL)
  .map(([cat, label]) => {
    const list = assets.filter((a) => a.category === cat);
    return `<section><h2>${label} <small>${list.length}</small></h2><div class="grid ${cat}">${list.map(card).join("")}</div></section>`;
  })
  .join("");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HabitFire Assets</title>
<style>
  :root { --bg:#0b0c10; --card:#14161d; --line:#262936; --text:#f4f4f5; --muted:#a1a1aa; --ember:#ff6b2c; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:14px/1.5 ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 1100px; margin: 0 auto; padding: 24px 16px 64px; }
  header h1 { margin:0; font-size: 24px; } header p { color: var(--muted); margin: 4px 0 0; }
  h2 { font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin: 32px 0 12px; }
  h2 small { color: var(--ember); }
  .grid { display:grid; gap:12px; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); }
  .grid.bosses { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
  .grid.maps { grid-template-columns: repeat(auto-fill, minmax(min(100%, 520px), 1fr)); }
  .card { margin:0; background:var(--card); border:1px solid var(--line); border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }
  .art { display:flex; align-items:center; justify-content:center; padding:12px; min-height:140px; background: radial-gradient(circle at 50% 65%, #1d2030, #101218 70%); }
  .art img { max-width: 100%; height: auto; }
  figcaption { padding: 10px 12px 12px; display:grid; gap:2px; }
  figcaption code { color: var(--ember); font-size: 12px; }
  figcaption span { color: var(--muted); font-size: 12px; }
  figcaption p { margin: 4px 0 0; color: var(--muted); font-size: 12px; }
</style>
</head>
<body>
<main>
<header><h1>HabitFire asset bundle</h1><p>${assets.length} low-poly 3D models rendered to animated SVG on one shared palette. Generated by <code>assets/scripts/build.mjs</code>. Animations pause when your system asks for reduced motion.</p></header>
${sections}
</main>
</body>
</html>
`;
writeFileSync(join(ROOT, "preview.html"), html);

const bytes = assets.reduce((s, a) => s + a.svg.length, 0);
console.log(`Built ${assets.length} assets (${(bytes / 1024).toFixed(1)} KB of SVG) into ${relative(process.cwd(), ROOT) || "."}`);
