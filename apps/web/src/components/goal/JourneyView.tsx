"use client";

import { useState } from "react";
import type { PlannerGoal } from "@habit-fire/core";
import { Choice } from "./Choice";
import { useI18n } from "@/lib/i18n";
import type { PlannerData } from "@/lib/goalStore";
import { FreeBoard } from "./FreeBoard";

/** Pictures and short notes that prove the journey, dropped on a free board with their dates. */
export function JourneyView({ data, goals, update }: { data: PlannerData; goals: PlannerGoal[]; update: (f: (d: PlannerData) => PlannerData) => void }) {
  const { m } = useI18n();
  const [pick, setPick] = useState<string>("");
  const goalId = goals.some((g) => g.id === pick) ? pick : "";
  const items = data.board.filter((b) => b.board === "journey" && (goalId === "" || b.goalId === goalId));
  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-2 p-4 sm:p-5">
        <h2 className="eyebrow">{m.goal.journey.title}</h2>
        <p className="meta">{m.goal.journey.help}</p>
      </section>
      {goals.length > 0 && (
        <Choice
          value={goalId}
          options={[{ value: "", label: m.goal.journey.allGoals }, ...goals.map((g) => ({ value: g.id, label: g.title }))]}
          onChange={setPick}
          ariaLabel={m.goal.goal.pick}
          perRow={3}
        />
      )}
      <FreeBoard board="journey" items={items} goalId={goalId || null} update={update} showDates emptyText={m.goal.journey.empty} label={m.goal.journey.boardLabel} />
    </div>
  );
}
