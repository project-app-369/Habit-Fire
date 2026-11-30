"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { MOOD_COLORS } from "@/lib/palette";
import { useT } from "@/lib/i18n";

/** A flat round face. `mood` 1 (awful) … 7 (amazing) bends the mouth from a frown to a grin. */
export function MoodFace({ mood, size = 48, className = "" }: { mood: number; size?: number; className?: string }) {
  const i = Math.min(7, Math.max(1, Math.round(mood))) - 1;
  const bend = (i - 3) / 3; // -1 … 1
  const mouthY = 31 - bend * 2;
  const ink = "rgb(0 0 0 / 0.62)";
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden>
      <circle cx="24" cy="24" r="24" fill={MOOD_COLORS[i]} />
      {i === 0 ? (
        <>
          <path d="M13 17l6 3M35 17l-6 3" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="17" cy="22" r="2.4" fill={ink} />
          <circle cx="31" cy="22" r="2.4" fill={ink} />
        </>
      ) : i === 6 ? (
        <>
          <path d="M13 21q4-5 8 0M27 21q4-5 8 0" stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="17" cy="20" r="2.6" fill={ink} />
          <circle cx="31" cy="20" r="2.6" fill={ink} />
        </>
      )}
      {i === 6 ? (
        <path d="M14 28q10 12 20 0z" fill={ink} />
      ) : (
        <path d={`M15 ${mouthY} Q24 ${mouthY + bend * 9} 33 ${mouthY}`} stroke={ink} strokeWidth="2.8" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}

/**
 * "How do you feel now?": seven faces on an arc around the question, the close button below.
 * Tapping a face saves it and closes.
 */
export function MoodCheckIn({
  open,
  current,
  onPick,
  onClose,
  quote,
}: {
  open: boolean;
  /** Today's line from the motivation pool; falls back to the original motto. */
  quote?: string;
  current: number | null;
  onPick: (mood: number) => void;
  onClose: () => void;
}) {
  const m = useT();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={m.lite.moodTitle} className="mood-screen animate-fade" data-no-swipe>
      <div className="mood-arc">
        {[1, 2, 3, 4, 5, 6, 7].map((mood, idx) => {
          // Spread over a 200° arc, from lower-left, over the top, to lower-right.
          const angle = Math.PI * (1 + 1 / 18) - (idx / 6) * Math.PI * (1 + 1 / 9);
          const x = 50 + Math.cos(angle) * 40;
          const y = 52 - Math.sin(angle) * 40;
          return (
            <button
              key={mood}
              type="button"
              className="mood-btn"
              data-on={current === mood}
              style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${idx * 40}ms` }}
              onClick={() => onPick(mood)}
              aria-label={m.lite.moods[mood - 1]}
              title={m.lite.moods[mood - 1]}
            >
              <MoodFace mood={mood} size={56} />
            </button>
          );
        })}
        <div className="mood-question">
          <p className="font-display text-xl font-bold leading-snug text-zinc-50 sm:text-2xl">{m.lite.moodTitle}</p>
        </div>
      </div>
      <p className="motto px-8 text-center">{quote ?? m.lite.motto}</p>
      <button type="button" className="mood-close" onClick={onClose} aria-label={m.common.close}>
        <X className="h-6 w-6" strokeWidth={2.4} />
      </button>
    </div>,
    document.body,
  );
}
