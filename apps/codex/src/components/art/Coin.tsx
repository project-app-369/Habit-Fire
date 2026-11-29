"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
/** Coin glyph for the reward currency: a flat disc with an inner ring. */
export function CoinIcon({
  size = 16,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" fill="var(--coin)" />
      <circle
        cx="12"
        cy="12"
        r="6"
        fill="none"
        stroke="#0e1116"
        strokeOpacity=".35"
        strokeWidth="1.5"
      />
      <path
        d="M12 8.5v7"
        stroke="#0e1116"
        strokeOpacity=".45"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
