"use client";

import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

export interface WheelOption<T extends string | number> {
  value: T;
  label: string;
}

/** Numbers from..to by step, plus any extra values (e.g. a stored value off the step), sorted. */
export function numberRange(from: number, to: number, step = 1, extra: number[] = []): number[] {
  const out = new Set<number>();
  for (let n = from; n <= to; n += step) out.add(n);
  for (const e of extra) if (Number.isFinite(e)) out.add(e);
  return Array.from(out).sort((a, b) => a - b);
}

export function numberOptions(values: number[], format: (n: number) => string = String): WheelOption<number>[] {
  return values.map((v) => ({ value: v, label: format(v) }));
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * iOS-style horizontal dial: a snapping drum you flick, drag, scroll, tap or drive with arrow keys.
 * Always sideways, so it never fights the page's vertical scroll. The value commits when it settles.
 */
function WheelDial<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  unit,
  unitLabel,
  itemSize,
  autoFocus = false,
  flat = false,
  className = "",
}: {
  value: T;
  options: readonly WheelOption<T>[];
  onChange: (v: T) => void;
  ariaLabel?: string;
  unit?: React.ReactNode;
  unitLabel?: string;
  itemSize?: number;
  autoFocus?: boolean;
  /** No drum bend: neighbours only fade with distance (the open dial on the Pomodoro screen). */
  flat?: boolean;
  className?: string;
}) {
  const unitText = unitLabel ?? (typeof unit === "string" ? unit : undefined);
  const vertical = false as boolean;
  const size = itemSize ?? 56;
  const wheel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLDivElement | null)[]>([]);
  const valueRef = useRef(value);
  valueRef.current = value;
  const lastTick = useRef(-1);
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drag = useRef<{ start: number; scroll: number; moved: boolean } | null>(null);
  const raf = useRef(0);

  const found = options.findIndex((o) => o.value === value);
  const index = found < 0 ? 0 : found;

  const pos = useCallback(() => {
    const el = scroller.current;
    return el ? (vertical ? el.scrollTop : el.scrollLeft) : 0;
  }, [vertical]);

  const scrollToIndex = useCallback(
    (i: number, smooth: boolean) => {
      const el = scroller.current;
      if (!el) return;
      const to = i * size;
      el.scrollTo({ [vertical ? "top" : "left"]: to, behavior: smooth ? "smooth" : "auto" });
    },
    [size, vertical],
  );

  /** Bend each row around the drum by its distance from the centre. */
  const paint = useCallback(() => {
    const p = pos() / size;
    items.current.forEach((el, i) => {
      if (!el) return;
      const d = Math.max(-3, Math.min(3, i - p));
      const a = Math.abs(d);
      el.style.transform = flat ? "" : vertical ? `rotateX(${-d * 22}deg) scale(${1 - a * 0.06})` : `rotateY(${d * 24}deg) scale(${1 - a * 0.08})`;
      el.style.opacity = String(flat ? Math.max(0.14, 1 - a * 0.36) : Math.max(0.12, 1 - a * 0.32));
      if (a < 0.5) el.dataset.center = "";
      else delete el.dataset.center;
    });
  }, [pos, size, vertical, flat]);

  const settle = useCallback(() => {
    if (drag.current) return;
    const i = Math.max(0, Math.min(options.length - 1, Math.round(pos() / size)));
    const opt = options[i];
    if (opt && opt.value !== valueRef.current) onChange(opt.value);
    else if (Math.abs(pos() - i * size) > 1) scrollToIndex(i, true);
  }, [onChange, options, pos, scrollToIndex, size]);

  // Place the wheel on the current value before the first paint.
  useIsoLayoutEffect(() => {
    scrollToIndex(index, false);
    lastTick.current = index;
    paint();
    if (autoFocus) wheel.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow value changes made from outside (keyboard, tap, parent reset).
  useEffect(() => {
    if (drag.current) return;
    if (Math.round(pos() / size) !== index) scrollToIndex(index, true);
    else paint();
  }, [index, options.length, paint, pos, scrollToIndex, size]);

  useEffect(
    () => () => {
      clearTimeout(settleTimer.current);
      cancelAnimationFrame(raf.current);
    },
    [],
  );

  function onScroll() {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(paint);
    const i = Math.round(pos() / size);
    if (i !== lastTick.current) {
      lastTick.current = i;
      // A light tick per row, like the iOS picker (only where the browser supports it).
      if (typeof navigator !== "undefined" && "vibrate" in navigator && navigator.userActivation?.hasBeenActive) {
        try {
          navigator.vibrate(3);
        } catch {
          /* ignore */
        }
      }
    }
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(settle, 120);
  }

  function step(delta: number) {
    const next = Math.max(0, Math.min(options.length - 1, index + delta));
    if (next !== index) onChange(options[next]!.value);
  }

  function onKey(e: KeyboardEvent) {
    const map: Record<string, number> = vertical
      ? { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }
      : { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
    if (e.key in map) {
      e.preventDefault();
      step(map[e.key]!);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      onChange(options[e.key === "Home" ? 0 : options.length - 1]!.value);
    }
  }

  // Mouse drag (touch already scrolls natively).
  function onPointerDown(e: PointerEvent) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = scroller.current!;
    drag.current = { start: vertical ? e.clientY : e.clientX, scroll: pos(), moved: false };
    el.style.scrollSnapType = "none";
    el.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const delta = (vertical ? e.clientY : e.clientX) - d.start;
    if (Math.abs(delta) > 3) d.moved = true;
    const el = scroller.current!;
    if (vertical) el.scrollTop = d.scroll - delta;
    else el.scrollLeft = d.scroll - delta;
  }
  function onPointerUp(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const el = scroller.current!;
    el.releasePointerCapture(e.pointerId);
    drag.current = null;
    el.style.scrollSnapType = "";
    if (d.moved) {
      const i = Math.max(0, Math.min(options.length - 1, Math.round(pos() / size)));
      scrollToIndex(i, true);
      // Swallow the click that follows a drag.
      const stop = (ev: Event) => ev.stopPropagation();
      el.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => el.removeEventListener("click", stop, { capture: true }), 0);
    }
  }

  const current = options[index];

  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`}>
      <div className="min-w-0 flex-1">
        <div
          ref={wheel}
          className={`wheel wheel-h${flat ? " wheel-flat" : ""}`}
          role="spinbutton"
          tabIndex={0}
          aria-label={ariaLabel}
          aria-valuenow={typeof current?.value === "number" ? current.value : index}
          aria-valuemin={typeof options[0]?.value === "number" ? (options[0].value as number) : 0}
          aria-valuemax={typeof options.at(-1)?.value === "number" ? (options.at(-1)!.value as number) : options.length - 1}
          aria-valuetext={current ? `${current.label}${unitText ? ` ${unitText}` : ""}` : undefined}
          onKeyDown={onKey}
          style={{ "--wheel-item": `${size}px` } as React.CSSProperties}
          data-no-swipe
        >
          <div className="wheel-band" aria-hidden />
          <div
            ref={scroller}
            className="wheel-scroller"
            onScroll={onScroll}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            aria-hidden
          >
            <div className="wheel-spacer" />
            {options.map((o, i) => (
              <div
                key={String(o.value)}
                ref={(el) => {
                  items.current[i] = el;
                }}
                className="wheel-item"
                style={{ width: size }}
                onClick={() => (i === index ? undefined : onChange(o.value))}
              >
                {o.label}
              </div>
            ))}
            <div className="wheel-spacer" />
          </div>
        </div>
      </div>
      {unit && (
        <span className="shrink-0 text-xs font-semibold text-accent" aria-hidden>
          {unit}
        </span>
      )}
    </div>
  );
}

/** The dial itself, always open (no field to tap first): used for Fine-tune on the Pomodoro screen. */
export { WheelDial as InlineWheel };

/**
 * A closed dial: a field showing the value. Tapping it opens the dial in a small panel just below
 * (or above, near the bottom of the screen), so nothing on the page scrolls sideways or catches a
 * vertical swipe until the user asks for it. Closes on a tap outside, Escape, or page scroll.
 */
function WheelPopover({
  display,
  label,
  ariaLabel,
  className = "",
  triggerClassName = "",
  onStep,
  onClose,
  children,
}: {
  /** What the closed field shows. */
  display: React.ReactNode;
  label?: string;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
  /** Arrow keys on the closed field step the value. */
  onStep?: (delta: number) => void;
  /** Called once each time the dial collapses (tap outside, Escape, scroll, or tapping the field again, or leaving the page while open). */
  onClose?: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) closeRef.current?.();
    wasOpen.current = open;
  }, [open]);
  // Leaving the page with the dial open still keeps what was dialled in.
  useEffect(
    () => () => {
      if (wasOpen.current) closeRef.current?.();
    },
    [],
  );
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const panelId = useId();

  const place = useCallback(() => {
    const t = trigger.current;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(Math.max(r.width, 280), vw - 24);
    const left = Math.max(12, Math.min(vw - width - 12, r.left + r.width / 2 - width / 2));
    const h = panel.current?.offsetHeight ?? 72;
    const below = r.bottom + 6;
    const top = below + h > vh - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : below;
    setPos({ left, top, width });
  }, []);

  useIsoLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const inside = (n: EventTarget | null) => n instanceof Node && (panel.current?.contains(n) || trigger.current?.contains(n));
    const onDown = (e: Event) => !inside(e.target) && setOpen(false);
    const onScroll = (e: Event) => !(e.target instanceof Node && panel.current?.contains(e.target)) && setOpen(false);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Close only the dial, not the sheet it sits in.
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  function onTriggerKey(e: KeyboardEvent) {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };
    if (onStep && !open && e.key in map) {
      e.preventDefault();
      onStep(map[e.key]!);
    }
  }

  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      {label && (
        <span id={labelId} className="text-xs text-zinc-400">
          {label}
        </span>
      )}
      <button
        ref={trigger}
        type="button"
        className={`wheel-trigger ${triggerClassName}`}
        data-open={open}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={label && !ariaLabel ? labelId : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onTriggerKey}
        data-no-swipe
      >
        <span className="min-w-0 truncate">{display}</span>
        <ChevronDown className="wheel-trigger-chevron h-4 w-4 shrink-0" aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            id={panelId}
            role="dialog"
            aria-label={ariaLabel ?? label}
            className="wheel-pop animate-fade"
            style={pos ? { left: pos.left, top: pos.top, width: pos.width } : { left: 0, top: 0, opacity: 0, pointerEvents: "none" }}
            data-no-swipe
          >
            {children}
          </div>,
          document.body,
        )}
    </div>
  );
}

/**
 * Replaces number inputs: a field with the value; tap it to open a horizontal dial.
 * `rows` and `orientation` are accepted for older callers and ignored: every dial is horizontal now.
 */
export function WheelPicker<T extends string | number>({
  value,
  options,
  onChange,
  label,
  ariaLabel,
  unit,
  unitLabel,
  itemSize,
  className = "",
}: {
  value: T;
  options: readonly WheelOption<T>[];
  onChange: (v: T) => void;
  label?: string;
  ariaLabel?: string;
  /** Unit shown beside the value, e.g. "min" or an icon. */
  unit?: React.ReactNode;
  /** Spoken unit when `unit` is not plain text. */
  unitLabel?: string;
  /** @deprecated Ignored; dials are horizontal and open on tap. */
  rows?: 3 | 5;
  /** Column width in px. */
  itemSize?: number;
  /** @deprecated Ignored; dials are horizontal and open on tap. */
  orientation?: "vertical" | "horizontal";
  className?: string;
}) {
  // The dial works on a draft; the value is committed (and onChange fires, e.g. to save and toast) when it collapses.
  const [draft, setDraft] = useState<T>(value);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const valueRef = useRef(value);
  valueRef.current = value;
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) setDraft(value);
  }, [value]);

  const found = options.findIndex((o) => o.value === draft);
  const index = found < 0 ? 0 : found;
  const current = options[index];
  const unitText = unitLabel ?? (typeof unit === "string" ? unit : undefined);
  const name = ariaLabel ?? label;
  const commit = () => {
    dirty.current = false;
    if (draftRef.current !== valueRef.current) changeRef.current(draftRef.current);
  };
  return (
    <WheelPopover
      label={label}
      ariaLabel={name ? `${name}: ${current?.label ?? ""}${unitText ? ` ${unitText}` : ""}` : undefined}
      className={className}
      onClose={commit}
      onStep={(d) => {
        const next = Math.max(0, Math.min(options.length - 1, index + d));
        if (next === index) return;
        const v = options[next]!.value;
        setDraft(v);
        changeRef.current(v);
      }}
      display={
        <span className="flex items-center gap-1.5">
          <span className="font-semibold tabular-nums text-zinc-100">{current?.label}</span>
          {unit && <span className="inline-flex items-center text-xs font-semibold text-accent">{unit}</span>}
        </span>
      }
    >
      <WheelDial
        value={draft}
        options={options}
        onChange={(v) => {
          dirty.current = true;
          setDraft(v);
        }}
        ariaLabel={name}
        unit={unit}
        unitLabel={unitLabel}
        itemSize={itemSize}
        autoFocus
      />
    </WheelPopover>
  );
}

const HOURS = numberOptions(numberRange(0, 23), (n) => String(n).padStart(2, "0"));

/** An "HH:MM" field; tap it for an hour dial and a minute dial (5-minute steps, keeps an off-step stored minute). */
export function TimeWheel({
  value,
  onChange,
  label,
  name,
  minuteStep = 5,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Visible caption above the field. */
  label?: string;
  /** Accessible name when there is no visible caption. */
  name?: string;
  minuteStep?: number;
}) {
  const t = useT();
  const title = name ?? label ?? t.common.time;
  const fmt = (hh: number, mm: number) => `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  // Hour and minute are drafted together; the time is committed when the dial collapses.
  const [draft, setDraft] = useState(value || "09:00");
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const valueRef = useRef(value || "09:00");
  valueRef.current = value || "09:00";
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) setDraft(value || "09:00");
  }, [value]);
  const [h, m] = draft.split(":").map(Number) as [number, number];
  const minutes = numberOptions(numberRange(0, 59, minuteStep, [m]), (n) => String(n).padStart(2, "0"));
  const edit = (next: string) => {
    dirty.current = true;
    setDraft(next);
  };
  return (
    <WheelPopover
      label={label}
      ariaLabel={`${title}: ${fmt(h, m)}`}
      triggerClassName="wheel-trigger-auto"
      display={<span className="font-semibold tabular-nums text-zinc-100">{fmt(h, m)}</span>}
      onClose={() => {
        dirty.current = false;
        if (draftRef.current !== valueRef.current) changeRef.current(draftRef.current);
      }}
    >
      <div className="flex flex-col gap-2">
        <WheelDial ariaLabel={t.common.hourOf(title)} value={h} options={HOURS} onChange={(v) => edit(fmt(v, m))} itemSize={48} autoFocus />
        <WheelDial ariaLabel={t.common.minuteOf(title)} value={m} options={minutes} onChange={(v) => edit(fmt(h, v))} itemSize={48} />
      </div>
    </WheelPopover>
  );
}
