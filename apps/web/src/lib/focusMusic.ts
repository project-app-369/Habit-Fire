"use client";

import { useSyncExternalStore } from "react";

/**
 * Focus music library: every sound is generated live with the Web Audio API (noise, filters and
 * oscillators), so there are no audio files to download and nothing under anyone's copyright.
 * One engine for the whole app; the choice of track, the volume and "play while focusing" are kept
 * per device in localStorage (like the other timer options).
 */
export const MUSIC_TRACKS = [
  { id: "rain", group: "nature" },
  { id: "waves", group: "nature" },
  { id: "fire", group: "nature" },
  { id: "wind", group: "nature" },
  { id: "brown", group: "noise" },
  { id: "pink", group: "noise" },
  { id: "pad", group: "music" },
  { id: "chimes", group: "music" },
  { id: "binaural", group: "music" },
] as const;
export type MusicTrack = (typeof MUSIC_TRACKS)[number]["id"];
export type MusicGroup = (typeof MUSIC_TRACKS)[number]["group"];
export const MUSIC_GROUPS: readonly MusicGroup[] = ["nature", "noise", "music"];

export interface MusicState {
  /** Track picked in the library (plays on "play" and with the timer). */
  track: MusicTrack;
  /** 0..1 */
  volume: number;
  /** Starts with a focus block and fades out on breaks, pause and stop. */
  auto: boolean;
  /** Something is sounding now. */
  playing: boolean;
}

const KEY = "hf.focus.music";
const DEFAULTS: MusicState = { track: "rain", volume: 0.6, auto: false, playing: false };
const listeners = new Set<() => void>();
let state: MusicState | null = null;

function read(): MusicState {
  if (state) return state;
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<MusicState>) : {};
    const track = MUSIC_TRACKS.some((t) => t.id === saved.track) ? (saved.track as MusicTrack) : DEFAULTS.track;
    const volume = typeof saved.volume === "number" ? Math.min(1, Math.max(0, saved.volume)) : DEFAULTS.volume;
    state = { track, volume, auto: !!saved.auto, playing: false };
  } catch {
    state = { ...DEFAULTS };
  }
  return state;
}

function set(patch: Partial<MusicState>) {
  state = { ...read(), ...patch };
  try {
    const { track, volume, auto } = state;
    localStorage.setItem(KEY, JSON.stringify({ track, volume, auto }));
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
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let current: { track: MusicTrack; stop: Stop } | null = null;
const buffers: Partial<Record<"white" | "pink" | "brown", AudioBuffer>> = {};
let reverbBuffer: AudioBuffer | null = null;

/** Loudness of the master bus for a slider value (the ear hears roughly in squares). */
const gainFor = (v: number) => 0.9 * v * v;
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

function noise(c: AudioContext, kind: "white" | "pink" | "brown"): AudioBuffer {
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

function loop(c: AudioContext, kind: "white" | "pink" | "brown"): AudioBufferSourceNode {
  const src = c.createBufferSource();
  src.buffer = noise(c, kind);
  src.loop = true;
  src.loopEnd = src.buffer.duration - 0.05;
  // Start somewhere random so two layers of the same noise do not line up.
  src.start(c.currentTime, Math.random() * 4);
  return src;
}

function filter(c: AudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function gain(c: AudioContext, value: number): GainNode {
  const g = c.createGain();
  g.gain.value = value;
  return g;
}

/** Slow wobble of an AudioParam around its value: depth either side, `hz` cycles per second. */
function lfo(c: AudioContext, param: AudioParam, hz: number, depth: number): OscillatorNode {
  const o = c.createOscillator();
  o.frequency.value = hz;
  const g = gain(c, depth);
  o.connect(g).connect(param);
  o.start();
  return o;
}

function reverb(c: AudioContext): ConvolverNode {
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

/** Short filtered noise tick: a raindrop, an ember pop. */
function tick(c: AudioContext, out: AudioNode, at: number, freq: number, level: number, length: number) {
  const src = c.createBufferSource();
  src.buffer = noise(c, "white");
  const f = filter(c, "bandpass", freq, 1.2);
  const g = c.createGain();
  g.gain.setValueAtTime(level, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 5, length + 0.02);
}

/** A soft bell-like note (sine plus a quiet octave), for the chimes and the pad. */
function bell(c: AudioContext, out: AudioNode, at: number, freq: number, level: number, decay: number) {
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

/** Runs `fn` now and then every `ms`, scheduling a little ahead; returns the canceller. */
function every(ms: number, fn: () => void): Stop {
  fn();
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

type Build = (c: AudioContext, out: AudioNode) => { nodes: AudioNode[]; stop?: Stop };

const BUILD: Record<MusicTrack, Build> = {
  rain: (c, out) => {
    const bed = loop(c, "pink");
    const hp = filter(c, "highpass", 500);
    const lp = filter(c, "lowpass", 7000);
    const g = gain(c, 0.55);
    bed.connect(hp).connect(lp).connect(g).connect(out);
    const hiss = loop(c, "white");
    const bp = filter(c, "bandpass", 3200, 0.5);
    const g2 = gain(c, 0.06);
    hiss.connect(bp).connect(g2).connect(out);
    const drops = gain(c, 1);
    drops.connect(out);
    let next = c.currentTime;
    const stop = every(200, () => {
      while (next < c.currentTime + 0.5) {
        next += 0.015 + Math.random() * 0.09;
        tick(c, drops, next, 1800 + Math.random() * 5000, 0.04 + Math.random() * 0.12, 0.02 + Math.random() * 0.04);
      }
    });
    return { nodes: [bed, hiss, drops], stop };
  },
  waves: (c, out) => {
    const bed = loop(c, "brown");
    const lp = filter(c, "lowpass", 700);
    const g = gain(c, 0.45);
    bed.connect(lp).connect(g).connect(out);
    const foam = loop(c, "pink");
    const hp = filter(c, "highpass", 1200);
    const g2 = gain(c, 0.08);
    foam.connect(hp).connect(g2).connect(out);
    // One wave about every 9 seconds: the swell opens the filter and lifts the foam.
    const l1 = lfo(c, lp.frequency, 0.11, 450);
    const l2 = lfo(c, g.gain, 0.11, 0.3);
    const l3 = lfo(c, g2.gain, 0.11, 0.07);
    return { nodes: [bed, foam, l1, l2, l3] };
  },
  fire: (c, out) => {
    const bed = loop(c, "brown");
    const lp = filter(c, "lowpass", 420);
    const g = gain(c, 0.7);
    bed.connect(lp).connect(g).connect(out);
    const flick = lfo(c, g.gain, 0.37, 0.15);
    const pops = gain(c, 1);
    pops.connect(out);
    let next = c.currentTime;
    const stop = every(200, () => {
      while (next < c.currentTime + 0.5) {
        // Crackles come in little bursts.
        next += Math.random() < 0.25 ? 0.01 + Math.random() * 0.04 : 0.08 + Math.random() * 0.5;
        tick(c, pops, next, 1500 + Math.random() * 3500, 0.05 + Math.random() * 0.25, 0.004 + Math.random() * 0.02);
      }
    });
    return { nodes: [bed, flick, pops], stop };
  },
  wind: (c, out) => {
    const src = loop(c, "pink");
    const bp = filter(c, "bandpass", 600, 1.4);
    const g = gain(c, 0.5);
    src.connect(bp).connect(g).connect(out);
    const l1 = lfo(c, bp.frequency, 0.06, 320);
    const l2 = lfo(c, g.gain, 0.035, 0.3);
    const src2 = loop(c, "white");
    const bp2 = filter(c, "bandpass", 1800, 4);
    const g3 = gain(c, 0.03);
    src2.connect(bp2).connect(g3).connect(out);
    const l3 = lfo(c, bp2.frequency, 0.09, 700);
    return { nodes: [src, src2, l1, l2, l3] };
  },
  brown: (c, out) => {
    const src = loop(c, "brown");
    const lp = filter(c, "lowpass", 900);
    const g = gain(c, 0.8);
    src.connect(lp).connect(g).connect(out);
    return { nodes: [src] };
  },
  pink: (c, out) => {
    const src = loop(c, "pink");
    const g = gain(c, 0.55);
    src.connect(g).connect(out);
    return { nodes: [src] };
  },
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
    let i = 0;
    let next = c.currentTime + 0.05;
    const stop = every(1000, () => {
      while (next < c.currentTime + 2) {
        const notes = chords[i++ % chords.length]!;
        for (const n of notes) {
          const o = c.createOscillator();
          o.type = n < 50 ? "sine" : "triangle";
          o.frequency.value = midi(n);
          o.detune.value = (Math.random() - 0.5) * 10;
          const g = c.createGain();
          const peak = n < 50 ? 0.12 : 0.045;
          g.gain.setValueAtTime(0.0001, next);
          g.gain.exponentialRampToValueAtTime(peak, next + 2.5);
          g.gain.setValueAtTime(peak, next + LEN - 0.5);
          g.gain.exponentialRampToValueAtTime(0.0001, next + LEN + 2.5);
          o.connect(g).connect(lp);
          o.start(next);
          o.stop(next + LEN + 2.6);
        }
        next += LEN;
      }
    });
    return { nodes: [lp, wetG, dry], stop };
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
    const scale = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81];
    let next = c.currentTime + 0.1;
    let prev = 4;
    const stop = every(500, () => {
      while (next < c.currentTime + 1.5) {
        // A gentle walk over the pentatonic scale.
        prev = Math.min(scale.length - 1, Math.max(0, prev + Math.round((Math.random() - 0.5) * 4)));
        bell(c, bus, next, midi(scale[prev]!), 0.08 + Math.random() * 0.06, 2.5 + Math.random() * 1.5);
        next += 0.6 + Math.random() * 1.6;
      }
    });
    return { nodes: [bus, wetG, drone], stop };
  },
  binaural: (c, out) => {
    // 14 Hz difference between the ears (beta waves, linked with alert focus); needs headphones.
    const merger = c.createChannelMerger(2);
    const g = gain(c, 0.12);
    merger.connect(g).connect(out);
    const left = c.createOscillator();
    const right = c.createOscillator();
    left.frequency.value = 200;
    right.frequency.value = 214;
    left.connect(merger, 0, 0);
    right.connect(merger, 0, 1);
    left.start();
    right.start();
    const bed = loop(c, "brown");
    const lp = filter(c, "lowpass", 500);
    const g2 = gain(c, 0.25);
    bed.connect(lp).connect(g2).connect(out);
    return { nodes: [left, right, bed] };
  },
};

function startTrack(track: MusicTrack) {
  const a = audio();
  if (!a) return;
  const { ctx: c, out } = a;
  // Each track gets its own bus, so the old one can fade out while the new one fades in.
  const bus = c.createGain();
  bus.gain.setValueAtTime(0.0001, c.currentTime);
  bus.gain.exponentialRampToValueAtTime(1, c.currentTime + FADE);
  bus.connect(out);
  const built = BUILD[track](c, bus);
  const stop: Stop = () => {
    built.stop?.();
    const t = c.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
    bus.gain.exponentialRampToValueAtTime(0.0001, t + FADE);
    setTimeout(() => {
      for (const n of built.nodes) {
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
  current?.stop();
  current = { track, stop };
  master!.gain.setTargetAtTime(gainFor(read().volume), c.currentTime, 0.1);
}

/** Plays a track (the picked one when none is given); switching tracks crossfades. */
export function playMusic(track: MusicTrack = read().track) {
  if (current?.track === track && read().playing) return;
  startTrack(track);
  set({ track, playing: !!current });
}

/** Fades the music out. */
export function stopMusic() {
  current?.stop();
  current = null;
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

export function setMusicAuto(auto: boolean) {
  set({ auto });
}
