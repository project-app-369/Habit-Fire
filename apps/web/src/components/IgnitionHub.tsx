"use client";

import { useMemo, useState } from "react";
import {
  calculateCompletionReward,
  calculateFlameStage,
  calculateLevelFromXp,
  type AttributeTag,
  type DifficultyTier,
} from "@habit-fire/core";
import { Check, Eye, EyeOff, Flame, Shield, Sparkles, Zap } from "lucide-react";

interface QueueItem {
  id: string;
  title: string;
  kind: "habit" | "task";
  tier: DifficultyTier;
  attribute: AttributeTag;
  done: boolean;
}

const INITIAL_QUEUE: QueueItem[] = [
  { id: "1", title: "Ship Habit Fire MVP Spec", kind: "task", tier: "flame", attribute: "focus", done: false },
  { id: "2", title: "25m Deep Work Sprint", kind: "habit", tier: "ember", attribute: "focus", done: false },
  { id: "3", title: "Morning Mobility (10m)", kind: "habit", tier: "spark", attribute: "vitality", done: false },
  { id: "4", title: "Read 15 pages", kind: "habit", tier: "ember", attribute: "mind", done: false },
];

export function IgnitionHub() {
  const [items, setItems] = useState<QueueItem[]>(INITIAL_QUEUE);
  const [totalXp, setTotalXp] = useState(120);
  const [sparks, setSparks] = useState(45);
  const [minimalistMode, setMinimalistMode] = useState(false);

  const completedCount = items.filter((i) => i.done).length;
  const ratio = items.length > 0 ? completedCount / items.length : 0;
  const flame = useMemo(() => calculateFlameStage(ratio), [ratio]);
  const levelInfo = useMemo(() => calculateLevelFromXp(totalXp), [totalXp]);

  function toggleItem(id: string) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextDone = !item.done;
        if (nextDone) {
          const reward = calculateCompletionReward({
            tier: item.tier,
            dailyCompletionRatio: (completedCount + 1) / prev.length,
            recentCompletionsInWindow: completedCount,
          });
          setTotalXp((xp) => xp + reward.xpAwarded);
          setSparks((s) => s + reward.sparksAwarded);
        }
        return { ...item, done: nextDone };
      }),
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 px-4 py-8">
      <header className="flex items-center justify-between border-b border-[#262936] pb-4">
        <div className="flex items-center gap-3">
          <div className="pixel-badge flex h-10 w-10 items-center justify-center rounded bg-[#14161d] text-[#ff6b2c]">
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-100">Habit Fire</h1>
            <p className="text-xs text-zinc-400">Today&apos;s Ignition Queue</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMinimalistMode((m) => !m)}
          className="flex items-center gap-2 rounded-lg border border-[#262936] bg-[#14161d] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-500"
        >
          {minimalistMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {minimalistMode ? "RPG HUD On" : "Minimalist Mode"}
        </button>
      </header>

      {!minimalistMode && (
        <section className="grid grid-cols-1 gap-4 rounded-xl border border-[#262936] bg-[#14161d] p-5 sm:grid-cols-3">
          <div className="flex items-center gap-3">
            <div className="pixel-badge flex h-12 w-12 items-center justify-center rounded bg-[#0b0c10] text-[#ffb84d]">
              <Flame className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-zinc-400">Flame Stage</p>
              <p className="text-lg font-bold text-[#ff6b2c]">{flame.label}</p>
              <p className="text-xs text-zinc-400">{Math.round(ratio * 100)}% Ignited</p>
            </div>
          </div>

          <div className="flex flex-col justify-center">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="flex items-center gap-1 font-semibold text-zinc-200">
                <Zap className="h-3.5 w-3.5 text-[#ffb84d]" /> LVL {levelInfo.level}
              </span>
              <span>
                {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#0b0c10]">
              <div
                className="h-full bg-gradient-to-r from-[#ff6b2c] to-[#ffb84d] transition-all"
                style={{ width: `${Math.round(levelInfo.progress * 100)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end sm:gap-5">
            <div className="text-right">
              <p className="flex items-center justify-end gap-1 text-xs text-zinc-400">
                <Sparkles className="h-3.5 w-3.5 text-[#ffb84d]" /> Sparks
              </p>
              <p className="text-lg font-bold text-zinc-100">{sparks}</p>
            </div>
            <div className="text-right">
              <p className="flex items-center justify-end gap-1 text-xs text-zinc-400">
                <Shield className="h-3.5 w-3.5 text-sky-400" /> Shields
              </p>
              <p className="text-lg font-bold text-zinc-100">1</p>
            </div>
          </div>
        </section>
      )}

      <section className="flex flex-col gap-2.5">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => toggleItem(item.id)}
            className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-left transition ${
              item.done
                ? "border-[#262936]/60 bg-[#14161d]/40 text-zinc-500"
                : "border-[#262936] bg-[#14161d] text-zinc-100 hover:border-[#ff6b2c]/60"
            }`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded border ${
                  item.done
                    ? "border-[#ff6b2c] bg-[#ff6b2c] text-black"
                    : "border-zinc-600 bg-[#0b0c10]"
                }`}
              >
                {item.done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
              </span>
              <div>
                <p className={`text-sm font-medium ${item.done ? "line-through" : ""}`}>
                  {item.title}
                </p>
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                  {item.kind} • {item.attribute}
                </p>
              </div>
            </div>

            {!minimalistMode && (
              <span className="rounded bg-[#0b0c10] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#ffb84d]">
                {item.tier}
              </span>
            )}
          </button>
        ))}
      </section>
    </main>
  );
}
