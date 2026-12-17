"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ImagePlus, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { FLAT_ICONS, ICON_COLORS, encodeFlatIcon, parseFlatIcon } from "./flatIcons";
import { themedColor } from "@/lib/palette";

/** Emoji offered in the picker. Nothing is assigned automatically: the user picks one, or none. */
export const ICON_GROUPS: {
  name: "health" | "mind" | "work" | "home";
  icons: string[];
}[] = [
  {
    name: "health",
    icons: ["💧", "🏃", "🚶", "🚴", "🏊", "💪", "🧘", "🥗", "🍎", "😴", "🛏️", "🦷", "💊", "🚭"],
  },
  {
    name: "mind",
    icons: ["📚", "🧠", "✍️", "📝", "🎯", "🧩", "🗣️", "🙏", "🌱", "☀️", "🌙", "❤️"],
  },
  {
    name: "work",
    icons: ["💻", "📧", "📞", "📈", "💰", "📅", "⏰", "🚀", "🏆", "⭐", "✅", "🔥"],
  },
  {
    name: "home",
    icons: ["🧹", "🧺", "🍳", "🛒", "🌿", "🐶", "👨‍👩‍👧", "🎨", "🎸", "🎹", "🎮", "📷"],
  },
];

/** The user's chosen icon before a title (a coloured flat icon or an emoji), or nothing at all. */
export function ItemIcon({ icon, className = "", tone }: { icon?: string | null; className?: string; /** Draw a flat icon in this colour instead of its own (e.g. "currentColor"). */ tone?: string }) {
  if (!icon) return null;
  const flat = parseFlatIcon(icon);
  if (flat) {
    const { Icon, color } = flat;
    return (
      <span className={`item-icon ${className}`} aria-hidden>
        <Icon style={{ color: tone ?? themedColor(color), width: "1em", height: "1em" }} strokeWidth={2} />
      </span>
    );
  }
  // A flat icon name this build does not know: show nothing rather than the raw "i:name:n" text.
  if (icon.startsWith("i:")) return null;
  return (
    <span className={`item-icon ${className}`} aria-hidden>
      {icon}
    </span>
  );
}

/**
 * A title row with an icon button in front. Tapping it opens a panel below the row with two
 * tabs: flat icons in a colour of your choice (the default) and emoji. "No icon" clears it.
 * With `tone`, the colour is chosen elsewhere (one choice for the name and the icon): the panel
 * has no colour row and draws the icons in that colour.
 */
export function IconField({
  value,
  onChange,
  children,
  compact = false,
  tone,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  children: ReactNode;
  compact?: boolean;
  tone?: string;
}) {
  const m = useT();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState("");
  const flatValue = parseFlatIcon(value);
  const [tab, setTab] = useState<"flat" | "emoji">(value && !flatValue ? "emoji" : "flat");
  const [colorIndex, setColorIndex] = useState(flatValue?.colorIndex ?? 7);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    panel.current?.querySelector<HTMLButtonElement>("[aria-pressed=true], button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function pick(v: string | null) {
    onChange(v);
    setOpen(false);
    setCustom("");
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={value ? m.icons.iconLabel(value) : m.icons.choose}
          title={value ? m.icons.change : m.icons.chooseOptional}
          className={`icon-trigger ${compact ? "icon-trigger-sm" : ""} ${value ? "" : "icon-trigger-empty"} ${open ? "icon-trigger-open" : ""}`}
        >
          {value ? <ItemIcon icon={value} tone={tone} className="text-xl leading-none" /> : <ImagePlus className="h-4 w-4" />}
        </button>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {open && (
        <div ref={panel} className="icon-panel animate-fade" role="dialog" aria-label={m.icons.choose} data-no-swipe>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-zinc-400">{m.icons.pickOrEmpty}</span>
            <button
              type="button"
              onClick={() => pick(null)}
              className={`tap-chip inline-flex items-center gap-1 rounded-full border px-3 text-xs ${value ? "border-line text-zinc-400" : "border-accent text-accent"}`}
            >
              <X className="h-3 w-3" /> {m.icons.noIcon}
            </button>
          </div>
          <div className="seg" style={{ "--seg-cols": 2, "--seg-cols-wide": 2 } as React.CSSProperties} role="tablist" aria-label={m.icons.choose}>
            {(["flat", "emoji"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`seg-btn ${tab === k ? "seg-on" : ""}`}>
                {k === "flat" ? m.icons.tabFlat : m.icons.tabEmoji}
              </button>
            ))}
          </div>
          {tab === "flat" ? (
            <>
              {!tone && (
                <div className="swatch-row -mx-1" role="radiogroup" aria-label={m.icons.color}>
                  {/* The 10 colours of every colour row (1-10; 0 and 11 stay readable for old icons). */}
                  {ICON_COLORS.slice(1, 11).map((c, j) => {
                    const i = j + 1;
                    return (
                      <button
                        key={c}
                        type="button"
                        role="radio"
                        aria-checked={colorIndex === i}
                        aria-label={`${m.icons.color} ${i}`}
                        onClick={() => {
                          setColorIndex(i);
                          if (flatValue) onChange(encodeFlatIcon(flatValue.key, i));
                        }}
                        className="trait-swatch"
                        data-on={colorIndex === i}
                        style={{ "--sw": themedColor(c) } as React.CSSProperties}
                      >
                        {colorIndex === i && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="icon-grid">
                {Object.entries(FLAT_ICONS).map(([key, Icon]) => {
                  // With an outside colour the icon keeps none of its own (index 0).
                  const v = encodeFlatIcon(key, tone ? 0 : colorIndex);
                  const on = flatValue?.key === key;
                  return (
                    <button key={key} type="button" aria-pressed={on} aria-label={key} onClick={() => pick(v)} className={`icon-cell ${on ? "icon-cell-on" : ""}`}>
                      <Icon style={{ color: tone ?? themedColor(ICON_COLORS[colorIndex]!), width: "1.25rem", height: "1.25rem" }} strokeWidth={2} />
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {ICON_GROUPS.map((g) => (
                <div key={g.name} className="flex flex-col gap-1">
                  <span className="meta">{m.icons.groups[g.name]}</span>
                  <div className="icon-grid">
                    {g.icons.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        aria-pressed={value === ic}
                        aria-label={ic}
                        onClick={() => pick(ic)}
                        className={`icon-cell ${value === ic ? "icon-cell-on" : ""}`}
                      >
                        {ic}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
          <div className="flex items-center gap-2">
            <input
              className="input py-1"
              placeholder={m.icons.typeAny}
              value={custom}
              maxLength={16}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => {
                // This panel sits inside other forms: Enter picks the icon instead of submitting them.
                if (e.key !== "Enter") return;
                e.preventDefault();
                if (custom.trim()) pick(custom.trim());
              }}
              aria-label={m.icons.custom}
            />
            <button type="button" className="btn btn-ghost shrink-0" disabled={!custom.trim()} onClick={() => custom.trim() && pick(custom.trim())}>
              {m.common.use}
            </button>
          </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
