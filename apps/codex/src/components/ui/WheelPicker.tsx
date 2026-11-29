"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
export interface WheelOption<T extends string | number> {
  value: T;
  label: string;
}
/** Numbers from..to by step, plus any extra values (e.g. a stored value off the step), sorted. */
export function numberRange(
  from: number,
  to: number,
  step = 1,
  extra: number[] = [],
): number[] {
  const out = new Set<number>();
  for (let n = from; n <= to; n += step) out.add(n);
  for (const e of extra) if (Number.isFinite(e)) out.add(e);
  return Array.from(out).sort((a, b) => a - b);
}
export function numberOptions(
  values: number[],
  format: (n: number) => string = String,
): WheelOption<number>[] {
  return values.map((v) => ({ value: v, label: format(v) }));
}
const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
/**
 * iOS-style dial: a snapping drum you flick, drag, scroll, tap or drive with arrow keys.
 * Replaces number inputs. The value commits when the wheel settles.
 */
export function WheelPicker<T extends string | number>({
  value,
  options,
  onChange,
  label,
  ariaLabel,
  unit,
  unitLabel,
  rows = 5,
  itemSize,
  orientation = "vertical",
  className = "",
}: {
  value: T;
  options: readonly WheelOption<T>[];
  onChange: (v: T) => void;
  label?: string;
  ariaLabel?: string;
  /** Unit shown beside the centred value, e.g. "min". */
  unit?: ReactNode;
  /** Spoken unit for decorative icon units. */
  unitLabel?: string;
  /** Visible rows (vertical) — odd numbers keep the selection centred. */
  rows?: 3 | 5;
  /** Row height (vertical) or column width (horizontal) in px. */
  itemSize?: number;
  orientation?: "vertical" | "horizontal";
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const vertical = orientation === "vertical";
  const size = itemSize ?? (vertical ? 36 : 56);
  const labelId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLDivElement | null)[]>([]);
  const valueRef = useRef(value);
  valueRef.current = value;
  const lastTick = useRef(-1);
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drag = useRef<{
    start: number;
    scroll: number;
    moved: boolean;
  } | null>(null);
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
      el.scrollTo({
        [vertical ? "top" : "left"]: to,
        behavior: smooth ? "smooth" : "auto",
      });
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
      el.style.transform = vertical
        ? `rotateX(${-d * 22}deg) scale(${1 - a * 0.06})`
        : `rotateY(${d * 24}deg) scale(${1 - a * 0.08})`;
      el.style.opacity = String(Math.max(0.12, 1 - a * 0.32));
      if (a < 0.5) el.dataset.center = "";
      else delete el.dataset.center;
    });
  }, [pos, size, vertical]);
  const settle = useCallback(() => {
    if (drag.current) return;
    const i = Math.max(
      0,
      Math.min(options.length - 1, Math.round(pos() / size)),
    );
    const opt = options[i];
    if (opt && opt.value !== valueRef.current) onChange(opt.value);
    else if (Math.abs(pos() - i * size) > 1) scrollToIndex(i, true);
  }, [onChange, options, pos, scrollToIndex, size]);
  // Place the wheel on the current value before the first paint.
  useIsoLayoutEffect(() => {
    scrollToIndex(index, false);
    lastTick.current = index;
    paint();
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
      if (
        typeof navigator !== "undefined" &&
        "vibrate" in navigator &&
        navigator.userActivation?.hasBeenActive
      ) {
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
      : {
          ArrowLeft: -1,
          ArrowRight: 1,
          ArrowUp: 1,
          ArrowDown: -1,
          PageUp: 5,
          PageDown: -5,
        };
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
    drag.current = {
      start: vertical ? e.clientY : e.clientX,
      scroll: pos(),
      moved: false,
    };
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
      const i = Math.max(
        0,
        Math.min(options.length - 1, Math.round(pos() / size)),
      );
      scrollToIndex(i, true);
      // Swallow the click that follows a drag.
      const stop = (ev: Event) => ev.stopPropagation();
      el.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(
        () => el.removeEventListener("click", stop, { capture: true }),
        0,
      );
    }
  }
  const span = vertical ? rows * size : undefined;
  const pad = vertical ? ((rows - 1) / 2) * size : undefined;
  const current = options[index];
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      {label && (
        <span id={labelId} className="text-xs text-zinc-400">
          {<LocaleText text={label} />}
        </span>
      )}
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">
          <div
            className={`wheel ${vertical ? "wheel-v" : "wheel-h"}`}
            role="spinbutton"
            tabIndex={0}
            aria-label={ariaLabel}
            aria-labelledby={label && !ariaLabel ? labelId : undefined}
            aria-valuenow={
              typeof current?.value === "number" ? current.value : index
            }
            aria-valuemin={
              typeof options[0]?.value === "number"
                ? (options[0].value as number)
                : 0
            }
            aria-valuemax={
              typeof options.at(-1)?.value === "number"
                ? (options.at(-1)!.value as number)
                : options.length - 1
            }
            aria-valuetext={
              current
                ? `${current.label}${typeof unit === "string" ? ` ${unit}` : unitLabel ? ` ${unitLabel}` : ""}`
                : undefined
            }
            onKeyDown={onKey}
            style={{ "--wheel-item": `${size}px` } as React.CSSProperties}
            data-no-swipe
          >
            <div className="wheel-band" aria-hidden />
            <div
              ref={scroller}
              className="wheel-scroller"
              style={vertical ? { height: span } : undefined}
              onScroll={onScroll}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              aria-hidden
            >
              <div
                className="wheel-spacer"
                style={vertical ? { height: pad } : undefined}
              />
              {options.map((o, i) => (
                <div
                  key={String(o.value)}
                  ref={(el) => {
                    items.current[i] = el;
                  }}
                  className="wheel-item"
                  style={vertical ? { height: size } : { width: size }}
                  onClick={() => (i === index ? undefined : onChange(o.value))}
                >
                  {<LocaleText text={o.label} />}
                </div>
              ))}
              <div
                className="wheel-spacer"
                style={vertical ? { height: pad } : undefined}
              />
            </div>
            {unit && vertical && (
              <span className="wheel-unit" aria-hidden>
                {unit}
              </span>
            )}
          </div>
        </div>
        {unit && !vertical && (
          <span
            className="shrink-0 text-xs font-semibold text-accent"
            aria-hidden
          >
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}
const HOURS = numberOptions(numberRange(0, 23), (n) =>
  String(n).padStart(2, "0"),
);
/** Hour + minute dials for an "HH:MM" value (minutes in 5-minute steps, keeps an off-step stored minute). */
export function TimeWheel({
  value,
  onChange,
  label,
  name = label ?? "Time",
  minuteStep = 5,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Visible caption above the dials. */
  label?: string;
  /** Accessible name when there is no visible caption. */
  name?: string;
  minuteStep?: number;
}) {
  const { t: tx, localeTag } = useLocale();
  const [h, m] = (value || "09:00").split(":").map(Number) as [number, number];
  const minutes = numberOptions(numberRange(0, 59, minuteStep, [m]), (n) =>
    String(n).padStart(2, "0"),
  );
  const fmt = (hh: number, mm: number) =>
    `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <span className="text-xs text-zinc-400">
          {<LocaleText text={label} />}
        </span>
      )}
      <div className="flex items-center gap-1">
        <WheelPicker
          rows={3}
          ariaLabel={`${name} hour`}
          value={h}
          options={HOURS}
          onChange={(v) => onChange(fmt(v, m))}
          className="w-16"
        />
        <span className="font-bold text-zinc-500">:</span>
        <WheelPicker
          rows={3}
          ariaLabel={`${name} minute`}
          value={m}
          options={minutes}
          onChange={(v) => onChange(fmt(h, v))}
          className="w-16"
        />
      </div>
    </div>
  );
}
