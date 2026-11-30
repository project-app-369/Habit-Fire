"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ImagePlus,
  X,
  BookOpen,
  Dumbbell,
  Brain,
  Target,
  Heart,
  Droplets,
  Moon,
  Sun,
  Leaf,
  Code,
  Music,
  Palette,
  Coffee,
  Bike,
  Flame,
  Star,
  Footprints,
  BedDouble,
  PenLine,
  Salad,
  Pill,
  Wallet,
  Smile,
  Languages,
} from "lucide-react";
const FLAT_ICONS = {
  book: BookOpen,
  gym: Dumbbell,
  brain: Brain,
  aim: Target,
  heart: Heart,
  water: Droplets,
  moon: Moon,
  sun: Sun,
  leaf: Leaf,
  code: Code,
  music: Music,
  art: Palette,
  cup: Coffee,
  bike: Bike,
  fire: Flame,
  star: Star,
  run: Footprints,
  sleep: BedDouble,
  write: PenLine,
  food: Salad,
  pill: Pill,
  money: Wallet,
  smile: Smile,
  lang: Languages,
};
const ICON_COLORS = [
  "#c084fc",
  "#60a5fa",
  "#34d399",
  "#fbbf24",
  "#fb7185",
  "#fb923c",
];
function flatParts(value?: string | null) {
  const match = /^f:([a-z]{1,5}):(#[0-9a-f]{6})$/i.exec(value ?? "");
  return match && match[1]! in FLAT_ICONS
    ? { key: match[1] as keyof typeof FLAT_ICONS, color: match[2]! }
    : null;
}
/** Emoji offered in the picker. Nothing is assigned automatically: the user picks one, or none. */
export const ICON_GROUPS: {
  name: string;
  icons: string[];
}[] = [
  {
    name: "Health",
    icons: [
      "💧",
      "🏃",
      "🚶",
      "🚴",
      "🏊",
      "💪",
      "🧘",
      "🥗",
      "🍎",
      "😴",
      "🛏️",
      "🦷",
      "💊",
      "🚭",
    ],
  },
  {
    name: "Mind",
    icons: [
      "📚",
      "🧠",
      "✍️",
      "📝",
      "🎯",
      "🧩",
      "🗣️",
      "🙏",
      "🌱",
      "☀️",
      "🌙",
      "❤️",
    ],
  },
  {
    name: "Work",
    icons: [
      "💻",
      "📧",
      "📞",
      "📈",
      "💰",
      "📅",
      "⏰",
      "🚀",
      "🏆",
      "⭐",
      "✅",
      "🔥",
    ],
  },
  {
    name: "Home & fun",
    icons: [
      "🧹",
      "🧺",
      "🍳",
      "🛒",
      "🌿",
      "🐶",
      "👨‍👩‍👧",
      "🎨",
      "🎸",
      "🎹",
      "🎮",
      "📷",
    ],
  },
];
/** The user's chosen icon before a title, or nothing at all. */
export function ItemIcon({
  icon,
  className = "",
}: {
  icon?: string | null;
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  if (!icon) return null;
  const flat = flatParts(icon);
  if (flat) {
    const Icon = FLAT_ICONS[flat.key];
    return (
      <span
        className={`item-icon ${className}`}
        aria-hidden
        style={{ color: flat.color }}
      >
        <Icon size={22} strokeWidth={2} />
      </span>
    );
  }
  return (
    <span className={`item-icon ${className}`} aria-hidden>
      {icon}
    </span>
  );
}
/**
 * A title row with an icon button in front. Tapping it opens an emoji panel below the row;
 * "No icon" clears it. Any emoji can also be typed in.
 */
export function IconField({
  value,
  onChange,
  children,
  compact = false,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  children: ReactNode;
  compact?: boolean;
}) {
  const { t: tx, localeTag } = useLocale();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState("");
  // Flat icons come first; an existing emoji reopens on the emoji tab.
  const [mode, setMode] = useState<"flat" | "emoji">(
    value && !flatParts(value) ? "emoji" : "flat",
  );
  const [color, setColor] = useState(
    flatParts(value)?.color ?? ICON_COLORS[0]!,
  );
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { const flat=flatParts(value); setMode(value && !flat ? "emoji" : "flat"); if(flat)setColor(flat.color); }, [value]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    panel.current
      ?.querySelector<HTMLButtonElement>("[aria-pressed=true], button")
      ?.focus();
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
          aria-label={tx(value ? "Change icon" : "Choose an icon")}
          title={tx(value ? "Change icon" : "Choose an icon (optional)")}
          className={`icon-trigger ${compact ? "icon-trigger-sm" : ""} ${value ? "" : "icon-trigger-empty"} ${open ? "icon-trigger-open" : ""}`}
        >
          {value ? (
            <ItemIcon icon={value} className="text-xl leading-none" />
          ) : (
            <ImagePlus className="h-4 w-4" />
          )}
        </button>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {open && (
        <div
          ref={panel}
          className="icon-panel animate-fade"
          role="dialog"
          aria-label={tx("Choose an icon")}
          data-no-swipe
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-zinc-400">
              <LocaleText text={"Pick an icon, or leave it empty"} />
            </span>
            <button
              type="button"
              onClick={() => pick(null)}
              className={`tap-chip inline-flex items-center gap-1 rounded-full border px-3 text-xs ${value ? "border-line text-zinc-400" : "border-accent text-accent"}`}
            >
              <X className="h-3 w-3" />
              <LocaleText text={" No icon"} />
            </button>
          </div>
          <div
            className="flex gap-2"
            role="group"
            aria-label={tx("Icon style")}
          >
            {(["flat", "emoji"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className="btn btn-ghost"
                aria-pressed={mode === kind}
                onClick={() => setMode(kind)}
              >
                {tx(kind === "flat" ? "Flat icons" : "Emoji")}
              </button>
            ))}
          </div>
          {mode === "flat" && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {ICON_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className="icon-color"
                    style={{ background: hex }}
                    aria-label={`${tx("Icon color")} ${hex}`}
                    aria-pressed={color === hex}
                    onClick={() => {
                      setColor(hex);
                      const flat = flatParts(value);
                      if (flat) onChange(`f:${flat.key}:${hex}`);
                    }}
                  />
                ))}
                <label className="meta flex items-center gap-2">
                  {tx("Custom color")}
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => {
                      setColor(e.target.value);
                      const flat = flatParts(value);
                      if (flat) onChange(`f:${flat.key}:${e.target.value}`);
                    }}
                    aria-label={tx("Custom color")}
                  />
                </label>
              </div>
              <div className="icon-grid">
                {Object.entries(FLAT_ICONS).map(([key, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    className={`icon-cell ${flatParts(value)?.key === key ? "icon-cell-on" : ""}`}
                    style={{ color }}
                    aria-label={tx(`Icon: ${key}`)}
                    aria-pressed={flatParts(value)?.key === key}
                    onClick={() => pick(`f:${key}:${color}`)}
                  >
                    <Icon size={24} />
                  </button>
                ))}
              </div>
            </>
          )}
          {mode === "emoji" &&
            ICON_GROUPS.map((g) => (
              <div key={g.name} className="flex flex-col gap-1">
                <span className="meta">{tx(g.name)}</span>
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
          {mode === "emoji" && (
            <div className="flex items-center gap-2">
              <input
                className="input py-1"
                placeholder={tx("Or type any emoji")}
                value={custom}
                maxLength={16}
                onChange={(e) => setCustom(e.target.value)}
                onKeyDown={(e) => {
                  // This panel sits inside other forms: Enter picks the icon instead of submitting them.
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (custom.trim()) pick(custom.trim());
                }}
                aria-label={tx("Custom icon")}
              />
              <button
                type="button"
                className="btn btn-ghost shrink-0"
                disabled={!custom.trim()}
                onClick={() => custom.trim() && pick(custom.trim())}
              >
                <LocaleText text={"Use"} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
