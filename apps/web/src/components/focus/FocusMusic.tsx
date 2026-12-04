"use client";

import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  AudioWaveform,
  Bell,
  Bird,
  BookOpen,
  Brain,
  CloudLightning,
  CloudRain,
  Coffee,
  Disc3,
  Droplets,
  Fan,
  Flame,
  Headphones,
  Keyboard,
  Layers,
  Leaf,
  Moon,
  Music2,
  Orbit,
  Pause,
  Piano,
  Plane,
  Play,
  Radio,
  Sparkles,
  TrainFront,
  Volume2,
  Waves,
  Wind,
} from "lucide-react";
import { Sheet } from "@/components/Sheet";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { useFocus } from "./FocusProvider";
import {
  BED_TRACKS,
  MUSIC_GROUPS,
  MUSIC_TRACKS,
  pickTrack,
  playMusic,
  setMusicAuto,
  setMusicBed,
  setMusicBedVolume,
  setMusicView,
  setMusicVolume,
  stopMusic,
  toggleMusic,
  useFocusMusic,
  type MusicTrack,
  type MusicView,
} from "@/lib/focusMusic";
import { useT } from "@/lib/i18n";
import "./focus-extras.css";

const ICONS: Record<MusicTrack, typeof Music2> = {
  rain: CloudRain,
  storm: CloudLightning,
  waves: Waves,
  stream: Droplets,
  fire: Flame,
  wind: Wind,
  forest: Bird,
  night: Moon,
  white: AudioWaveform,
  pink: AudioLines,
  brown: Radio,
  green: Leaf,
  deep: Disc3,
  cafe: Coffee,
  library: BookOpen,
  keyboard: Keyboard,
  train: TrainFront,
  cabin: Plane,
  fan: Fan,
  pad: Sparkles,
  keys: Piano,
  chimes: Bell,
  drone: Orbit,
  binaural: Headphones,
  alpha: Brain,
};

/**
 * "Play while focusing": follows the timer. Music starts when a focus block runs and fades out on a
 * break, pause or stop. It only acts when that changes, so pressing play or pause by hand still wins
 * until the next change.
 */
export function FocusMusicAuto() {
  const f = useFocus();
  const music = useFocusMusic();
  const want = music.auto && !!f.timer && f.running && f.timer.phase === "focus";
  const prev = useRef<boolean | null>(null);
  useEffect(() => {
    if (prev.current === want) return;
    const first = prev.current === null;
    prev.current = want;
    if (first && !want) return; // nothing to stop on page load
    if (want) playMusic();
    else if (music.auto) stopMusic();
  }, [want, music.auto]);
  return null;
}

/** Icon button for the Pomodoro screen's icon row; lit while music plays. Opens the library. */
export function FocusMusicButton() {
  const m = useT();
  const music = useFocusMusic();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="focus-icon"
        data-on={music.playing}
        aria-pressed={music.playing}
        aria-label={m.focusMusic.open}
        title={m.focusMusic.open}
        onClick={() => setOpen(true)}
      >
        <Music2 aria-hidden />
      </button>
      {/* Above the running Pomodoro sheet (z-60) and full screen (z-70), so the library is never hidden behind the timer. */}
      <Sheet open={open} onClose={() => setOpen(false)} title={m.focusMusic.title} layer="z-[80]">
        <FocusMusicLibrary />
      </Sheet>
    </>
  );
}

function VolumeSlider({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 text-xs text-zinc-500">
      <Volume2 className="h-4 w-4 shrink-0" aria-hidden />
      <span className="sr-only">{label}</span>
      <input
        type="range"
        className="music-volume min-w-0 flex-1"
        min={0}
        max={100}
        step={1}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        aria-label={label}
      />
    </label>
  );
}

/** The library: a group filter, tracks by group, a background noise layer, volume and "play while focusing". */
export function FocusMusicLibrary() {
  const m = useT();
  const t = m.focusMusic;
  const music = useFocusMusic();
  const groups = music.view === "all" ? MUSIC_GROUPS : MUSIC_GROUPS.filter((g) => g === music.view);
  const bedOn = !!music.bed && music.bed !== music.track;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="btn btn-primary h-11 w-11 shrink-0 rounded-full p-0"
          onClick={toggleMusic}
          aria-label={music.playing ? t.pause : t.play}
          title={music.playing ? t.pause : t.play}
        >
          {music.playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-zinc-100">
            {t.tracks[music.track]?.name}
            {bedOn && <span className="font-normal text-zinc-500"> + {t.tracks[music.bed!]?.name}</span>}
          </p>
          <div className="mt-1">
            <VolumeSlider value={music.volume} onChange={setMusicVolume} label={t.volume} />
          </div>
        </div>
      </div>

      <Segmented<MusicView>
        size="sm"
        ariaLabel={t.filter}
        value={music.view}
        onChange={setMusicView}
        maxPerRow={3}
        maxPerRowWide={5}
        options={[{ value: "all", label: t.all }, ...MUSIC_GROUPS.map((g) => ({ value: g, label: t.groups[g] }))]}
      />

      {groups.map((g) => (
        <div key={g} className="flex flex-col gap-2">
          {music.view === "all" && <p className="eyebrow">{t.groups[g]}</p>}
          <div className="grid grid-cols-2 gap-2">
            {MUSIC_TRACKS.filter((x) => x.group === g).map(({ id }) => {
              const Icon = ICONS[id];
              const on = music.track === id;
              return (
                <button
                  key={id}
                  type="button"
                  className="music-track"
                  data-on={on}
                  data-playing={on && music.playing}
                  aria-pressed={on}
                  onClick={() => (on ? toggleMusic() : pickTrack(id, true))}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden />
                  <span className="min-w-0 text-left">
                    <span className="block truncate text-sm font-semibold">{t.tracks[id]?.name}</span>
                    <span className="block truncate text-[11px] leading-tight opacity-75">{t.tracks[id]?.note}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
          <p className="text-sm font-semibold text-zinc-100">{t.bed}</p>
        </div>
        <p className="text-xs leading-snug text-zinc-500">{t.bedNote}</p>
        <Segmented<string>
          size="sm"
          ariaLabel={t.bed}
          value={music.bed ?? "off"}
          onChange={(v) => setMusicBed(v === "off" ? null : (v as MusicTrack))}
          maxPerRow={3}
          options={[{ value: "off", label: t.bedOff }, ...BED_TRACKS.map((id) => ({ value: id, label: t.bedNames[id] ?? id }))]}
        />
        {music.bed && <VolumeSlider value={music.bedVolume} onChange={setMusicBedVolume} label={t.bedVolume} />}
      </div>

      <div className="border-t border-line pt-3">
        <Switch on={music.auto} onChange={setMusicAuto} label={t.auto} note={t.autoNote} />
      </div>
      <p className="text-xs leading-snug text-zinc-500">{t.generated}</p>
    </div>
  );
}
