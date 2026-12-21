"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MAX_GOALS_PER_YEAR } from "@habit-fire/core";
import { useI18n } from "@/lib/i18n";
import { addGoal, goalsOfYear, usePlanner } from "@/lib/goalStore";
import { EmptyState } from "@/components/ui/EmptyState";
import { Countdown } from "./Countdown";
import { GoalSetup } from "./GoalSetup";
import { GoalView } from "./GoalView";
import { JourneyView } from "./JourneyView";
import { MonthView } from "./MonthView";
import { VisionView } from "./VisionView";
import { YearView } from "./YearView";

type Tab = "year" | "month" | "goal" | "vision" | "journey";
const TABS: Tab[] = ["year", "month", "goal", "vision", "journey"];

/**
 * The Goal tab. With no goal for the year it asks the four setup questions one at a time; after
 * that it shows the countdown numbers and five screens behind tabs: Year, Month, Goal, Vision, Journey.
 */
export function GoalPlanner() {
  const { m } = useI18n();
  const { data, update, ready, saveFailed } = usePlanner();
  const [tab, setTab] = useState<Tab>("year");
  const [picked, setPicked] = useState("");
  const [adding, setAdding] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (!ready) return <div className="card h-48 animate-pulse" aria-hidden />;

  const goals = goalsOfYear(data);
  const goalId = goals.some((g) => g.id === picked) ? picked : (goals[0]?.id ?? "");
  const yearBar = (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="flex items-center gap-1">
        <button type="button" className="btn btn-ghost !min-h-9 !px-2" aria-label={m.goal.prevYear} onClick={() => update((d) => ({ ...d, year: d.year - 1 }))}>
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <h2 className="font-display whitespace-nowrap px-1 text-center text-base font-bold tabular-nums text-zinc-50 sm:text-lg">{m.goal.yearLabel(data.year)}</h2>
        <button type="button" className="btn btn-ghost !min-h-9 !px-2" aria-label={m.goal.nextYear} onClick={() => update((d) => ({ ...d, year: d.year + 1 }))}>
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <p className="meta whitespace-nowrap tabular-nums">{m.goal.limit(goals.length, MAX_GOALS_PER_YEAR)}</p>
    </div>
  );

  const setup = (
    <GoalSetup
      open={adding || (goals.length === 0 && !dismissed)}
      year={data.year}
      count={goals.length}
      onClose={() => {
        setAdding(false);
        setDismissed(true);
      }}
      onSave={(g) => {
        update((d) => addGoal(d, g));
        setAdding(false);
        setTab(goals.length === 0 ? "year" : "goal");
      }}
    />
  );

  if (goals.length === 0) {
    return (
      <>
        {yearBar}
        <EmptyState glyph="radar" title={m.goal.setup.intro(data.year)} action={<button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>{m.goal.setup.open}</button>}>
          {m.goal.setup.emptyHint}
        </EmptyState>
        {setup}
      </>
    );
  }

  return (
    <>
      {yearBar}
      <Countdown goals={goals} logs={data.logs} />
      <div role="tablist" aria-label={m.goal.tabsLabel} className="subnav" style={{ ["--subnav-cols" as string]: 5, ["--subnav-all" as string]: 5 }}>
        {TABS.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`subnav-chip !px-0.5 !text-[0.6875rem] sm:!text-xs ${tab === k ? "subnav-chip-active" : ""}`}>
            <span className="min-w-0">{m.goal.tabs[k]}</span>
          </button>
        ))}
      </div>
      {saveFailed && <p className="rounded-lg border border-red-500/40 px-3 py-2 text-sm text-red-300">{m.goal.board.saveFailed}</p>}
      <div key={tab} role="tabpanel" className="animate-fade flex flex-col gap-4">
        {tab === "year" && <YearView data={data} goals={goals} update={update} />}
        {tab === "month" && <MonthView data={data} goals={goals} update={update} />}
        {tab === "goal" && <GoalView key={goalId} data={data} goals={goals} goalId={goalId} onPick={setPicked} update={update} onAdd={() => setAdding(true)} />}
        {tab === "vision" && <VisionView data={data} goals={goals} goalId={goalId} onPick={setPicked} update={update} />}
        {tab === "journey" && <JourneyView data={data} goals={goals} update={update} />}
      </div>
      <p className="meta text-center">{m.goal.storageNote}</p>
      {setup}
    </>
  );
}
