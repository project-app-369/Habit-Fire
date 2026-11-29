"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import Link from "next/link";
import { useEffect, useState } from "react";
import { JOURNEY_STAGES } from "@habit-fire/core";
import type { getJourney } from "@habit-fire/db";
import { api } from "@/lib/api";
export function JourneyPrompt() {
  const { t: tx, localeTag } = useLocale();
  const [data, setData] = useState<Awaited<
    ReturnType<typeof getJourney>
  > | null>(null);
  useEffect(() => {
    api<Awaited<ReturnType<typeof getJourney>>>("/api/journey")
      .then(setData)
      .catch(() => {});
  }, []);
  const chapter = data?.document.chapter;
  return (
    <Link
      href="/journey"
      className="card flex flex-wrap items-center justify-between gap-3 p-4"
    >
      <div>
        <p className="eyebrow">
          {chapter
            ? `${tx("Chapter")} ${chapter.number} · ${tx(JOURNEY_STAGES.find((s) => s.key === chapter.stage)?.title ?? "")}`
            : tx("Your development cycle")}
        </p>
        <p className="mt-1 text-sm text-zinc-300">
          {chapter?.stage === "resilience"
            ? chapter.plan.minimum ||
              tx("Make returning small enough to begin.")
            : chapter?.plan.nextStep ||
              tx("Find your reason. Choose one small action.")}
        </p>
      </div>
      <span className="text-xs text-accent">
        <LocaleText text={"Open Journey \u2192"} />
      </span>
    </Link>
  );
}
