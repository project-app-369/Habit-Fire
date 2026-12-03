"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check } from "lucide-react";
import { useT } from "@/lib/i18n";
import { themedColor } from "@/lib/palette";

/** 16 colours that look good on both themes, in rainbow order: the quick picks. */
export const TOP_COLORS = [
  "#f87171",
  "#fb923c",
  "#fbbf24",
  "#facc15",
  "#a3e635",
  "#4ade80",
  "#34d399",
  "#2dd4bf",
  "#22d3ee",
  "#38bdf8",
  "#60a5fa",
  "#818cf8",
  "#a78bfa",
  "#c084fc",
  "#f472b6",
  "#fb7185",
] as const;

/**
 * Colour chooser: the 16 quick picks, then a rainbow swatch that opens the system's full RGB
 * palette (any colour, hex included). An optional first swatch means "built-in colour".
 * A pick reports once: the RGB palette reports when it is closed, not on every drag.
 */
export function ColorPicker({
  value,
  onChange,
  builtIn,
  onBuiltIn,
  label,
}: {
  /** Current colour as #rrggbb, or null when the built-in one is in use. */
  value: string | null;
  onChange: (hex: string) => void;
  /** CSS colour of the built-in swatch; with `onBuiltIn` it adds that swatch in front. */
  builtIn?: string;
  onBuiltIn?: () => void;
  label: string;
}) {
  const t = useT();
  const lower = value?.toLowerCase() ?? null;
  const isTop = lower !== null && (TOP_COLORS as readonly string[]).includes(lower);
  const customOn = lower !== null && !isTop;
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(lower ?? "#8b93ff");
  useEffect(() => {
    if (lower) setDraft(lower);
  }, [lower]);

  // The native "change" event fires when the palette is confirmed or closed (React's onChange fires while dragging).
  const commit = useRef(onChange);
  commit.current = onChange;
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const done = () => commit.current(el.value.toLowerCase());
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, []);

  return (
    <div className="grid grid-cols-9 gap-1.5" role="radiogroup" aria-label={label} data-no-swipe>
      {builtIn && onBuiltIn && <Swatch color={builtIn} on={value === null} label={t.settings.builtIn} onClick={onBuiltIn} builtIn />}
      {TOP_COLORS.map((hex) => (
        <Swatch key={hex} color={themedColor(hex)} on={lower === hex} label={hex} onClick={() => lower !== hex && onChange(hex)} />
      ))}
      <label
        className="trait-swatch relative"
        data-on={customOn}
        data-rainbow={customOn ? undefined : true}
        style={{ "--sw": customOn ? themedColor(lower) : "transparent" } as CSSProperties}
        title={t.settings.customColor}
      >
        {customOn && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
        <input
          ref={input}
          type="color"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label={t.settings.customColor}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

function Swatch({ color, on, label, onClick, builtIn = false }: { color: string; on: boolean; label: string; onClick: () => void; builtIn?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      className="trait-swatch"
      data-on={on}
      data-builtin={builtIn || undefined}
      style={{ "--sw": color } as CSSProperties}
    >
      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
    </button>
  );
}
