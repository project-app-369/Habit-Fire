"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { effortLabel, getTrait, goalLabel, templateTitle, type LoopStage } from "@habit-fire/core";
import { ArrowUpRight, CalendarClock, ChevronsUp, Quote } from "lucide-react";
import { ItemIcon } from "../ui/IconPicker";
import { TraitChips } from "../traits/TraitPicker";
import { useToast } from "../Toasts";
import { api, type LoopData, type QueueItem } from "@/lib/api";
import { LoopStrip, milestoneText } from "./LoopRing";
import { useT } from "@/lib/i18n";
import { traitColor } from "@/lib/palette";

/**
 * The growth loop on Today: where the user is, and the one thing that stage asks for.
 * Calm by design: text, one meter and plain buttons. Light and motion are kept for milestones.
 */
export function LoopCard({
  loop,
  queue,
  busy,
  onComplete,
  onChanged,
}: {
  loop: LoopData;
  queue: QueueItem[];
  busy: boolean;
  onComplete: (item: QueueItem, minimum?: boolean) => void;
  onChanged: () => void;
}) {
  const m = useT();
  const stage = loop.stage as LoopStage;
  const step = loop.nextStep ? queue.find((q) => q.kind === loop.nextStep!.kind && q.id === loop.nextStep!.id) : undefined;
  // Once the chapter is under way, Today shows the next small step, or the comeback after a missed beat.
  const underway = stage === "motivation" || stage === "discipline" || stage === "persistence" || stage === "resilience";
  const comeback = underway && loop.comebackNow;
  const focusColor = loop.chapter?.focusTraits[0] ? traitColor(loop.chapter.focusTraits[0]) : undefined;

  return (
    <section className="card flex flex-col gap-3 p-4" style={focusColor ? ({ "--meter-color": focusColor } as CSSProperties) : undefined}>
      <LoopStrip stage={stage} missed={loop.comebackNow} />
      {milestoneText(m, loop.milestone) && <p className="-mt-1 text-[11px] text-zinc-500">{milestoneText(m, loop.milestone)}</p>}
      <div className="border-t border-line pt-3">
        {stage === "inspiration" && (
          <Prompt
            title={m.loopCard.inspirationTitle}
            action={
              <Link href="/journey?add=inspiration" className="btn btn-primary px-3 py-1.5 text-xs">
                {m.loopCard.saveInspiration}
              </Link>
            }
          >
            {m.loopCard.inspirationBody}
          </Prompt>
        )}
        {stage === "aspiration" && (
          <Prompt
            title={m.loopCard.aspirationTitle}
            action={
              <Link href="/journey?new=chapter" className="btn btn-primary px-3 py-1.5 text-xs">
                {m.loopCard.startChapter}
              </Link>
            }
          >
            {m.loopCard.aspirationBody}
          </Prompt>
        )}
        {comeback && <Comeback loop={loop} queue={queue} busy={busy} onComplete={onComplete} onChanged={onChanged} />}
        {stage === "achievement" && loop.chapter && (
          <Prompt
            title={m.loopCard.goalReached((templateTitle(m, loop.chapter.templateKey) ?? loop.chapter.title))}
            action={
              <Link href="/journey" className="btn btn-primary px-3 py-1.5 text-xs">
                {m.loopCard.reviewCelebrate}
              </Link>
            }
          >
            {m.loopCard.goalReachedBody(goalLabel(m, loop.chapter), loop.chapter.daysIn)}
          </Prompt>
        )}
        {underway && !comeback && (
          <div className="flex flex-col gap-3">
            {loop.chapter && (
              <Link href="/journey" className="group flex flex-col gap-1.5">
                <span className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-zinc-200 group-hover:text-accent">{(templateTitle(m, loop.chapter.templateKey) ?? loop.chapter.title)}</span>
                  <span className="shrink-0 tabular-nums text-zinc-500">
                    {loop.chapter.progress.value}/{loop.chapter.progress.target}
                  </span>
                </span>
                <span className="meter">
                  <span className="bar-fill meter-fill" style={{ width: `${Math.round(loop.chapter.progress.ratio * 100)}%` }} />
                </span>
                {stage === "motivation" && loop.chapter.why && <span className="text-xs text-zinc-400">{m.loopCard.why(loop.chapter.why)}</span>}
              </Link>
            )}
            {step ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ItemIcon icon={step.icon} className="text-lg" />
                  <div className="min-w-0">
                    <p className="meta">{m.loopCard.nextStep}</p>
                    <p className="truncate text-sm font-medium text-zinc-100">{step.title}</p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {step.kind === "habit" && step.minimumValue != null && (
                    <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={() => onComplete(step, true)}>
                      {m.today.minimum}
                    </button>
                  )}
                  {(step.kind === "task" || step.trackingType === "binary") && (
                    <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" disabled={busy} onClick={() => onComplete(step)}>
                      {m.common.done}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-zinc-300">
                {m.loopCard.allDone}{" "}
                <Link href="/journey" className="text-accent hover:underline">
                  {m.loopCard.seeAddedUp}
                </Link>
              </p>
            )}
          </div>
        )}
      </div>
      {loop.inspiration && stage !== "inspiration" && (
        <p className="flex gap-2 border-t border-line pt-3 text-xs text-zinc-400">
          <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <span>
            {loop.inspiration.text}
            {loop.inspiration.author && <span className="text-zinc-500"> · {loop.inspiration.author}</span>}
          </span>
        </p>
      )}
    </section>
  );
}

function Prompt({ title, children, action }: { title: string; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-medium text-zinc-100">{title}</p>
      <p className="text-xs text-zinc-400">{children}</p>
      <div>{action}</div>
    </div>
  );
}

/** Missed a beat (at any stage). Offer the minimum version now, or plan the return for tomorrow. */
function Comeback({
  loop,
  queue,
  busy,
  onComplete,
  onChanged,
}: {
  loop: LoopData;
  queue: QueueItem[];
  busy: boolean;
  onComplete: (item: QueueItem, minimum?: boolean) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const m = useT();
  const [planned, setPlanned] = useState<Set<string>>(new Set());
  const days = loop.slip.daysAway;
  async function plan(habitId: string) {
    try {
      await api("/api/comeback", { body: { habitId, inDays: 1 } });
      setPlanned((p) => new Set(p).add(habitId));
      toast("info", m.loopCard.plannedTomorrow);
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="font-medium text-zinc-100">{loop.slip.reason === "streak_lost" ? m.loopCard.streakPaused : m.loopCard.daysAway(days)}</p>
        <p className="mt-1 text-xs text-zinc-400">{m.loopCard.comebackBody}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {loop.slip.habits.map((h) => {
          const item = queue.find((q) => q.kind === "habit" && q.id === h.id);
          const unit = h.trackingType === "duration" ? ` ${m.common.min}` : "";
          return (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-sm text-zinc-200">
                <ItemIcon icon={h.icon} className="text-lg" />
                <span className="truncate">{h.title}</span>
              </span>
              <span className="flex shrink-0 gap-1.5">
                {planned.has(h.id) ? (
                  <span className="flex items-center gap-1 text-xs text-zinc-400">
                    <CalendarClock className="h-3.5 w-3.5" /> {m.loopCard.tomorrow}
                  </span>
                ) : (
                  <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => plan(h.id)}>
                    {m.loopCard.planReturn}
                  </button>
                )}
                {item && !item.done && (
                  <button
                    type="button"
                    className="btn btn-primary px-3 py-1.5 text-xs"
                    disabled={busy}
                    onClick={() => onComplete(item, h.minimumValue != null)}
                  >
                    {h.minimumValue != null ? m.loopCard.minimumValue(`${h.minimumValue}${unit}`) : m.loopCard.doItNow}
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Acceleration: a habit has been steady for three weeks. One tap raises the challenge. */
export function LevelUpCards({ items, onChanged }: { items: LoopData["accelerations"]; onChanged: () => void }) {
  const toast = useToast();
  const m = useT();
  const [busy, setBusy] = useState<string | null>(null);
  if (items.length === 0) return null;
  async function act(habitId: string, accept: boolean) {
    setBusy(habitId);
    try {
      await api(`/api/habits/${habitId}/level-up`, {
        method: accept ? "POST" : "DELETE",
      });
      if (accept) toast("info", m.loopCard.leveledUp);
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="eyebrow">
        <ChevronsUp className="h-3.5 w-3.5" /> {m.loopCard.readyForMore}
      </h2>
      {items.slice(0, 2).map((a) => {
        const unit = a.trackingType === "duration" ? ` ${m.common.min}` : "";
        const change = a.kind === "target" ? `${a.from}${unit} → ${a.to}${unit}` : `${effortLabel(m, String(a.from))} → ${effortLabel(m, String(a.to))}`;
        return (
          <div key={a.habitId} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <ItemIcon icon={a.icon} className="text-lg" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-100">{a.title}</p>
                  <p className="text-xs text-zinc-400">{m.loopCard.levelUpBody(Math.round(a.ratio * 100), change)}</p>
                </div>
              </div>
              <TraitChips traits={a.traits} size={12} />
            </div>
            <div className="flex justify-end gap-1.5">
              <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy === a.habitId} onClick={() => act(a.habitId, false)}>
                {m.loopCard.notNow}
              </button>
              <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" disabled={busy === a.habitId} onClick={() => act(a.habitId, true)}>
                <ArrowUpRight className="h-3.5 w-3.5" /> {m.loopCard.levelUp}
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
