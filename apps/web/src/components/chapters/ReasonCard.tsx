"use client";

import { useState } from "react";
import type { ChapterAnswers } from "@habit-fire/core";
import { Heart } from "lucide-react";
import { api, type LoopData } from "@/lib/api";
import { useT } from "@/lib/i18n";

const QUESTIONS: (keyof ChapterAnswers)[] = ["why", "identity", "want", "selfNow"];

/**
 * "Your reason": after two, four or seven days away, the next open shows the
 * user's own setup answers back, gently, until they tap it away.
 */
export function ReasonCard({ reason, onStep }: { reason: NonNullable<LoopData["reason"]>; onStep?: () => void }) {
  const m = useT();
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const intro = m.chapterPlan.reason.intro[reason.level] ?? m.chapterPlan.reason.intro[1]!;
  const lines = QUESTIONS.filter((q) => (reason[q] ?? "").trim()).slice(0, 3);

  function dismiss() {
    setHidden(true);
    void api("/api/journey/reason", { body: {} }).catch(() => {});
  }

  return (
    <section className="card card-active flex flex-col gap-3 p-4" aria-live="polite">
      <h2 className="eyebrow">
        <Heart className="h-3.5 w-3.5" /> {m.chapterPlan.reason.title}
      </h2>
      <p className="text-sm opacity-80">{intro(reason.daysAway)}</p>
      <dl className="flex flex-col gap-2">
        {lines.map((q) => (
          <div key={q}>
            <dt className="meta">{m.chapterPlan.questions[q]}</dt>
            <dd className="font-display text-[15px] leading-snug text-zinc-100">“{reason[q]}”</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        {onStep && (
          <button
            type="button"
            className="btn btn-primary px-3 py-1.5 text-xs"
            onClick={() => {
              dismiss();
              onStep();
            }}
          >
            {m.chapterPlan.reason.oneStep}
          </button>
        )}
        <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={dismiss}>
          {m.chapterPlan.reason.ok}
        </button>
      </div>
    </section>
  );
}
