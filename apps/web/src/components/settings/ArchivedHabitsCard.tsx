"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { ArchiveRestore } from "lucide-react";
import { HabitDot } from "@/components/TodayHub";
import { useToast } from "@/components/Toasts";
import { api, type Habit } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged } from "@/lib/dataEvents";
import { habitColor, habitTitleColor } from "@/lib/palette";
import { useI18n } from "@/lib/i18n";

const PATH = "/api/habits?archived=1";

/** Archived habits, moved here from the Habits tab. Each keeps its history and goes back to the Habits tab in one tap. */
export function ArchivedHabitsCard() {
  const { m } = useI18n();
  const toast = useToast();
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => api<{ habits: Habit[] }>(PATH).then((r) => setHabits(r.habits)), []);
  usePeek<{ habits: Habit[] }>(PATH, (r) => setHabits((cur) => cur ?? r.habits));
  useEffect(() => {
    load().catch((e: Error) => toast("error", e.message));
  }, [load, toast]);
  useDataChanged(() => void load().catch(() => {}));

  async function restore(h: Habit) {
    setBusy(h.id);
    try {
      await api(`/api/habits/${h.id}`, { method: "PATCH", body: { isArchived: false } });
      toast("info", m.settings.restored(h.title));
      await load();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const archived = (habits ?? []).filter((h) => h.isArchived);

  return (
    <section id="archived" className="card flex scroll-mt-24 flex-col gap-2 p-4">
      <div>
        <h2 className="eyebrow">
          {m.settings.archived}
          {archived.length > 0 && <span className="ml-1.5 tabular-nums text-zinc-500">{archived.length}</span>}
        </h2>
      </div>
      {habits === null ? (
        <div className="skeleton h-14" />
      ) : archived.length === 0 ? (
        <p className="py-2 text-sm text-zinc-500">{m.habits.noArchived}</p>
      ) : (
        <ul className="flex flex-col">
          {archived.map((h) => (
            <li key={h.id} className="flex min-h-12 items-center gap-3 py-1" style={{ "--hc": habitColor(h) } as CSSProperties}>
              <HabitDot icon={h.icon} title={h.title} on={false} size={32} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold" style={{ color: habitTitleColor(h) }}>
                {h.title}
              </span>
              <button type="button" className="btn btn-ghost shrink-0 px-2.5 py-1.5 text-xs" disabled={busy === h.id} onClick={() => void restore(h)}>
                <ArchiveRestore className="h-3.5 w-3.5" /> {m.common.restore}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
