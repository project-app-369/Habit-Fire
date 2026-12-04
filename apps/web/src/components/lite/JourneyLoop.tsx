"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { LOOP_STAGES, stageName, templateTitle, type LoopStage, type Messages, type StageMilestone } from "@habit-fire/core";
import { Bookmark, ChevronRight, Plus } from "lucide-react";
import { useToast } from "../Toasts";
import { api, type LoopData } from "@/lib/api";
import { useT } from "@/lib/i18n";

export const stageIndex = (stage: LoopStage) => LOOP_STAGES.findIndex((s) => s.key === stage);

/** Short line on what unlocks the next stage, e.g. "4 more active days to Discipline". */
export function liteMilestone(m: Messages, ms: StageMilestone | null | undefined): string | null {
  if (!ms) return null;
  const t = m.lite.journey.toNext;
  const next = stageName(m, ms.stage);
  const left = Math.max(0, ms.target - ms.value);
  switch (ms.kind) {
    case "chapter":
      return t.chapter(next);
    case "inspiration":
      return t.inspiration(next);
    case "active_days":
      return t.days(left, next);
    case "comeback_or_days":
      return t.comebackOrDays(left, next);
    case "goal":
      return t.goal(left, next);
  }
}

/** Seven dots on a line: passed ones tinted, the current one filled (with a soft halo after a missed beat). */
export function StageDots({ stage, missed = false }: { stage: LoopStage; missed?: boolean }) {
  const current = stageIndex(stage);
  const n = LOOP_STAGES.length;
  return (
    <span className="relative flex flex-1 items-center justify-between" aria-hidden>
      <span className="absolute inset-x-1 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-line" />
      <span
        className="absolute left-1 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-accent transition-[width] duration-[var(--dur-long)]"
        style={{ width: `calc((100% - 0.5rem) * ${current / (n - 1)})` }}
      />
      {LOOP_STAGES.map((s, i) => (
        <span
          key={s.key}
          className={`relative rounded-full ${
            i === current
              ? `h-3.5 w-3.5 bg-accent ${missed ? "ring-2 ring-accent/40 ring-offset-2 ring-offset-surface animate-pulse-soft" : ""}`
              : i < current
                ? "h-2.5 w-2.5 bg-accent"
                : "h-2.5 w-2.5 border-2 border-line bg-surface"
          }`}
        />
      ))}
    </span>
  );
}

/** Saves a line as the chapter's spark: today's quote in one tap, or the user's own words. */
export function KeepSpark({ quote, onSaved, own = false }: { quote: string; onSaved: () => void; own?: boolean }) {
  const m = useT();
  const j = m.lite.journey;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");

  async function save(line: string) {
    if (!line.trim() || busy) return;
    setBusy(true);
    try {
      await api("/api/inspirations", { body: { kind: "quote", text: line.trim() } });
      toast("achievement", j.kept);
      setText("");
      onSaved();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn btn-primary self-start px-3 py-1.5 text-xs" disabled={busy} onClick={() => save(quote)}>
        <Bookmark className="h-3.5 w-3.5" /> {j.keepQuote}
      </button>
      {own && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void save(text);
          }}
        >
          <input className="input min-h-9 flex-1 text-sm" placeholder={j.ownLine} aria-label={j.ownLine} value={text} onChange={(e) => setText(e.target.value)} maxLength={400} />
          <button className="icon-btn h-9 w-9" disabled={busy || !text.trim()} aria-label={j.keepQuote}>
            <Plus className="h-4 w-4" />
          </button>
        </form>
      )}
    </div>
  );
}

/**
 * Journey on Today: the seven stages as dots, how far the next one is, and the one thing the
 * current stage asks for. Habit check-ins move the chapter meter and the active-day count live.
 */
export function TodayJourney({ loop, quote, onChanged }: { loop: LoopData; quote: string; onChanged: () => void }) {
  const m = useT();
  const j = m.lite.journey;
  const stage = loop.stage as LoopStage;
  const name = stageName(m, stage);
  const hint = loop.comebackNow ? j.missed : liteMilestone(m, loop.milestone);
  const ch = loop.chapter;

  return (
    <section className="card flex flex-col gap-3 p-4" aria-label={m.loop.stripLabel(name)}>
      <Link href="/journey" className="group flex items-center gap-3">
        <StageDots stage={stage} missed={loop.comebackNow} />
        <span className="flex shrink-0 items-center gap-0.5 text-sm font-semibold text-zinc-100 group-hover:text-accent">
          {name}
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        </span>
      </Link>
      {hint && <p className={`-mt-1 text-xs ${loop.comebackNow ? "font-medium text-accent" : "text-zinc-400"}`}>{hint}</p>}

      {stage === "aspiration" && (
        <Link href="/journey?new=1" className="btn btn-primary self-start px-3 py-1.5 text-xs">
          <Plus className="h-3.5 w-3.5" /> {j.newChapter}
        </Link>
      )}
      {stage === "inspiration" && <KeepSpark quote={quote} onSaved={onChanged} />}
      {stage === "achievement" && ch && (
        <Link href="/journey" className="btn btn-primary self-start px-3 py-1.5 text-xs">
          {j.finish}
        </Link>
      )}
      {ch && stage !== "aspiration" && stage !== "achievement" && (
        <Link href="/journey" className="group flex flex-col gap-1.5">
          <span className="flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate font-medium text-zinc-300 group-hover:text-accent">{templateTitle(m, ch.templateKey) ?? ch.title}</span>
            <span className="shrink-0 font-semibold tabular-nums text-zinc-400">
              {ch.progress.value}/{ch.progress.target}
            </span>
          </span>
          <span className="meter">
            <span className="bar-fill meter-fill" style={{ width: `${Math.round(ch.progress.ratio * 100)}%` }} />
          </span>
        </Link>
      )}
    </section>
  );
}
