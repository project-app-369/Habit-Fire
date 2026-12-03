"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, ChevronsUpDown, Coffee, Maximize2, Minimize2, Pause, PictureInPicture2, Play, SkipForward, Square, Sun, Timer } from "lucide-react";
import { PomodoroIcon, PomodoroRow } from "@/components/ui/PomodoroIcon";
import { ItemIcon } from "@/components/ui/IconPicker";
import { MAX_BREAK_MINUTES, MAX_LONG_BREAK_MINUTES, MIN_BREAK_MINUTES, MIN_LONG_BREAK_MINUTES } from "@habit-fire/core";
import { api, type Habit, type Task } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useFocus, type FocusPhase, type FocusTarget } from "./FocusProvider";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { focusSupport, useFocusPrefs } from "@/lib/focusPrefs";

export const FOCUS_LENGTHS = [15, 25, 30, 45, 50, 60, 90];
/** Break lengths offered in the timer and in Settings. */
export const BREAK_OPTIONS = numberOptions(numberRange(MIN_BREAK_MINUTES, MAX_BREAK_MINUTES));
/** Long break lengths (after every 4th pomodoro), in the timer and in Settings. */
export const LONG_BREAK_OPTIONS = numberOptions(numberRange(MIN_LONG_BREAK_MINUTES, MAX_LONG_BREAK_MINUTES));

export function clock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Circular countdown; the arc empties as the block runs. */
export function TimerRing({
  size,
  stroke,
  progress,
  phase,
  children,
}: {
  size: number;
  stroke: number;
  progress: number;
  phase: FocusPhase;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = phase === "focus" ? "var(--accent)" : "var(--info)";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border-line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))}
          style={{ transition: "stroke-dashoffset var(--dur-base) linear" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

type DocPip = { requestWindow: (opts: { width: number; height: number }) => Promise<Window>; window: Window | null };
const docPip = (): DocPip | null =>
  typeof window !== "undefined" ? ((window as unknown as { documentPictureInPicture?: DocPip }).documentPictureInPicture ?? null) : null;

/**
 * Keeps the screen awake while `on` (Screen Wake Lock). The browser drops the lock when the tab
 * is hidden, so it is taken again when the tab comes back.
 */
function useWakeLock(on: boolean) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!on) return;
    type Sentinel = { release: () => Promise<void>; addEventListener: (t: "release", f: () => void) => void };
    const wl = (navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<Sentinel> } }).wakeLock;
    if (!wl) return;
    let lock: Sentinel | null = null;
    let cancelled = false;
    const take = async () => {
      if (document.visibilityState !== "visible" || lock) return;
      try {
        const l = await wl.request("screen");
        if (cancelled) return void l.release();
        lock = l;
        setHeld(true);
        l.addEventListener("release", () => {
          lock = null;
          setHeld(false);
        });
      } catch {
        /* denied (battery saver, iframe): the timer still runs */
      }
    };
    void take();
    const onVis = () => void take();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release();
      setHeld(false);
    };
  }, [on]);
  return held;
}

/**
 * Floating always-on-top timer window. Chrome / Edge on desktop get a real mini window (Document
 * Picture-in-Picture) with the app's own controls; other browsers that can float a video (Safari,
 * Chrome on Android) get the timer drawn on a canvas and played as a Picture-in-Picture video.
 */
function usePipWindow(paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const [win, setWin] = useState<Window | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    const s = focusSupport();
    setSupported(s.docPip || s.videoPip);
  }, []);
  const paintRef = useRef(paint);
  paintRef.current = paint;

  async function open() {
    const dp = docPip();
    if (!dp) return openVideo();
    if (dp.window) return setWin(dp.window);
    const w = await dp.requestWindow({ width: 300, height: 190 });
    // Same styles, theme and fonts as the app.
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        const style = w.document.createElement("style");
        style.textContent = Array.from(sheet.cssRules)
          .map((r) => r.cssText)
          .join("\n");
        w.document.head.appendChild(style);
      } catch {
        if (sheet.href) {
          const link = w.document.createElement("link");
          link.rel = "stylesheet";
          link.href = sheet.href;
          w.document.head.appendChild(link);
        }
      }
    }
    for (const a of Array.from(document.documentElement.attributes)) w.document.documentElement.setAttribute(a.name, a.value);
    w.document.body.className = document.body.className;
    w.document.title = "Habit Fire";
    w.addEventListener("pagehide", () => setWin(null));
    setWin(w);
  }

  async function openVideo() {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 270;
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof canvas.captureStream !== "function") return;
    paintRef.current(ctx, canvas.width, canvas.height);
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.srcObject = canvas.captureStream(4);
    // Off screen but in the page: some browsers only float videos that are attached.
    v.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none";
    document.body.appendChild(v);
    (v as HTMLVideoElement & { _canvas?: HTMLCanvasElement })._canvas = canvas;
    try {
      await v.play();
      await v.requestPictureInPicture();
      v.addEventListener("leavepictureinpicture", () => {
        v.remove();
        setVideo((cur) => (cur === v ? null : cur));
      });
      setVideo(v);
    } catch {
      v.remove();
    }
  }

  function close() {
    win?.close();
    setWin(null);
    if (video) {
      if (document.pictureInPictureElement === video) void document.exitPictureInPicture().catch(() => {});
      video.remove();
      setVideo(null);
    }
  }
  // Follow theme changes in the main window.
  useEffect(() => {
    if (!win) return;
    const sync = () => {
      for (const a of Array.from(document.documentElement.attributes)) win.document.documentElement.setAttribute(a.name, a.value);
    };
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true });
    return () => obs.disconnect();
  }, [win]);
  /** Redraws the video frame; called whenever the time on screen changes. */
  const redraw = () => {
    const canvas = (video as (HTMLVideoElement & { _canvas?: HTMLCanvasElement }) | null)?._canvas;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) paintRef.current(ctx, canvas.width, canvas.height);
  };
  return { win, open: !!win || !!video, supported, openWindow: open, close, redraw };
}

/** Draws the timer for the video Picture-in-Picture: ring, time, phase and what it is for. */
function paintTimer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: { remaining: number; progress: number; phase: FocusPhase; label: string; title: string; dark: boolean },
) {
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue("--accent").trim() || "#ff8a3d";
  const info = css.getPropertyValue("--color-info").trim() || "#1fb8b0";
  const tone = t.phase === "focus" ? accent : info;
  ctx.fillStyle = t.dark ? "#101114" : "#f6f7f9";
  ctx.fillRect(0, 0, w, h);
  const r = h * 0.36;
  const cx = h * 0.5;
  const cy = h * 0.5;
  ctx.lineWidth = h * 0.05;
  ctx.lineCap = "round";
  ctx.strokeStyle = t.dark ? "#26282e" : "#e7e9ee";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = tone;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, t.progress)));
  ctx.stroke();
  ctx.fillStyle = t.dark ? "#fafafa" : "#18181b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(h * 0.16)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(clock(t.remaining), cx, cy);
  ctx.textAlign = "left";
  ctx.fillStyle = tone;
  ctx.font = `700 ${Math.round(h * 0.075)}px system-ui, sans-serif`;
  ctx.fillText(t.label.toUpperCase(), h * 1.02, h * 0.4);
  ctx.fillStyle = t.dark ? "#d4d4d8" : "#3f3f46";
  ctx.font = `600 ${Math.round(h * 0.085)}px system-ui, sans-serif`;
  let title = t.title;
  while (title.length > 1 && ctx.measureText(title).width > w - h * 1.08) title = title.slice(0, -2) + "…";
  ctx.fillText(title, h * 1.02, h * 0.58);
}

type Choice = { target: NonNullable<FocusTarget>; icon: string | null; minutes: number; meta: string };

/** Dropdown to choose what the next pomodoro is for: free focus, a pomodoro habit or an open task. */
function TargetPicker({ big }: { big?: boolean }) {
  const f = useFocus();
  const m = useT();
  const [open, setOpen] = useState(false);
  const [habits, setHabits] = useState<Choice[] | null>(null);
  const [tasks, setTasks] = useState<Choice[] | null>(null);
  const current = f.timer?.target ?? null;

  useEffect(() => {
    if (!open) return;
    let alive = true;
    void api<{ habits: Habit[] }>("/api/habits")
      .then((r) => {
        if (!alive) return;
        setHabits(
          r.habits
            .filter((h) => h.trackingType === "pomodoro" && !h.isArchived)
            .map((h) => ({
              target: { kind: "habit" as const, id: h.id, title: h.title },
              icon: h.icon,
              minutes: h.pomodoroMinutes,
              meta: `${h.todayValue ?? 0}/${h.targetValue} · ${h.pomodoroMinutes}′`,
            })),
        );
      })
      .catch(() => alive && setHabits([]));
    void api<{ tasks: Task[] }>("/api/tasks?status=inbox,today,scheduled")
      .then((r) => {
        if (!alive) return;
        setTasks(
          r.tasks.map((t) => ({
            target: { kind: "task" as const, id: t.id, title: t.title },
            icon: t.icon,
            minutes: t.pomodoroMinutes,
            meta: t.estimatedPomodoros > 0 ? `${t.completedPomodoros}/${t.estimatedPomodoros} · ${t.pomodoroMinutes}′` : `${t.pomodoroMinutes}′`,
          })),
        );
      })
      .catch(() => alive && setTasks([]));
    return () => {
      alive = false;
    };
  }, [open]);

  function pick(c: Choice | null) {
    f.setTarget(c ? c.target : null, c ? c.minutes : undefined);
    setOpen(false);
  }

  const loading = habits === null || tasks === null;
  const row = (c: Choice) => {
    const on = current?.id === c.target.id;
    return (
      <li key={`${c.target.kind}:${c.target.id}`}>
        <button
          type="button"
          role="option"
          aria-selected={on}
          onClick={() => pick(c)}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-base ${on ? "bg-base text-zinc-50" : "text-zinc-200"}`}
        >
          {c.icon ? <ItemIcon icon={c.icon} className="text-base" /> : <PomodoroIcon size={14} className="text-accent" />}
          <span className="min-w-0 flex-1 truncate">{c.target.title}</span>
          <span className="shrink-0 text-[11px] tabular-nums text-zinc-500">{c.meta}</span>
          {on && <Check className="h-4 w-4 shrink-0 text-accent" />}
        </button>
      </li>
    );
  };

  return (
    <div className={`relative w-full ${big ? "max-w-md" : "max-w-xs"}`}>
      <span className="mb-1 block text-center text-[11px] text-zinc-500">{m.focus.pickTarget}</span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="input flex w-full items-center gap-2 text-left"
      >
        <span className="min-w-0 flex-1 truncate font-semibold text-zinc-100">{current?.title ?? m.focus.freeFocus}</span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-zinc-500" />
      </button>
      {open && (
        <div className="card absolute inset-x-0 top-full z-10 mt-1 max-h-[min(50dvh,20rem)] overflow-y-auto p-1 shadow-2xl shadow-black/50" role="listbox">
          <ul>
            <li>
              <button
                type="button"
                role="option"
                aria-selected={!current}
                onClick={() => pick(null)}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-base ${!current ? "bg-base text-zinc-50" : "text-zinc-200"}`}
              >
                <Timer className="h-4 w-4 text-accent" />
                <span className="flex-1">{m.focus.freeFocus}</span>
                {!current && <Check className="h-4 w-4 text-accent" />}
              </button>
            </li>
          </ul>
          {loading ? (
            <p className="px-2.5 py-2 text-xs text-zinc-500">{m.focus.loading}</p>
          ) : habits!.length + tasks!.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-zinc-500">{m.focus.noTargets}</p>
          ) : (
            <>
              {habits!.length > 0 && (
                <>
                  <p className="meta px-2.5 pb-1 pt-2">{m.focus.pomodoroHabits}</p>
                  <ul>{habits!.map(row)}</ul>
                </>
              )}
              {tasks!.length > 0 && (
                <>
                  <p className="meta px-2.5 pb-1 pt-2">{m.focus.openTasks}</p>
                  <ul>{tasks!.map(row)}</ul>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** The small timer drawn inside the floating Picture-in-Picture window. */
function PipTimer() {
  const f = useFocus();
  const m = useT();
  const { timer, remaining, running } = f;
  if (!timer) return null;
  const isBreak = timer.phase !== "focus";
  const progress = timer.plannedSec ? remaining / timer.plannedSec : 0;
  return (
    <div className="flex h-dvh items-center justify-center gap-4 bg-[color:var(--bg)] px-4">
      <TimerRing size={120} stroke={7} progress={progress} phase={timer.phase}>
        <span className={`font-mono text-2xl font-bold tabular-nums ${isBreak ? "text-info" : "text-zinc-50"}`}>{clock(remaining)}</span>
      </TimerRing>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className={`text-[11px] font-semibold uppercase tracking-wider ${isBreak ? "text-info" : "text-accent"}`}>{m.focus.phase[timer.phase]}</p>
        <p className="truncate text-sm font-semibold text-zinc-200">{timer.target?.title ?? m.focus.freeFocus}</p>
        <div className="flex gap-2">
          <button
            type="button"
            className={`btn h-10 w-10 rounded-full p-0 ${isBreak ? "bg-info text-base" : "btn-primary"}`}
            onClick={running ? f.pause : f.resume}
            aria-label={running ? m.focus.pause : m.focus.start}
          >
            {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
          </button>
          <button type="button" className="btn btn-ghost h-10 w-10 rounded-full p-0" onClick={f.skip} aria-label={isBreak ? m.focus.skipBreak : m.focus.skipToBreak}>
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Mini player that follows the user across tabs, the focus sheet, and the full-screen focus view. */
export function FocusDock() {
  const f = useFocus();
  const m = useT();
  const PHASE_LABEL = m.focus.phase;
  const formatMinutes = m.common.duration;
  const { timer, remaining, running, sheetOpen, setSheetOpen, fullscreen, setFullscreen } = f;
  const prefs = useFocusPrefs();
  const pip = usePipWindow((ctx, w, h) => {
    if (!timer) return;
    paintTimer(ctx, w, h, {
      remaining,
      progress: timer.plannedSec ? remaining / timer.plannedSec : 0,
      phase: timer.phase,
      label: PHASE_LABEL[timer.phase],
      title: timer.target?.title ?? m.focus.freeFocus,
      dark: (document.documentElement.dataset.theme ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark",
    });
  });
  // Background mode on a phone: keep the screen on while a block runs, or the system freezes the page.
  const [coarse, setCoarse] = useState(false);
  useEffect(() => setCoarse(window.matchMedia("(pointer: coarse)").matches), []);
  const awake = useWakeLock((fullscreen && !!timer) || (prefs.background && coarse && running));
  // Video Picture-in-Picture shows a drawn frame: redraw it whenever the time changes.
  useEffect(() => {
    if (pip.open && !pip.win) pip.redraw();
  });
  // "Keep on top of other windows": the floating timer opens by itself when a block starts
  // (the press on Start counts as the user's go-ahead, which browsers require for a new window).
  const wasRunning = useRef(running);
  useEffect(() => {
    if (running && !wasRunning.current && prefs.onTop && pip.supported && !pip.open) void pip.openWindow().catch(() => {});
    wasRunning.current = running;
  }, [running, prefs.onTop, pip]);
  // The Focus tab draws the timer itself (full screen still comes from here).

  useEffect(() => {
    if (!timer) return;
    const base = "Habit Fire";
    document.title = `${clock(remaining)} · ${PHASE_LABEL[timer.phase]} · ${base}`;
    return () => {
      document.title = base;
    };
  }, [timer, remaining]);

  // Leave room at the bottom of the page so the mini player never hides the last rows.
  const docked = !!timer;
  useEffect(() => {
    document.body.toggleAttribute("data-focus-dock", docked);
    return () => document.body.removeAttribute("data-focus-dock");
  }, [docked]);

  // Full screen: ask the browser for real full screen (where allowed); leaving it (Esc) leaves the view too.
  useEffect(() => {
    if (!fullscreen) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      return;
    }
    const root = document.documentElement;
    if (!document.fullscreenElement && root.requestFullscreen) void root.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    const onChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [fullscreen, setFullscreen]);

  // Closing the timer closes the floating window too.
  useEffect(() => {
    if (!timer && pip.open) pip.close();
  }, [timer, pip]);

  if (!timer) return null;
  const progress = timer.plannedSec ? remaining / timer.plannedSec : 0;
  const isBreak = timer.phase !== "focus";
  const ready = timer.phase === "focus" && !timer.startedAt;
  const showSheet = sheetOpen || fullscreen;
  // Smaller ring while the length and break pickers are on screen.
  const ring = fullscreen ? (ready ? "min(64vw, 30dvh, 20rem)" : isBreak ? "min(72vw, 46dvh, 24rem)" : "min(78vw, 56dvh, 26rem)") : null;

  const pipButton = pip.supported && (
    <button
      type="button"
      className="icon-btn"
      onClick={() => (pip.open ? pip.close() : void pip.openWindow().catch(() => {}))}
      aria-label={pip.open ? m.focus.pipClose : m.focus.pip}
      aria-pressed={pip.open}
      title={pip.open ? m.focus.pipClose : m.focus.pip}
    >
      <PictureInPicture2 className={`h-5 w-5 ${pip.open ? "text-accent" : ""}`} />
    </button>
  );

  return (
    <>
      {pip.win && createPortal(<PipTimer />, pip.win.document.body)}

      {!showSheet && (
        <div className="animate-rise fixed inset-x-3 bottom-[calc(var(--nav-h)+0.25rem+env(safe-area-inset-bottom))] z-40 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-80">
          <div className="card flex items-center gap-3 px-3 py-2 shadow-2xl shadow-black/60">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
              aria-label={m.focus.openTimer}
            >
              <TimerRing size={40} stroke={4} progress={progress} phase={timer.phase}>
                {isBreak ? <Coffee className="h-4 w-4 text-info" /> : <Timer className="h-4 w-4 text-accent" />}
              </TimerRing>
              <span className="min-w-0">
                <span className={`block font-mono text-lg font-bold tabular-nums ${isBreak ? "text-info" : "text-zinc-100"}`}>{clock(remaining)}</span>
                <span className="block truncate text-[11px] text-zinc-500">
                  {PHASE_LABEL[timer.phase]}
                  {timer.target ? ` · ${timer.target.title}` : ""}
                </span>
              </span>
            </button>
            <button
              type="button"
              className="tap rounded-full p-2 text-zinc-300 hover:bg-base"
              onClick={running ? f.pause : f.resume}
              aria-label={running ? m.focus.pause : m.focus.start}
            >
              {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </button>
            <button
              type="button"
              className="tap rounded-full p-2 text-zinc-500 hover:bg-base"
              onClick={() => setFullscreen(true)}
              aria-label={m.focus.fullscreen}
              title={m.focus.fullscreen}
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button type="button" className="tap rounded-full p-2 text-zinc-500 hover:bg-base" onClick={f.stop} aria-label={m.focus.stopTimer}>
              <Square className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {showSheet && (
        <div
          className={
            fullscreen
              ? "animate-fade fixed inset-0 z-[70] flex items-center justify-center bg-[color:var(--bg)]"
              : "animate-fade fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
          }
          onClick={() => !fullscreen && setSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-label={m.focus.dialog}
            className={
              fullscreen
                ? "relative flex h-dvh w-full max-w-2xl flex-col items-center gap-5 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6"
                : "sheet-up card relative flex max-h-dvh w-full flex-col items-center gap-5 overflow-y-auto rounded-b-none px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4 sm:max-w-md sm:rounded-b-xl sm:pb-6"
            }
            onClick={(e) => e.stopPropagation()}
          >
            {!fullscreen && <div className="mx-auto h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />}
            <div className="flex w-full shrink-0 items-center justify-between gap-2">
              <p className={`text-xs font-semibold uppercase tracking-wider ${isBreak ? "text-info" : "text-accent"}`}>{PHASE_LABEL[timer.phase]}</p>
              <div className="flex items-center gap-1">
                {fullscreen && awake && (
                  <span className="mr-1 hidden items-center gap-1 text-[11px] text-zinc-500 sm:inline-flex">
                    <Sun className="h-3.5 w-3.5" aria-hidden /> {m.focus.screenOn}
                  </span>
                )}
                {pipButton}
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setFullscreen(!fullscreen)}
                  aria-label={fullscreen ? m.focus.exitFullscreen : m.focus.fullscreen}
                  title={fullscreen ? m.focus.exitFullscreen : m.focus.fullscreen}
                >
                  {fullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
                </button>
                {!fullscreen && (
                  <button type="button" className="icon-btn" onClick={() => setSheetOpen(false)} aria-label={m.focus.minimise} title={m.focus.keepRunning}>
                    <ChevronDown className="h-5 w-5" />
                  </button>
                )}
              </div>
            </div>

            {fullscreen && <div className="-mt-5 flex-1" aria-hidden />}
            {ready ? (
              <TargetPicker big={fullscreen} />
            ) : (
              <p className={`max-w-full truncate text-center font-semibold text-zinc-200 ${fullscreen ? "text-xl" : "text-[1rem]"}`}>
                {timer.target?.title ?? m.focus.freeFocus}
              </p>
            )}

            <div className="shrink-0" style={ring ? { width: ring, height: ring } : undefined}>
              <FluidRing fluid={!!ring} progress={progress} phase={timer.phase}>
                <span className={`font-mono font-bold tabular-nums ${fullscreen ? "text-[clamp(3rem,14vmin,6.5rem)]" : "text-5xl"} ${isBreak ? "text-info" : "text-zinc-50"}`}>
                  {clock(remaining)}
                </span>
                <span className="mt-1 text-xs text-zinc-500">{running ? m.focus.running : ready ? m.focus.ready : m.focus.paused}</span>
              </FluidRing>
            </div>

            {ready && (
              <WheelPicker
                orientation="horizontal"
                ariaLabel={m.focus.length}
                unit={m.common.min}
                className="w-full max-w-xs"
                value={Math.round(timer.plannedSec / 60)}
                options={numberOptions(numberRange(5, 120, 5, [Math.round(timer.plannedSec / 60)]))}
                onChange={(m) => f.setMinutes(m)}
              />
            )}

            {(ready || timer.phase === "short") && (
              <div className="flex w-full max-w-xs flex-col items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  <Coffee className="h-3.5 w-3.5 text-info" aria-hidden /> {m.focus.breakLength}
                </span>
                <WheelPicker
                  orientation="horizontal"
                  ariaLabel={m.focus.breakLength}
                  unit={m.common.min}
                  className="w-full"
                  value={f.breakMinutes}
                  options={BREAK_OPTIONS}
                  onChange={(v) => f.setBreakMinutes(v)}
                />
              </div>
            )}

            {(ready || timer.phase === "long") && (
              <div className="flex w-full max-w-xs flex-col items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  <Coffee className="h-3.5 w-3.5 text-info" aria-hidden /> {m.focus.longBreakLength}
                </span>
                <WheelPicker
                  orientation="horizontal"
                  ariaLabel={m.focus.longBreakLength}
                  unit={m.common.min}
                  className="w-full"
                  value={f.longBreakMinutes}
                  options={LONG_BREAK_OPTIONS}
                  onChange={(v) => f.setLongBreakMinutes(v)}
                />
              </div>
            )}

            <div className="flex shrink-0 items-center gap-4">
              <button type="button" className="btn btn-ghost h-12 w-12 rounded-full p-0" onClick={f.stop} aria-label={m.focus.stop}>
                <Square className="h-5 w-5" />
              </button>
              <button
                type="button"
                className={`btn h-16 w-16 rounded-full p-0 ${isBreak ? "bg-info text-base" : "btn-primary"}`}
                onClick={running ? f.pause : f.resume}
                aria-label={running ? m.focus.pause : m.focus.start}
              >
                {running ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7 translate-x-0.5" />}
              </button>
              <button
                type="button"
                className="btn btn-ghost h-12 w-12 rounded-full p-0"
                onClick={f.skip}
                aria-label={isBreak ? m.focus.skipBreak : m.focus.skipToBreak}
              >
                <SkipForward className="h-5 w-5" />
              </button>
            </div>

            <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line pt-4 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1">
                {m.focus.run(timer.cycle)} {timer.cycle > 0 && <PomodoroRow n={timer.cycle} />}
              </span>
              {f.summary && <span>{m.focus.todayLine(f.summary.pomodoros, formatMinutes(Math.round(f.summary.seconds / 60)))}</span>}
            </div>
            {!fullscreen && <p className="-mt-2 text-center text-[11px] text-zinc-600">{m.focus.note}</p>}
            {fullscreen && <div className="-mt-5 flex-1" aria-hidden />}
          </div>
        </div>
      )}
    </>
  );
}

/** TimerRing that can also fill its parent box (full-screen view) instead of a fixed pixel size. */
function FluidRing({ fluid, progress, phase, children }: { fluid: boolean; progress: number; phase: FocusPhase; children?: React.ReactNode }) {
  if (!fluid)
    return (
      <TimerRing size={232} stroke={10} progress={progress} phase={phase}>
        {children}
      </TimerRing>
    );
  const size = 400;
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = phase === "focus" ? "var(--accent)" : "var(--info)";
  return (
    <div className="relative h-full w-full">
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border-line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))}
          style={{ transition: "stroke-dashoffset var(--dur-base) linear" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/** Header button that opens Pomodoro mode: the timer, ready, with a picker for what to focus on. */
export function FocusHeaderButton() {
  const f = useFocus();
  const m = useT();
  const on = !!f.timer;
  return (
    <button
      type="button"
      className="shell-action shell-icon focus-entry"
      onClick={() => (on ? f.setSheetOpen(true) : f.prepare(null))}
      aria-label={on ? m.focus.openTimer : m.focus.enterMode}
      title={on ? m.focus.openTimer : m.focus.enterMode}
    >
      <Timer className={`h-5 w-5 ${on ? "text-accent" : ""}`} />
    </button>
  );
}
