"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ImagePlus, X } from "lucide-react";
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
  const panel = useRef<HTMLDivElement>(null);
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
          aria-label={value ? `Icon ${value}. Change icon` : "Choose an icon"}
          title={value ? "Change icon" : "Choose an icon (optional)"}
          className={`icon-trigger ${compact ? "icon-trigger-sm" : ""} ${value ? "" : "icon-trigger-empty"} ${open ? "icon-trigger-open" : ""}`}
        >
          {value ? (
            <span className="text-xl leading-none">{value}</span>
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
          {ICON_GROUPS.map((g) => (
            <div key={g.name} className="flex flex-col gap-1">
              <span className="meta">{g.name}</span>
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
        </div>
      )}
    </div>
  );
}
