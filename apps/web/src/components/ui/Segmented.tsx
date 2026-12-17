"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export interface SegOption<T extends string | number> {
  value: T;
  label: ReactNode;
  /** Accessible name when the label is an icon or styled node. */
  title?: string;
  /** Extra classes for the selected state (e.g. a priority colour). */
  onClass?: string;
}

/**
 * Selector buttons: replaces <select>. Collapsed it shows only the chosen option as one chip with a small chevron;
 * tapping the chip opens the full segmented control, picking an option (or Escape / tapping outside) closes it again.
 * `collapse={false}` keeps every option visible. Rows are balanced: phones fit at most `maxPerRow` per row (default 4), wider screens fit
 * up to `maxPerRowWide` (default 8) so short lists sit on one full-width row. Never scrolls sideways.
 */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  ariaLabel,
  size = "md",
  maxPerRow = 4,
  maxPerRowWide = 8,
  className = "",
  collapse = true,
  float = false,
}: {
  value: T;
  options: readonly SegOption<T>[];
  onChange: (v: T) => void;
  /** Visible caption above the control. */
  label?: ReactNode;
  ariaLabel?: string;
  size?: "sm" | "md";
  maxPerRow?: number;
  maxPerRowWide?: number;
  className?: string;
  /** Show only the chosen option until it is tapped (default). */
  collapse?: boolean;
  /** Open the options as a floating menu under the chip instead of unfolding in place, so nothing below moves. */
  float?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const n = options.length;
  const cols = (max: number) => Math.ceil(n / Math.ceil(n / Math.max(1, max)));
  const style = { "--seg-cols": cols(maxPerRow), "--seg-cols-wide": cols(maxPerRowWide) } as CSSProperties;
  const selected = options.findIndex((o) => o.value === value);

  const folded = collapse && selected >= 0 && n > 1 && !open;
  const floating = float && collapse && selected >= 0 && n > 1;
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ up: false, right: false });

  // Floating menu: open upwards / right-aligned when it would run off the screen.
  useLayoutEffect(() => {
    if (!floating || !open || !menu.current || !chip.current) return;
    const r = menu.current.getBoundingClientRect();
    const c = chip.current.getBoundingClientRect();
    setPos({ up: c.bottom + r.height + 8 > window.innerHeight && c.top > r.height + 8, right: c.left + r.width > window.innerWidth - 8 });
  }, [floating, open]);

  // While open: Escape and a tap outside fold it back; focus moves to the chosen option, then back to the chip.
  useEffect(() => {
    if (!collapse || !open) return;
    refs.current[selected]?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, collapse]);

  function pick(v: T) {
    if (v !== value) onChange(v);
    if (collapse) {
      setOpen(false);
      requestAnimationFrame(() => chip.current?.focus({ preventScroll: true }));
    }
  }

  function onKey(e: KeyboardEvent, i: number) {
    if (collapse && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      requestAnimationFrame(() => chip.current?.focus({ preventScroll: true }));
      return;
    }
    if (collapse && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      pick(options[i]!.value);
      return;
    }
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    let next = step ? (i + step + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    if (collapse) refs.current[next]?.focus();
    else onChange(options[next]!.value);
  }

  const current = options[selected];
  const group = floating && current ? (
    <div className="relative block w-full max-w-full">
      <button
        ref={chip}
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={[typeof label === "string" ? label : ariaLabel, current.title].filter(Boolean).join(": ") || undefined}
        title={current.title}
        onClick={() => setOpen((o) => !o)}
        className={`seg-chip seg-chip-fill ${size === "sm" ? "seg-chip-sm" : ""} ${current.onClass ?? ""} ${className}`}
        data-no-swipe
      >
        <span className="seg-chip-label">{current.label}</span>
        <ChevronDown className="seg-chip-caret" aria-hidden />
      </button>
      {open && (
        <div
          ref={menu}
          role="radiogroup"
          aria-label={ariaLabel ?? (typeof label === "string" ? label : undefined)}
          className={`seg seg-sm seg-open seg-float ${pos.up ? "bottom-full mb-1" : "top-full mt-1"} ${pos.right ? "right-0" : "left-0"}`}
          style={{ "--seg-cols": Math.min(n, 3), "--seg-cols-wide": Math.min(n, 3) } as CSSProperties}
          data-no-swipe
        >
          {options.map((o, i) => (
            <button
              key={String(o.value)}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={i === selected}
              aria-label={o.title}
              title={o.title}
              tabIndex={i === selected ? 0 : -1}
              onClick={() => pick(o.value)}
              onKeyDown={(e) => onKey(e, i)}
              className={`seg-btn ${i === selected ? `seg-on ${o.onClass ?? ""}` : ""}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  ) : folded && current ? (
    <button
      ref={chip}
      type="button"
      aria-expanded={false}
      aria-label={[typeof label === "string" ? label : ariaLabel, current.title].filter(Boolean).join(": ") || undefined}
      title={current.title}
      onClick={() => setOpen(true)}
      className={`seg-chip ${size === "sm" ? "seg-chip-sm" : ""} ${current.onClass ?? ""} ${className}`}
      data-no-swipe
    >
      <span className="seg-chip-label">{current.label}</span>
      <ChevronDown className="seg-chip-caret" aria-hidden />
    </button>
  ) : (
    <div
      role="radiogroup"
      aria-label={ariaLabel ?? (typeof label === "string" ? label : undefined)}
      aria-labelledby={label && typeof label !== "string" ? id : undefined}
      className={`seg ${size === "sm" ? "seg-sm" : ""} ${collapse ? "seg-open" : ""} ${className}`}
      style={style}
      data-no-swipe
    >
      {options.map((o, i) => {
        const on = i === selected;
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.title}
            title={o.title}
            tabIndex={on || (selected < 0 && i === 0) ? 0 : -1}
            onClick={() => pick(o.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={`seg-btn ${on ? `seg-on ${o.onClass ?? ""}` : ""}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );

  if (!label) return <div ref={wrap} className={floating ? "min-w-0" : undefined}>{group}</div>;
  return (
    <div ref={wrap} className="flex flex-col gap-1">
      <span id={id} className="text-xs text-zinc-400">
        {label}
      </span>
      {group}
    </div>
  );
}
