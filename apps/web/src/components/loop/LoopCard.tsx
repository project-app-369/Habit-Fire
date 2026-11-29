"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { EFFORT_LABEL, getTrait, type Effort, type LoopStage } from "@habit-fire/core";
import { ArrowUpRight, CalendarClock, ChevronsUp, Quote } from "lucide-react";
import { ItemIcon } from "../ui/IconPicker";
import { TraitChips } from "../traits/TraitPicker";
import { useToast } from "../Toasts";
import { api, type LoopData, type QueueItem } from "@/lib/api";
import { LoopStrip } from "./LoopRing";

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
  const stage = loop.stage as LoopStage;
  const step = loop.nextStep ? queue.find((q) => q.kind === loop.nextStep!.kind && q.id === loop.nextStep!.id) : undefined;
  const focusColor = loop.chapter?.focusTraits[0] ? getTrait(loop.chapter.focusTraits[0])?.color : undefined;

  return (
    <section className="card flex flex-col gap-3 p-4" style={focusColor ? ({ "--meter-color": focusColor } as CSSProperties) : undefined}>
      <LoopStrip stage={stage} />
      <div className="border-t border-line pt-3">
        {stage === "inspiration" && (
          <Prompt title="Start with what moves you" action={<Link href="/journey?add=inspiration" className="btn btn-primary px-3 py-1.5 text-xs">Save an inspiration</Link>}>
            A quote, an image or a person you look up to. It sets the direction for your first chapter.
          </Prompt>
        )}
        {stage === "aspiration" && (
          <Prompt title="Who are you becoming?" action={<Link href="/journey?new=chapter" className="btn btn-primary px-3 py-1.5 text-xs">Start a chapter</Link>}>
            Pick up to three traits and one goal you can measure. Everything you do today will count toward it.
          </Prompt>
        )}
        {stage === "resilience" && <Comeback loop={loop} queue={queue} busy={busy} onComplete={onComplete} onChanged={onChanged} />}
        {stage === "achievement" && loop.chapter && (
          <Prompt title={`Goal reached: ${loop.chapter.title}`} action={<Link href="/journey" className="btn btn-primary px-3 py-1.5 text-xs">Review and celebrate</Link>}>
            {loop.chapter.goalLabel} done in {loop.chapter.daysIn} days. Write a short review to close the chapter and open the next one.
          </Prompt>
        )}
        {(stage === "motivation" || stage === "discipline" || stage === "persistence" || stage === "acceleration") && (
          <div className="flex flex-col gap-3">
            {loop.chapter && (
              <Link href="/journey" className="group flex flex-col gap-1.5">
                <span className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-zinc-200 group-hover:text-accent">{loop.chapter.title}</span>
                  <span className="shrink-0 tabular-nums text-zinc-500">
                    {loop.chapter.progress.value}/{loop.chapter.progress.target}
                  </span>
                </span>
                <span className="meter">
                  <span className="bar-fill meter-fill" style={{ width: `${Math.round(loop.chapter.progress.ratio * 100)}%` }} />
                </span>
                {stage === "motivation" && loop.chapter.why && <span className="text-xs text-zinc-400">Why: {loop.chapter.why}</span>}
              </Link>
            )}
            {step ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <ItemIcon icon={step.icon} className="text-lg" />
                  <div className="min-w-0">
                    <p className="meta">Next small step</p>
                    <p className="truncate text-sm font-medium text-zinc-100">{step.title}</p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {step.kind === "habit" && step.minimumValue != null && (
                    <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={() => onComplete(step, true)}>
                      Minimum
                    </button>
                  )}
                  {(step.kind === "task" || step.trackingType === "binary") && (
                    <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" disabled={busy} onClick={() => onComplete(step)}>
                      Done
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-zinc-300">
                Everything planned is done.{" "}
                <Link href="/journey" className="text-accent hover:underline">
                  See what has added up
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

/** Resilience: missed a beat. Offer the minimum version now, or plan the return for tomorrow. */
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
  const [planned, setPlanned] = useState<Set<string>>(new Set());
  const days = loop.slip.daysAway;
  async function plan(habitId: string) {
    try {
      await api("/api/comeback", { body: { habitId, inDays: 1 } });
      setPlanned((p) => new Set(p).add(habitId));
      toast("info", "Planned for tomorrow. It will be waiting in Today.");
      onChanged();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="font-medium text-zinc-100">{loop.slip.reason === "streak_lost" ? "The streak paused. You didn't." : `${days} days away. Welcome back.`}</p>
        <p className="mt-1 text-xs text-zinc-400">Your XP, levels and badges are all still here. Start smaller than usual: one minimum version rebuilds the rhythm.</p>
      </div>
      <ul className="flex flex-col gap-2">
        {loop.slip.habits.map((h) => {
          const item = queue.find((q) => q.kind === "habit" && q.id === h.id);
          const unit = h.trackingType === "duration" ? " min" : "";
          return (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-sm text-zinc-200">
                <ItemIcon icon={h.icon} className="text-lg" />
                <span className="truncate">{h.title}</span>
              </span>
              <span className="flex shrink-0 gap-1.5">
                {planned.has(h.id) ? (
                  <span className="flex items-center gap-1 text-xs text-zinc-400">
                    <CalendarClock className="h-3.5 w-3.5" /> Tomorrow
                  </span>
                ) : (
                  <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => plan(h.id)}>
                    Plan return
                  </button>
                )}
                {item && !item.done && (
                  <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" disabled={busy} onClick={() => onComplete(item, h.minimumValue != null)}>
                    {h.minimumValue != null ? `Minimum (${h.minimumValue}${unit})` : "Do it now"}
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
  const [busy, setBusy] = useState<string | null>(null);
  if (items.length === 0) return null;
  async function act(habitId: string, accept: boolean) {
    setBusy(habitId);
    try {
      await api(`/api/habits/${habitId}/level-up`, { method: accept ? "POST" : "DELETE" });
      if (accept) toast("info", "Levelled up. The new target starts today.");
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
        <ChevronsUp className="h-3.5 w-3.5" /> Ready for more
      </h2>
      {items.slice(0, 2).map((a) => {
        const unit = a.trackingType === "duration" ? " min" : "";
        const change = a.kind === "target" ? `${a.from}${unit} → ${a.to}${unit}` : `${EFFORT_LABEL[a.from as Effort]} → ${EFFORT_LABEL[a.to as Effort]}`;
        return (
          <div key={a.habitId} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <ItemIcon icon={a.icon} className="text-lg" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-100">{a.title}</p>
                  <p className="text-xs text-zinc-400">
                    Done in full on {Math.round(a.ratio * 100)}% of days for 3 weeks. Try {change}?
                  </p>
                </div>
              </div>
              <TraitChips traits={a.traits} size={12} />
            </div>
            <div className="flex justify-end gap-1.5">
              <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy === a.habitId} onClick={() => act(a.habitId, false)}>
                Not now
              </button>
              <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" disabled={busy === a.habitId} onClick={() => act(a.habitId, true)}>
                <ArrowUpRight className="h-3.5 w-3.5" /> Level up
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
