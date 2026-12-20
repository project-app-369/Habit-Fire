"use client";

import { Sparkles } from "lucide-react";
import type { PlannerGoal } from "@habit-fire/core";
import { Choice } from "./Choice";
import { useI18n } from "@/lib/i18n";
import type { PlannerData } from "@/lib/goalStore";
import { FreeBoard } from "./FreeBoard";

/** How the person sees themselves once the goal is done: a few words and a board of pictures. */
export function VisionView({
  data,
  goals,
  goalId,
  onPick,
  update,
}: {
  data: PlannerData;
  goals: PlannerGoal[];
  goalId: string;
  onPick: (id: string) => void;
  update: (f: (d: PlannerData) => PlannerData) => void;
}) {
  const { m } = useI18n();
  const goal = goals.find((g) => g.id === goalId) ?? goals[0]!;
  const items = data.board.filter((b) => b.board === "vision" && b.goalId === goal.id);
  return (
    <div className="flex flex-col gap-4">
      {goals.length > 1 && <Choice value={goal.id} options={goals.map((g) => ({ value: g.id, label: g.title }))} onChange={onPick} ariaLabel={m.goal.goal.pick} perRow={2} />}
      <section className="card flex flex-col gap-2 p-4 sm:p-5">
        <h2 className="eyebrow">
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          {m.goal.vision.title}
        </h2>
        <p className="meta">{m.goal.vision.help}</p>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-zinc-100">{m.goal.vision.statementLabel(goal.title)}</span>
          <textarea
            className="input min-h-[6rem] resize-y leading-snug"
            value={goal.vision}
            maxLength={600}
            placeholder={m.goal.vision.statementPlaceholder}
            onChange={(e) => update((d) => ({ ...d, goals: d.goals.map((g) => (g.id === goal.id ? { ...g, vision: e.target.value } : g)) }))}
          />
        </label>
      </section>
      <FreeBoard board="vision" items={items} goalId={goal.id} update={update} emptyText={m.goal.vision.empty} label={m.goal.vision.boardLabel} />
    </div>
  );
}
