"use client";

import { useSyncExternalStore } from "react";

/**
 * Focus music library. Nature and places are real stereo field recordings (CC0, see
 * public/sounds/focus/CREDITS.md), fetched the first time they play and looped with random
 * crossfades so they never repeat the same way. Noise and music are generated live with the Web
 * Audio API, spread across the stereo field. The generated versions of the recorded sounds stay
 * as a stand-in while a file loads or when it cannot be fetched (offline before first use).
 * One engine for the whole app; the choice of track, the volume and "play while focusing" are kept
 * per device in localStorage (like the other timer options).
 */
export const MUSIC_TRACKS = [
  { id: "rain", group: "nature" },
  { id: "storm", group: "nature" },
  { id: "waves", group: "nature" },
  { id: "stream", group: "nature" },
  { id: "fire", group: "nature" },
  { id: "wind", group: "nature" },
  { id: "forest", group: "nature" },
  { id: "night", group: "nature" },
{ id: "roof", group: "nature" },
{ id: "tent", group: "nature" },
{ id: "skylight", group: "nature" },
{ id: "river", group: "nature" },
{ id: "waterfall", group: "nature" },
{ id: "thunder", group: "nature" },
{ id: "blizzard", group: "nature" },
{ id: "cave", group: "nature" },
{ id: "jungle", group: "nature" },
{ id: "frogs", group: "nature" },
{ id: "dawn", group: "nature" },
{ id: "lake", group: "nature" },
{ id: "cicadas", group: "nature" },
  { id: "white", group: "noise" },
  { id: "pink", group: "noise" },
  { id: "brown", group: "noise" },
  { id: "green", group: "noise" },
  { id: "deep", group: "noise" },
  { id: "cafe", group: "places" },
  { id: "library", group: "places" },
  { id: "keyboard", group: "places" },
  { id: "train", group: "places" },
  { id: "cabin", group: "places" },
  { id: "fan", group: "places" },
{ id: "subway", group: "places" },
{ id: "restaurant", group: "places" },
{ id: "bookstore", group: "places" },
{ id: "rainstreet", group: "places" },
{ id: "clock", group: "places" },
{ id: "laundry", group: "places" },
{ id: "office", group: "places" },
{ id: "village", group: "places" },
{ id: "vacuum", group: "places" },
{ id: "hairdryer", group: "places" },
{ id: "dishwasher", group: "places" },
{ id: "shower", group: "places" },
{ id: "alley", group: "places" },
{ id: "station", group: "places" },
{ id: "fridge", group: "places" },
  { id: "pad", group: "music" },
  { id: "keys", group: "music" },
  { id: "chimes", group: "music" },
  { id: "drone", group: "music" },
  { id: "binaural", group: "music" },
  { id: "alpha", group: "music" },
] as const;
export type MusicTrack = (typeof MUSIC_TRACKS)[number]["id"];
export type MusicGroup = (typeof MUSIC_TRACKS)[number]["group"];
export const MUSIC_GROUPS: readonly MusicGroup[] = ["nature", "noise", "places", "music"];
/** Sounds that can run quietly under the picked one as a background layer. */
export const BED_TRACKS = MUSIC_TRACKS.filter((t) => t.group === "noise").map((t) => t.id);
export type MusicView = "all" | MusicGroup;

export interface MusicState {
  /** Track picked in the library (plays on "play" and with the timer). */
  track: MusicTrack;
  /** 0..1 */
  volume: number;
  /** Background noise layered under the track, or null for none. */
  bed: MusicTrack | null;
  /** Loudness of that layer next to the track, 0..1. */
  bedVolume: number;
  /** Group shown in the library. */
  view: MusicView;
  /** Starts with a focus block and fades out on breaks, pause and stop. */
  auto: boolean;
  /** Something is sounding now. */
  playing: boolean;
}

const KEY = "hf.focus.music";
const DEFAULTS: MusicState = { track: "rain", volume: 0.6, bed: null, bedVolume: 0.35, view: "all", auto: false, playing: false };
const listeners = new Set<() => void>();
let state: MusicState | null = null;

const isTrack = (v: unknown): v is MusicTrack => MUSIC_TRACKS.some((t) => t.id === v);
const unit = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

function read(): MusicState {
  if (state) return state;
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<MusicState>) : {};
    state = {
      track: isTrack(saved.track) ? saved.track : DEFAULTS.track,
      volume: unit(saved.volume, DEFAULTS.volume),
      bed: isTrack(saved.bed) && (BED_TRACKS as readonly string[]).includes(saved.bed) ? saved.bed : null,
      bedVolume: unit(saved.bedVolume, DEFAULTS.bedVolume),
      view: saved.view === "all" || MUSIC_GROUPS.includes(saved.view as MusicGroup) ? (saved.view as MusicView) : "all",
      auto: !!saved.auto,
      playing: false,
    };
  } catch {
    state = { ...DEFAULTS };
  }
  return state;
}

function set(patch: Partial<MusicState>) {
  state = { ...read(), ...patch };
  try {
    const { track, volume, bed, bedVolume, view, auto } = state;
    localStorage.setItem(KEY, JSON.stringify({ track, volume, bed, bedVolume, view, auto }));
  } catch {
    /* private mode: kept for this visit */
  }
  listeners.forEach((l) => l());
}

export const getMusicState = (): MusicState => (typeof window === "undefined" ? DEFAULTS : read());

function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function useFocusMusic(): MusicState {
  return useSyncExternalStore(subscribe, getMusicState, () => DEFAULTS);
}

// ------------------------------------------------------------------ engine

type Stop = () => void;
type Noise = "white" | "pink" | "brown";
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let current: { track: MusicTrack; stop: Stop } | null = null;
let bedNow: { track: MusicTrack; stop: Stop; level: GainNode } | null = null;
const buffers: Partial<Record<Noise, AudioBuffer>> = {};
let reverbBuffer: AudioBuffer | null = null;

/** Loudness of the master bus for a slider value (the ear hears roughly in squares). */
const gainFor = (v: number) => 0.9 * v * v;
/** The background layer sits under the track: at most about half as loud. */
const bedGainFor = (v: number) => 0.55 * v * v;
const FADE = 0.6;

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  return { ctx, out: master! };
}

function noise(c: BaseAudioContext, kind: Noise): AudioBuffer {
  const cached = buffers[kind];
  if (cached && cached.sampleRate === c.sampleRate) return cached;
  const len = c.sampleRate * 6;
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "white") d[i] = w * 0.5;
      else if (kind === "pink") {
        // Paul Kellet's pink noise filter.
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    // Fade the loop seam so it does not click.
    const seam = Math.floor(c.sampleRate * 0.05);
    for (let i = 0; i < seam; i++) {
      const k = i / seam;
      d[i] = d[i]! * k + d[len - seam + i]! * (1 - k);
    }
  }
  buffers[kind] = buf;
  return buf;
}

function loop(c: BaseAudioContext, kind: Noise): AudioBufferSourceNode {
  const src = c.createBufferSource();
  src.buffer = noise(c, kind);
  src.loop = true;
  src.loopEnd = src.buffer.duration - 0.05;
  // Start somewhere random so two layers of the same noise do not line up.
  src.start(c.currentTime, Math.random() * 4);
  return src;
}

function filter(c: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function gain(c: BaseAudioContext, value: number): GainNode {
  const g = c.createGain();
  g.gain.value = value;
  return g;
}

function pan(c: BaseAudioContext, value: number): AudioNode {
  if (typeof c.createStereoPanner !== "function") return gain(c, 1);
  const p = c.createStereoPanner();
  p.pan.value = value;
  return p;
}

/** A few fixed stereo positions to send notes and drops to, so each event lands somewhere else. */
function spread(c: BaseAudioContext, out: AudioNode, width: number, n = 5): AudioNode[] {
  return Array.from({ length: n }, (_, i) => {
    const p = pan(c, n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * width);
    p.connect(out);
    return p;
  });
}

/** Slow wobble of an AudioParam around its value: depth either side, `hz` cycles per second. */
function lfo(c: BaseAudioContext, param: AudioParam, hz: number, depth: number): OscillatorNode {
  const o = c.createOscillator();
  o.frequency.value = hz;
  const g = gain(c, depth);
  o.connect(g).connect(param);
  o.start();
  return o;
}

function reverb(c: BaseAudioContext): ConvolverNode {
  if (!reverbBuffer || reverbBuffer.sampleRate !== c.sampleRate) {
    const len = Math.floor(c.sampleRate * 3.2);
    reverbBuffer = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = reverbBuffer.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
  }
  const conv = c.createConvolver();
  conv.buffer = reverbBuffer;
  return conv;
}

/** Steady noise bed: noise → filter → level. */
function bed(c: BaseAudioContext, out: AudioNode, kind: Noise, type: BiquadFilterType, freq: number, level: number, q = 0.7) {
  const src = loop(c, kind);
  const f = filter(c, type, freq, q);
  const g = gain(c, level);
  src.connect(f).connect(g).connect(out);
  return { src, f, g };
}

interface BurstOpts {
  kind?: Noise;
  type?: BiquadFilterType;
  freq: number;
  q?: number;
  level: number;
  attack?: number;
  decay: number;
}

/** A shaped puff of filtered noise: a raindrop, a key press, a page turn, thunder. */
function burst(c: BaseAudioContext, out: AudioNode, at: number, o: BurstOpts) {
  const src = c.createBufferSource();
  src.buffer = noise(c, o.kind ?? "white");
  src.loop = true;
  const f = filter(c, o.type ?? "bandpass", o.freq, o.q ?? 1.2);
  const g = c.createGain();
  const attack = o.attack ?? 0;
  if (attack > 0) {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(o.level, at + attack);
  } else g.gain.setValueAtTime(o.level, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + o.decay);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 5, attack + o.decay + 0.02);
}

/** Short filtered noise tick: a raindrop, an ember pop. */
function tick(c: BaseAudioContext, out: AudioNode, at: number, freq: number, level: number, length: number) {
  burst(c, out, at, { freq, level, decay: length });
}

/** A soft bell-like note (sine plus a quiet octave), for the chimes and the pad. */
function bell(c: BaseAudioContext, out: AudioNode, at: number, freq: number, level: number, decay: number) {
  [1, 2.01].forEach((mul, i) => {
    const o = c.createOscillator();
    o.type = i ? "triangle" : "sine";
    o.frequency.value = freq * mul;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level / (i ? 4 : 1), at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + decay + 0.05);
  });
}

/** Electric-piano-like note: a sine with a short bright overtone and a slow fade. */
function ep(c: BaseAudioContext, out: AudioNode, at: number, freq: number, level: number, decay: number) {
  const parts: [number, OscillatorType, number, number][] = [
    [1, "sine", 1, decay],
    [2, "sine", 0.28, decay * 0.35],
    [3.01, "sine", 0.08, decay * 0.15],
  ];
  for (const [mul, type, amt, d] of parts) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq * mul;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level * amt, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + d);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + d + 0.05);
  }
}

/** A pitch sweep with a quick fade: one bird note, one water bubble. */
function chirp(c: BaseAudioContext, out: AudioNode, at: number, from: number, to: number, dur: number, level: number) {
  const o = c.createOscillator();
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(level, at + Math.min(0.012, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** Runs `fn` now and then every `ms`, scheduling a little ahead; returns the canceller. */
function every(ms: number, fn: () => void): Stop {
  fn();
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
}

/**
 * Event loop for sparse sounds: `play(at)` schedules one event at `at` and returns the seconds to
 * the next one. Events are queued about a second ahead, so a busy tab does not leave gaps.
 */
function events(c: BaseAudioContext, play: (at: number) => number, startIn = 0.1): Stop {
  let next = c.currentTime + startIn;
  return every(250, () => {
    while (next < c.currentTime + 1) next += Math.max(0.005, play(next));
  });
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

type Build = (c: BaseAudioContext, out: AudioNode) => { nodes: AudioNode[]; stop?: Stop };

function rain(c: BaseAudioContext, out: AudioNode, heavy: boolean) {
  const a = bed(c, out, "pink", "highpass", heavy ? 350 : 500, heavy ? 0.7 : 0.55);
  const lp = filter(c, "lowpass", heavy ? 6000 : 7000);
  a.g.disconnect();
  a.g.connect(lp).connect(out);
  const b = bed(c, out, "white", "bandpass", 3200, heavy ? 0.09 : 0.06, 0.5);
  const drops = gain(c, 1);
  drops.connect(out);
  const sides = spread(c, drops, 0.9, 7);
  const stop = events(c, (at) => {
    tick(c, pick(sides), at, 1800 + Math.random() * 5000, 0.04 + Math.random() * 0.12, 0.02 + Math.random() * 0.04);
    return heavy ? 0.008 + Math.random() * 0.05 : 0.015 + Math.random() * 0.09;
  });
  return { nodes: [a.src, b.src, drops, lp, ...sides] as AudioNode[], stop };
}

function binaural(c: BaseAudioContext, out: AudioNode, base: number, diff: number) {
  const merger = c.createChannelMerger(2);
  const g = gain(c, 0.12);
  merger.connect(g).connect(out);
  const left = c.createOscillator();
  const right = c.createOscillator();
  left.frequency.value = base;
  right.frequency.value = base + diff;
  left.connect(merger, 0, 0);
  right.connect(merger, 0, 1);
  left.start();
  right.start();
  const b = bed(c, out, "brown", "lowpass", 500, 0.25);
  return { nodes: [left, right, b.src] };
}

const BUILD: Record<string, Build> = {
  // ---------------------------------------------------------------- nature
  rain: (c, out) => rain(c, out, false),
  storm: (c, out) => {
    const r = rain(c, out, true);
    const thunder = gain(c, 1);
    thunder.connect(out);
    const stop = events(
      c,
      (at) => {
        // A low roll that swells and dies away, sometimes with a closer crack on top.
        const big = Math.random() < 0.4;
        burst(c, thunder, at, { kind: "brown", type: "lowpass", freq: rand(120, 220), q: 0.5, level: big ? 1.4 : 0.8, attack: rand(0.3, 1), decay: rand(4, 7) });
        if (big) burst(c, thunder, at + 0.05, { kind: "brown", type: "lowpass", freq: 900, q: 0.5, level: 0.35, attack: 0.04, decay: 1.6 });
        return rand(14, 32);
      },
      rand(3, 8),
    );
    return { nodes: [...r.nodes, thunder], stop: () => (r.stop(), stop()) };
  },
  waves: (c, out) => {
    const a = bed(c, out, "brown", "lowpass", 700, 0.45);
    const b = bed(c, out, "pink", "highpass", 1200, 0.08);
    // One wave about every 9 seconds: the swell opens the filter and lifts the foam.
    const l1 = lfo(c, a.f.frequency, 0.11, 450);
    const l2 = lfo(c, a.g.gain, 0.11, 0.3);
    const l3 = lfo(c, b.g.gain, 0.11, 0.07);
    return { nodes: [a.src, b.src, l1, l2, l3] };
  },
  stream: (c, out) => {
    // Running water: a few narrow bands of noise that wander quickly, plus small bubbles.
    const bands = [700, 1300, 2400, 3800].map((f, i) => {
      const x = bed(c, out, "white", "bandpass", f, 0.12 - i * 0.02, 3);
      return x;
    });
    const low = bed(c, out, "brown", "lowpass", 400, 0.2);
    const bubbles = gain(c, 1);
    bubbles.connect(out);
    const wander = every(90, () => {
      const t = c.currentTime;
      for (const [i, b] of bands.entries()) {
        const base = [700, 1300, 2400, 3800][i]!;
        b.f.frequency.setTargetAtTime(base * rand(0.75, 1.3), t, 0.05);
        b.g.gain.setTargetAtTime((0.12 - i * 0.02) * rand(0.5, 1.2), t, 0.06);
      }
    });
    const pops = events(c, (at) => {
      const f = rand(500, 1100);
      chirp(c, bubbles, at, f, f * rand(1.6, 2.4), rand(0.02, 0.06), rand(0.01, 0.035));
      return Math.random() < 0.3 ? rand(0.02, 0.08) : rand(0.08, 0.4);
    });
    return { nodes: [...bands.map((b) => b.src), low.src, bubbles], stop: () => (wander(), pops()) };
  },
  fire: (c, out) => {
    const a = bed(c, out, "brown", "lowpass", 420, 0.7);
    const flick = lfo(c, a.g.gain, 0.37, 0.15);
    const pops = gain(c, 1);
    pops.connect(out);
    const sides = spread(c, pops, 0.5);
    const stop = events(c, (at) => {
      tick(c, pick(sides), at, 1500 + Math.random() * 3500, 0.05 + Math.random() * 0.25, 0.004 + Math.random() * 0.02);
      // Crackles come in little bursts.
      return Math.random() < 0.25 ? 0.01 + Math.random() * 0.04 : 0.08 + Math.random() * 0.5;
    });
    return { nodes: [a.src, flick, pops, ...sides], stop };
  },
  wind: (c, out) => {
    const a = bed(c, out, "pink", "bandpass", 600, 0.5, 1.4);
    const l1 = lfo(c, a.f.frequency, 0.06, 320);
    const l2 = lfo(c, a.g.gain, 0.035, 0.3);
    const b = bed(c, out, "white", "bandpass", 1800, 0.03, 4);
    const l3 = lfo(c, b.f.frequency, 0.09, 700);
    return { nodes: [a.src, b.src, l1, l2, l3] };
  },
  forest: (c, out) => {
    // Leaves in a light breeze, and a few birds that each keep their own song.
    const a = bed(c, out, "pink", "bandpass", 900, 0.18, 0.8);
    const l1 = lfo(c, a.g.gain, 0.05, 0.08);
    const room = reverb(c);
    const wet = gain(c, 0.35);
    const birds = gain(c, 1);
    birds.connect(out);
    birds.connect(room).connect(wet).connect(out);
    const songs = Array.from({ length: 4 }, () => ({
      base: rand(2200, 4600),
      notes: Math.floor(rand(2, 7)),
      len: rand(0.05, 0.16),
      gap: rand(0.03, 0.12),
      up: Math.random() < 0.5,
      range: rand(1.2, 1.8),
      level: rand(0.012, 0.03),
      side: pan(c, rand(-0.8, 0.8)),
    }));
    for (const s of songs) s.side.connect(birds);
    const stop = events(
      c,
      (at) => {
        const s = pick(songs);
        let t = at;
        for (let i = 0; i < s.notes; i++) {
          const f = s.base * rand(0.92, 1.08);
          chirp(c, s.side, t, s.up ? f : f * s.range, s.up ? f * s.range : f, s.len, s.level * rand(0.6, 1));
          t += s.len + s.gap;
        }
        return t - at + rand(1.2, 6);
      },
      0.8,
    );
    return { nodes: [a.src, l1, birds, wet, ...songs.map((s) => s.side)], stop };
  },
  night: (c, out) => {
    // Crickets in the grass: each one a high tone pulsed a few times per chirp, at its own pace.
    const a = bed(c, out, "brown", "lowpass", 300, 0.18);
    const crickets = Array.from({ length: 5 }, () => {
      const o = c.createOscillator();
      o.frequency.value = rand(4000, 5200);
      const g = gain(c, 0);
      const side = pan(c, rand(-0.9, 0.9));
      o.connect(g).connect(side).connect(out);
      o.start();
      return { o, g, side, every: rand(0.55, 1.1), pulses: Math.floor(rand(2, 5)), level: rand(0.006, 0.018) };
    });
    const stops = crickets.map((k) =>
      events(
        c,
        (at) => {
          for (let i = 0; i < k.pulses; i++) {
            const t = at + i * 0.045;
            k.g.gain.setValueAtTime(0, t);
            k.g.gain.linearRampToValueAtTime(k.level, t + 0.008);
            k.g.gain.linearRampToValueAtTime(0, t + 0.032);
          }
          // Now and then a cricket rests a while.
          return Math.random() < 0.06 ? rand(3, 8) : k.every * rand(0.95, 1.05);
        },
        rand(0, 1),
      ),
    );
    return { nodes: [a.src, ...crickets.flatMap((k) => [k.o, k.g, k.side])], stop: () => stops.forEach((s) => s()) };
  },

  // ---------------------------------------------------------------- noise
  white: (c, out) => {
    // Softened at the very top, so it is a hush rather than a hiss.
    const a = bed(c, out, "white", "lowpass", 9000, 0.32);
    return { nodes: [a.src] };
  },
  pink: (c, out) => {
    const src = loop(c, "pink");
    const g = gain(c, 0.55);
    src.connect(g).connect(out);
    return { nodes: [src] };
  },
  brown: (c, out) => {
    const a = bed(c, out, "brown", "lowpass", 900, 0.8);
    return { nodes: [a.src] };
  },
  green: (c, out) => {
    // The middle of the spectrum, around 500 Hz: often called the sound of nature.
    const a = bed(c, out, "pink", "bandpass", 500, 1.3, 0.45);
    return { nodes: [a.src] };
  },
  deep: (c, out) => {
    const a = bed(c, out, "brown", "lowpass", 220, 1.3);
    const sub = filter(c, "lowshelf", 90);
    sub.gain.value = 4;
    a.g.disconnect();
    a.g.connect(sub).connect(out);
    return { nodes: [a.src, sub] };
  },

  // ---------------------------------------------------------------- places
  cafe: (c, out) => {
    // Murmur of many voices far away: noise through moving speech formants, with a bit of room.
    const room = reverb(c);
    const wet = gain(c, 0.6);
    const dry = gain(c, 0.5);
    const voices = gain(c, 1);
    voices.connect(dry).connect(out);
    voices.connect(room).connect(wet).connect(out);
    const base = bed(c, out, "pink", "bandpass", 500, 0.12, 0.8);
    const people = Array.from({ length: 6 }, () => {
      const src = loop(c, "pink");
      const f1 = filter(c, "bandpass", 500, 5);
      const f2 = filter(c, "bandpass", 1500, 6);
      const amp = gain(c, 0);
      const side = pan(c, rand(-0.7, 0.7));
      src.connect(f1).connect(amp);
      src.connect(f2).connect(amp);
      amp.connect(side).connect(voices);
      return { src, f1, f2, amp, side, level: rand(0.25, 0.6), talking: Math.random() < 0.6 };
    });
    const talk = every(110, () => {
      const t = c.currentTime;
      for (const p of people) {
        if (Math.random() < 0.02) p.talking = !p.talking;
        p.f1.frequency.setTargetAtTime(rand(300, 850), t, 0.03);
        p.f2.frequency.setTargetAtTime(rand(900, 2300), t, 0.03);
        const syl = p.talking && Math.random() < 0.75 ? p.level * rand(0.5, 1) : 0;
        p.amp.gain.setTargetAtTime(syl, t, 0.04);
      }
    });
    const cups = gain(c, 1);
    cups.connect(out);
    cups.connect(room);
    const clinks = events(
      c,
      (at) => {
        bell(c, cups, at, rand(2400, 4200), rand(0.008, 0.02), rand(0.25, 0.5));
        if (Math.random() < 0.4) bell(c, cups, at + rand(0.08, 0.2), rand(2400, 4200), rand(0.006, 0.015), 0.3);
        return rand(2.5, 9);
      },
      1.5,
    );
    return {
      nodes: [base.src, voices, dry, wet, cups, ...people.flatMap((p) => [p.src, p.amp, p.side])],
      stop: () => (talk(), clinks()),
    };
  },
  library: (c, out) => {
    // A quiet big room: air, a far-off clock, now and then a page turning.
    const air = bed(c, out, "pink", "bandpass", 300, 0.22, 0.6);
    const hiss = bed(c, out, "white", "highpass", 5000, 0.006);
    const room = reverb(c);
    const wet = gain(c, 0.5);
    const fx = gain(c, 1);
    fx.connect(out);
    fx.connect(room).connect(wet).connect(out);
    let n = 0;
    const clock = events(c, (at) => {
      burst(c, fx, at, { freq: n++ % 2 ? 2600 : 3000, q: 4, level: 0.025, decay: 0.03 });
      return 1;
    });
    const pages = events(
      c,
      (at) => {
        burst(c, fx, at, { freq: rand(2000, 3500), q: 0.7, level: rand(0.03, 0.06), attack: rand(0.08, 0.15), decay: rand(0.3, 0.5) });
        if (Math.random() < 0.5) burst(c, fx, at + 0.35, { freq: rand(1500, 2500), q: 0.8, level: 0.02, attack: 0.05, decay: 0.2 });
        return rand(8, 22);
      },
      rand(2, 5),
    );
    return { nodes: [air.src, hiss.src, fx, wet], stop: () => (clock(), pages()) };
  },
  keyboard: (c, out) => {
    // Someone typing nearby: bursts of key presses with pauses to think.
    const air = bed(c, out, "pink", "bandpass", 400, 0.12, 0.6);
    const keys = gain(c, 1);
    const side = pan(c, 0.2);
    keys.connect(side).connect(out);
    let left = 0;
    const stop = events(c, (at) => {
      if (left <= 0) {
        left = Math.floor(rand(4, 28));
        return rand(0.8, 3.5);
      }
      left--;
      const space = Math.random() < 0.15;
      burst(c, keys, at, { freq: space ? rand(900, 1300) : rand(2000, 3800), q: 1.5, level: space ? 0.18 : rand(0.08, 0.16), decay: space ? 0.04 : rand(0.012, 0.025) });
      burst(c, keys, at + 0.004, { kind: "brown", type: "lowpass", freq: 300, level: 0.12, decay: 0.03 });
      return rand(0.07, 0.22);
    });
    return { nodes: [air.src, keys, side], stop };
  },
  train: (c, out) => {
    // Inside a carriage: low rumble that sways, and the wheels over the rail joints.
    const a = bed(c, out, "brown", "lowpass", 220, 0.9);
    const sway = lfo(c, a.g.gain, 0.2, 0.15);
    const b = bed(c, out, "pink", "bandpass", 700, 0.08, 0.7);
    const clack = gain(c, 1);
    clack.connect(out);
    const hit = (at: number, lvl: number) => {
      burst(c, clack, at, { kind: "brown", type: "bandpass", freq: 180, q: 1, level: 0.9 * lvl, decay: 0.14 });
      burst(c, clack, at, { freq: 1600, q: 2, level: 0.05 * lvl, decay: 0.04 });
    };
    const stop = events(
      c,
      (at) => {
        const lvl = rand(0.7, 1);
        hit(at, lvl);
        hit(at + 0.13, lvl * 0.85);
        hit(at + 0.78, lvl * 0.9);
        hit(at + 0.91, lvl * 0.8);
        return rand(1.75, 1.85);
      },
      0.5,
    );
    return { nodes: [a.src, b.src, sway, clack], stop };
  },
  cabin: (c, out) => {
    // Plane cabin: a big steady roar with an engine hum under it.
    const a = bed(c, out, "brown", "lowpass", 400, 0.9);
    const b = bed(c, out, "pink", "lowpass", 2500, 0.18);
    const hum = c.createOscillator();
    hum.frequency.value = 112;
    const hg = gain(c, 0.02);
    hum.connect(hg).connect(out);
    hum.start();
    const l = lfo(c, hum.frequency, 0.07, 0.6);
    return { nodes: [a.src, b.src, hum, l] };
  },
  fan: (c, out) => {
    // A desk fan: soft air with the motor's hum and the slight beat of the blades.
    const a = bed(c, out, "pink", "lowpass", 1100, 0.6);
    const blades = lfo(c, a.g.gain, 11, 0.04);
    const hums = [100, 200].map((f, i) => {
      const o = c.createOscillator();
      o.frequency.value = f;
      const g = gain(c, i ? 0.006 : 0.012);
      o.connect(g).connect(out);
      o.start();
      return o;
    });
    return { nodes: [a.src, blades, ...hums] };
  },

  // ---------------------------------------------------------------- music
  pad: (c, out) => {
    const wet = reverb(c);
    const lp = filter(c, "lowpass", 1400);
    const dry = gain(c, 0.5);
    const wetG = gain(c, 0.7);
    lp.connect(dry).connect(out);
    lp.connect(wet).connect(wetG).connect(out);
    // Am9 · Fmaj7 · Cmaj7 · G6, eight seconds each, voices fading into each other.
    const chords = [
      [45, 57, 60, 64, 71],
      [41, 57, 60, 64, 69],
      [48, 55, 59, 64, 67],
      [43, 55, 59, 62, 64],
    ];
    const LEN = 8;
    const sides = spread(c, lp, 0.7);
    let i = 0;
    const stop = events(
      c,
      (at) => {
        for (const [v, n] of chords[i++ % chords.length]!.entries()) {
          const o = c.createOscillator();
          o.type = n < 50 ? "sine" : "triangle";
          o.frequency.value = midi(n);
          o.detune.value = (Math.random() - 0.5) * 10;
          const g = c.createGain();
          const peak = n < 50 ? 0.12 : 0.045;
          g.gain.setValueAtTime(0.0001, at);
          g.gain.exponentialRampToValueAtTime(peak, at + 2.5);
          g.gain.setValueAtTime(peak, at + LEN - 0.5);
          g.gain.exponentialRampToValueAtTime(0.0001, at + LEN + 2.5);
          // Bass in the middle, the other voices fanned out left and right.
          o.connect(g).connect(v === 0 ? lp : sides[(v + i) % sides.length]!);
          o.start(at);
          o.stop(at + LEN + 2.6);
        }
        return LEN;
      },
      0.05,
    );
    return { nodes: [lp, wetG, dry, ...sides], stop };
  },
  keys: (c, out) => {
    // Lo-fi keys: slow jazzy chords, a lazy swung arpeggio, a soft kick and a little vinyl dust.
    const wet = reverb(c);
    const lp = filter(c, "lowpass", 2600);
    const dry = gain(c, 0.7);
    const wetG = gain(c, 0.35);
    lp.connect(dry).connect(out);
    lp.connect(wet).connect(wetG).connect(out);
    const dust = bed(c, out, "pink", "highpass", 4000, 0.012);
    const crackle = gain(c, 1);
    crackle.connect(out);
    const dustSides = spread(c, crackle, 0.8);
    const hat = pan(c, 0.35);
    hat.connect(out);
    // Dm9 · G13 · Cmaj9 · Am9
    const chords = [
      [50, 53, 57, 60, 64],
      [43, 53, 57, 59, 64],
      [48, 52, 55, 59, 62],
      [45, 52, 55, 59, 60],
    ];
    const sides = spread(c, lp, 0.6);
    const BEAT = 60 / 70;
    const EIGHTH = BEAT / 2;
    let step = 0;
    const music = events(c, (at) => {
      const bar = Math.floor(step / 8);
      const inBar = step % 8;
      const chord = chords[bar % chords.length]!;
      const swing = inBar % 2 ? EIGHTH * 0.18 : 0;
      const t = at + swing;
      if (inBar === 0) chord.forEach((n, i) => ep(c, i ? sides[i % sides.length]! : lp, t + i * 0.012, midi(n), i ? 0.035 : 0.06, 3.2));
      if (inBar > 0 && Math.random() < 0.6) ep(c, pick(sides), t, midi(pick(chord.slice(1)) + 12), rand(0.018, 0.035), 1.4);
      if (inBar === 0 || inBar === 5) {
        // Kick: a falling sine thump.
        const o = c.createOscillator();
        o.frequency.setValueAtTime(110, t);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        const g = c.createGain();
        g.gain.setValueAtTime(0.16, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.32);
      }
      if (inBar === 2 || inBar === 6) burst(c, out, t, { kind: "pink", freq: 1800, q: 0.6, level: 0.05, attack: 0.004, decay: 0.12 });
      // Hi-hat a little off to the right, like a small kit.
      burst(c, hat, t, { type: "highpass", freq: 7000, level: inBar % 2 ? 0.012 : 0.02, decay: 0.04 });
      step++;
      return EIGHTH;
    }, 0.1);
    const pops = events(c, (at) => {
      tick(c, pick(dustSides), at, rand(1500, 5000), rand(0.01, 0.035), 0.003);
      return rand(0.05, 0.6);
    });
    return { nodes: [lp, dry, wetG, dust.src, crackle, hat, ...sides, ...dustSides], stop: () => (music(), pops()) };
  },
  chimes: (c, out) => {
    const wet = reverb(c);
    const bus = gain(c, 0.6);
    const wetG = gain(c, 0.8);
    bus.connect(out);
    bus.connect(wet).connect(wetG).connect(out);
    // Soft drone under the notes.
    const drone = c.createOscillator();
    drone.frequency.value = midi(48);
    const dg = gain(c, 0.04);
    drone.connect(dg).connect(out);
    drone.start();
    // Low notes lean left, high notes right, like a row of chimes in front of you.
    const sides = spread(c, bus, 0.75, 6);
    const scale = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81];
    let prev = 4;
    const stop = events(c, (at) => {
      // A gentle walk over the pentatonic scale.
      prev = Math.min(scale.length - 1, Math.max(0, prev + Math.round((Math.random() - 0.5) * 4)));
      const side = Math.min(sides.length - 1, Math.max(0, Math.round((prev / (scale.length - 1)) * (sides.length - 1) + rand(-1, 1))));
      bell(c, sides[side]!, at, midi(scale[prev]!), 0.08 + Math.random() * 0.06, 2.5 + Math.random() * 1.5);
      return 0.6 + Math.random() * 1.6;
    });
    return { nodes: [bus, wetG, drone, ...sides], stop };
  },
  drone: (c, out) => {
    // Deep, slowly breathing drone: detuned low saws through a filter that opens and closes.
    const wet = reverb(c);
    const lp = filter(c, "lowpass", 320, 2);
    const dry = gain(c, 0.6);
    const wetG = gain(c, 0.6);
    lp.connect(dry).connect(out);
    lp.connect(wet).connect(wetG).connect(out);
    // The two detuned saws sit left and right, so their slow beating moves across the head.
    const parts = [
      [33, "sawtooth", 0.05, -6, -0.7],
      [33, "sawtooth", 0.05, 7, 0.7],
      [40, "sawtooth", 0.03, 3, -0.3],
      [45, "sine", 0.06, 0, 0.3],
    ].map(([n, type, lvl, det, side]) => {
      const o = c.createOscillator();
      o.type = type as OscillatorType;
      o.frequency.value = midi(n as number);
      o.detune.value = det as number;
      const f = filter(c, "lowpass", 320, 2);
      const g = gain(c, lvl as number);
      const p = pan(c, side as number);
      o.connect(g).connect(f).connect(p).connect(lp);
      o.start();
      // Each side's filter breathes at its own pace.
      const l = lfo(c, f.frequency, rand(0.035, 0.06), 160);
      return [o, f, p, l];
    });
    lp.frequency.value = 2000;
    lp.Q.value = 0.7;
    return { nodes: [...parts.flat(), lp, dry, wetG] };
  },
  // 14 Hz difference between the ears (beta waves, linked with alert focus); needs headphones.
  binaural: (c, out) => binaural(c, out, 200, 14),
  // 10 Hz (alpha waves, linked with calm, relaxed attention).
  alpha: (c, out) => binaural(c, out, 180, 10),
};

/**
 * Level trims in dB, measured in the browser so every sound plays at about the same loudness at
 * one volume setting (sparse sounds such as typing or a café need a lift, deep noise a cut).
 */
const TRIM: Partial<Record<MusicTrack, number>> = {
  stream: 5,
  forest: 8,
  night: 3,
  deep: -7,
  cafe: 11,
  library: 7,
  keyboard: 12,
  train: -2,
  cabin: -3,
  keys: 7,
  drone: 3,
};

const db = (v: number) => Math.pow(10, v / 20);

// ------------------------------------------------------------------ recordings

/** Sounds played from a real recording in public/sounds/focus/<id>.mp3. */
export const RECORDED_TRACKS: readonly MusicTrack[] = [
  "rain", "storm", "waves", "stream", "fire", "wind", "forest", "night",
  "cafe", "library", "keyboard", "train", "cabin", "fan",
  "roof", "tent", "skylight", "river", "waterfall", "thunder", "blizzard", "cave",
  "jungle", "frogs", "dawn", "lake", "cicadas", "subway", "restaurant", "bookstore",
  "rainstreet", "clock", "laundry", "office", "village", "vacuum", "hairdryer", "dishwasher",
  "shower", "alley", "station", "fridge",
];
const SOUND_BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/sounds/focus/`;
/**
 * The files are loudness-normalised to the same level; this brings them in line with the
 * generated sounds (measured in the browser), plus a per-file correction in dB.
 */
const REC_GAIN = 1.1;
const REC_TRIM: Partial<Record<MusicTrack, number>> = {};
/** Seconds of recording each pass plays before crossfading into another spot of the file. */
const PASS: Partial<Record<MusicTrack, [number, number]>> = { storm: [24, 40], keyboard: [10, 18], cafe: [16, 28] };
const XFADE = 3;
const loading = new Map<MusicTrack, Promise<AudioBuffer | null>>();
const decoded = new Map<MusicTrack, AudioBuffer>();
const isRecorded = (t: MusicTrack) => RECORDED_TRACKS.includes(t);

/** Fetches and decodes a recording once; null (and a retry next time) when it cannot. */
function recording(c: BaseAudioContext, track: MusicTrack): Promise<AudioBuffer | null> {
  let p = loading.get(track);
  if (!p) {
    p = fetch(`${SOUND_BASE}${track}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => c.decodeAudioData(data))
      .then((buf) => {
        decoded.set(track, buf);
        return buf;
      })
      .catch(() => {
        loading.delete(track);
        return null;
      });
    loading.set(track, p);
  }
  return p;
}

/** Fetches a recording ahead of time (on hover or when the library opens), without playing it. */
export function preloadMusic(track: MusicTrack) {
  const a = isRecorded(track) && !decoded.has(track) ? audio() : null;
  if (a) void recording(a.ctx, track);
}

/** Equal-power fade curves (the passes are different moments, so they add up as uncorrelated). */
const CURVE_IN = Float32Array.from({ length: 64 }, (_, i) => Math.sin((i / 63) * (Math.PI / 2)));
const CURVE_OUT = Float32Array.from({ length: 64 }, (_, i) => Math.cos((i / 63) * (Math.PI / 2)));

/**
 * Endless playback of a recording: passes of 14-26 s from random spots of the file, each one
 * crossfading into the next and half of them with left and right swapped, so the loop has no
 * seam and never comes round the same way. Sources go into `nodes` while they sound.
 */
function texture(c: BaseAudioContext, out: AudioNode, buf: AudioBuffer, track: MusicTrack, nodes: AudioNode[]): Stop {
  const [lo, hi] = PASS[track] ?? [14, 26];
  const fade = Math.min(XFADE, buf.duration / 6);
  let next = c.currentTime + 0.02;
  let first = true;
  const pass = (at: number) => {
    const len = Math.max(fade * 1.5, Math.min(rand(lo, hi), buf.duration - fade - 0.4));
    const off = rand(0.1, Math.max(0.1, buf.duration - len - fade - 0.1));
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    const parts: AudioNode[] = [src, g];
    if (buf.numberOfChannels === 2 && Math.random() < 0.5) {
      const split = c.createChannelSplitter(2);
      const merge = c.createChannelMerger(2);
      src.connect(split);
      split.connect(merge, 0, 1);
      split.connect(merge, 1, 0);
      merge.connect(g);
      parts.push(split, merge);
    } else src.connect(g);
    g.connect(out);
    if (first) g.gain.setValueAtTime(1, at);
    else g.gain.setValueCurveAtTime(CURVE_IN, at, fade);
    g.gain.setValueCurveAtTime(CURVE_OUT, at + len, fade);
    src.start(at, off, len + fade + 0.05);
    nodes.push(src);
    src.onended = () => {
      for (const n of parts) n.disconnect();
      const i = nodes.indexOf(src);
      if (i >= 0) nodes.splice(i, 1);
    };
    first = false;
    return len;
  };
  return every(500, () => {
    while (next < c.currentTime + 2) next += pass(next);
  });
}

/** Generated stand-in for a recording while it loads (or offline): the nearest of the first sounds. */
const STAND_IN: Partial<Record<MusicTrack, MusicTrack>> = {
  roof: "rain",
  tent: "rain",
  skylight: "rain",
  river: "stream",
  waterfall: "stream",
  thunder: "storm",
  blizzard: "wind",
  cave: "waves",
  jungle: "forest",
  frogs: "night",
  dawn: "forest",
  lake: "waves",
  cicadas: "night",
  subway: "train",
  restaurant: "cafe",
  bookstore: "library",
  rainstreet: "rain",
  clock: "library",
  laundry: "fan",
  office: "fan",
  village: "forest",
  vacuum: "fan",
  hairdryer: "fan",
  dishwasher: "fan",
  shower: "stream",
  alley: "rain",
  station: "cafe",
  fridge: "fan",
};

/** The generated version of a track, on its own level trim. */
function synth(c: BaseAudioContext, out: AudioNode, track: MusicTrack) {
  const base = STAND_IN[track] ?? track;
  const trim = gain(c, db(TRIM[base] ?? 0));
  trim.connect(out);
  const built = BUILD[base](c, trim);
  return { nodes: [trim, ...built.nodes], stop: built.stop };
}

/**
 * A recorded track: the recording when it is decoded, otherwise the generated version at once,
 * crossfading into the recording as soon as it arrives.
 */
function recorded(c: BaseAudioContext, out: AudioNode, track: MusicTrack): { nodes: AudioNode[]; stop?: Stop } {
  const nodes: AudioNode[] = [];
  const level = gain(c, REC_GAIN * db(REC_TRIM[track] ?? 0));
  level.connect(out);
  nodes.push(level);
  const ready = decoded.get(track);
  if (ready) return { nodes, stop: texture(c, level, ready, track, nodes) };

  let stopRec: Stop | undefined;
  let done = false;
  const stand = gain(c, 1);
  stand.connect(out);
  const s = synth(c, stand, track);
  nodes.push(stand, ...s.nodes);
  void recording(c, track).then((buf) => {
    if (!buf || done) return;
    // Equal-power crossfade from the stand-in to the recording (exponential ramps would leave a hole).
    const t = c.currentTime + 0.02;
    const peak = REC_GAIN * db(REC_TRIM[track] ?? 0);
    level.gain.setValueCurveAtTime(CURVE_IN.map((v) => v * peak), t, 2.5);
    stopRec = texture(c, level, buf, track, nodes);
    stand.gain.setValueCurveAtTime(CURVE_OUT, t, 2.5);
    setTimeout(() => {
      s.stop?.();
      for (const n of [stand, ...s.nodes]) {
        try {
          if ("stop" in n && typeof (n as AudioScheduledSourceNode).stop === "function") (n as AudioScheduledSourceNode).stop();
        } catch {
          /* already stopped */
        }
        n.disconnect();
        const i = nodes.indexOf(n);
        if (i >= 0) nodes.splice(i, 1);
      }
    }, 2700);
  });
  return {
    nodes,
    stop: () => {
      done = true;
      s.stop?.();
      stopRec?.();
    },
  };
}

/** Builds a track on its own bus that fades in; the returned stop fades it out and frees it. */
function startOn(c: AudioContext, dest: AudioNode, track: MusicTrack): Stop {
  const bus = c.createGain();
  bus.gain.setValueAtTime(0.0001, c.currentTime);
  bus.gain.exponentialRampToValueAtTime(1, c.currentTime + FADE);
  bus.connect(dest);
  const built = isRecorded(track) ? recorded(c, bus, track) : synth(c, bus, track);
  return () => {
    built.stop?.();
    const t = c.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
    bus.gain.exponentialRampToValueAtTime(0.0001, t + FADE);
    setTimeout(() => {
      for (const n of [...built.nodes]) {
        try {
          if ("stop" in n && typeof (n as AudioScheduledSourceNode).stop === "function") (n as AudioScheduledSourceNode).stop();
        } catch {
          /* already stopped */
        }
        n.disconnect();
      }
      bus.disconnect();
    }, FADE * 1000 + 100);
  };
}

function startTrack(track: MusicTrack) {
  const a = audio();
  if (!a) return;
  const { ctx: c, out } = a;
  // Each track gets its own bus, so the old one can fade out while the new one fades in.
  const stop = startOn(c, out, track);
  current?.stop();
  current = { track, stop };
  master!.gain.setTargetAtTime(gainFor(read().volume), c.currentTime, 0.1);
}

/** Starts, swaps or stops the background layer so it matches the settings and the main track. */
function syncBed() {
  const s = read();
  const want = current && s.bed && s.bed !== current.track ? s.bed : null;
  if (bedNow?.track === want) return;
  bedNow?.stop();
  bedNow = null;
  const a = want ? audio() : null;
  if (!a || !want) return;
  const level = a.ctx.createGain();
  level.gain.value = bedGainFor(s.bedVolume);
  level.connect(a.out);
  const stop = startOn(a.ctx, level, want);
  bedNow = {
    track: want,
    level,
    stop: () => {
      stop();
      setTimeout(() => level.disconnect(), FADE * 1000 + 200);
    },
  };
}

/** Plays a track (the picked one when none is given); switching tracks crossfades. */
export function playMusic(track: MusicTrack = read().track) {
  if (current?.track === track && read().playing) return;
  startTrack(track);
  set({ track, playing: !!current });
  syncBed();
}

/** Fades the music out. */
export function stopMusic() {
  current?.stop();
  current = null;
  syncBed();
  if (read().playing) set({ playing: false });
}

export function toggleMusic() {
  if (read().playing) stopMusic();
  else playMusic();
}

/** Picks a track; it starts at once when something is already playing or `play` is set. */
export function pickTrack(track: MusicTrack, play = false) {
  if (read().playing || play) playMusic(track);
  else set({ track });
}

export function setMusicVolume(volume: number) {
  const v = Math.min(1, Math.max(0, volume));
  set({ volume: v });
  if (ctx && master) master.gain.setTargetAtTime(gainFor(v), ctx.currentTime, 0.05);
}

/** Background noise under the track (null turns it off); applies at once while playing. */
export function setMusicBed(bed: MusicTrack | null) {
  set({ bed });
  syncBed();
}

export function setMusicBedVolume(volume: number) {
  const v = Math.min(1, Math.max(0, volume));
  set({ bedVolume: v });
  if (ctx && bedNow) bedNow.level.gain.setTargetAtTime(bedGainFor(v), ctx.currentTime, 0.05);
}

export function setMusicView(view: MusicView) {
  set({ view });
}

export function setMusicAuto(auto: boolean) {
  set({ auto });
}
