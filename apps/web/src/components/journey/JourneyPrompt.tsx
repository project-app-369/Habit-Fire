"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { JOURNEY_STAGES } from "@habit-fire/core";
import type { getJourney } from "@habit-fire/db";
import { api } from "@/lib/api";

export function JourneyPrompt() {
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
            ? `Chapter ${chapter.number} · ${JOURNEY_STAGES.find((s) => s.key === chapter.stage)?.title}`
            : "Your development cycle"}
        </p>
        <p className="mt-1 text-sm text-zinc-300">
          {chapter?.stage === "resilience"
            ? chapter.plan.minimum || "Make returning small enough to begin."
            : chapter?.plan.nextStep ||
              "Find your reason. Choose one small action."}
        </p>
      </div>
      <span className="text-xs text-accent">Open Journey →</span>
    </Link>
  );
}
