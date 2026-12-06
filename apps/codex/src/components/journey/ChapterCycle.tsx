"use client";
import dynamic from "next/dynamic";
import { JOURNEY_STAGES, type JourneyStage } from "@habit-fire/core";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect, useState } from "react";
import { useNearViewport } from "../useNearViewport";
const Arc = dynamic(() => import("./ChapterArcPlayer"), { ssr: false });
export function ChapterCycle({
  number,
  stage,
  achieved = false,
  selected,
  onSelect,
}: {
  number: number;
  stage: JourneyStage;
  achieved?: boolean;
  selected?: JourneyStage;
  onSelect?: (stage: JourneyStage) => void;
}) {
  const { t, localeTag } = useLocale();
  const vi = localeTag.startsWith("vi");
  const current = JOURNEY_STAGES.findIndex((s) => s.key === stage);
  const progress = achieved ? 1 : current / 7;
  const [motion, setMotion] = useState(false);
  const { ref, near } = useNearViewport<HTMLElement>();
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMotion(!q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  return (
    <section
      ref={ref}
      className="chapter-cycle card"
      aria-label={`${vi ? "Vòng phát triển · Chương" : "Development cycle · Chapter"} ${number}`}
    >
      <p className="eyebrow">
        {vi ? "Vòng phát triển" : "Development cycle"} ·{" "}
        {vi ? "Chương" : "Chapter"} {number}
      </p>
      <div className="chapter-cycle-visual">
        <svg viewBox="0 0 360 330" aria-hidden="true">
          <circle
            cx="180"
            cy="165"
            r="84"
            fill="none"
            stroke="var(--line)"
            strokeWidth="2"
          />
          {(!motion || !near) && (
            <circle
              cx="180"
              cy="165"
              r="84"
              fill="none"
              stroke="var(--ink-accent,var(--accent))"
              strokeWidth="2.5"
              pathLength="1"
              strokeDasharray={`${progress} 1`}
              transform="rotate(-90 180 165)"
            />
          )}
        </svg>
        {motion && near && (
          <div className="chapter-cycle-arc" aria-hidden="true">
            <Arc key={`${number}-${stage}`} progress={progress} />
          </div>
        )}
        <div className="chapter-cycle-center">
          <span>
            {achieved
              ? vi
                ? "Hoàn thành"
                : "Completed"
              : vi
                ? "Hiện tại"
                : "Current"}
          </span>
          <strong>{t(JOURNEY_STAGES[current]?.title ?? "Aspiration")}</strong>
        </div>
        {JOURNEY_STAGES.map((s, i) => {
          const angle = -Math.PI / 2 + (i * Math.PI * 2) / 7;
          const x = 50 + ((Math.cos(angle) * 84) / 360) * 100;
          const y = 50 + ((Math.sin(angle) * 84) / 330) * 100;
          return (
            <button
              key={s.key}
              type="button"
              className={`chapter-cycle-node ${i === current ? "is-current" : ""} ${achieved || i < current ? "is-past" : ""}`}
              style={{ left: `${x}%`, top: `${y}%` }}
              aria-current={s.key === stage ? "step" : undefined}
              aria-pressed={onSelect ? selected === s.key : undefined}
              aria-label={t(s.title)}
              disabled={!onSelect}
              onClick={() => onSelect?.(s.key)}
            >
              <span className="chapter-cycle-dot" />
              <span
                className={`chapter-cycle-label ${Math.cos(angle) > 0.3 ? "label-right" : Math.cos(angle) < -0.3 ? "label-left" : "label-top"}`}
              >
                {t(s.title)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
