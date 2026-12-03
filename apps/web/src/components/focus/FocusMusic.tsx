"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, CloudRain, Flame, Music2, Pause, Play, Sparkles, Waves, Wind, Headphones, Volume2, Radio, Bell } from "lucide-react";
import { Sheet } from "@/components/Sheet";
import { Switch } from "@/components/ui/Switch";
import { useFocus } from "./FocusProvider";
import {
  MUSIC_GROUPS,
  MUSIC_TRACKS,
  pickTrack,
  playMusic,
  setMusicAuto,
  setMusicVolume,
  stopMusic,
  toggleMusic,
  useFocusMusic,
  type MusicTrack,
} from "@/lib/focusMusic";
import { useT } from "@/lib/i18n";
import "./focus-extras.css";

const ICONS: Record<MusicTrack, typeof Music2> = {
  rain: CloudRain,
  waves: Waves,
  fire: Flame,
  wind: Wind,
  brown: Radio,
  pink: AudioLines,
  pad: Sparkles,
  chimes: Bell,
  binaural: Headphones,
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
      <Sheet open={open} onClose={() => setOpen(false)} title={m.focusMusic.title}>
        <FocusMusicLibrary />
      </Sheet>
    </>
  );
}

/** The library: tracks by group, play/pause, volume and "play while focusing". */
export function FocusMusicLibrary() {
  const m = useT();
  const t = m.focusMusic;
  const music = useFocusMusic();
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
          <p className="truncate text-sm font-semibold text-zinc-100">{t.tracks[music.track]?.name}</p>
          <label className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
            <Volume2 className="h-4 w-4 shrink-0" aria-hidden />
            <span className="sr-only">{t.volume}</span>
            <input
              type="range"
              className="music-volume min-w-0 flex-1"
              min={0}
              max={100}
              step={1}
              value={Math.round(music.volume * 100)}
              onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
              aria-label={t.volume}
            />
          </label>
        </div>
      </div>

      {MUSIC_GROUPS.map((g) => (
        <div key={g} className="flex flex-col gap-2">
          <p className="eyebrow">{t.groups[g]}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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

      <div className="border-t border-line pt-3">
        <Switch on={music.auto} onChange={setMusicAuto} label={t.auto} note={t.autoNote} />
      </div>
      <p className="text-xs leading-snug text-zinc-500">{t.generated}</p>
    </div>
  );
}
