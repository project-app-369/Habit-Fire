"use client";

import { useCallback, useEffect, useState } from "react";
import { habitHref } from "@/local/flags";
import Link from "next/link";
import { ArchiveRestore, ChevronRight } from "lucide-react";
import { ItemIcon } from "@/components/ui/IconPicker";
import { useToast } from "@/components/Toasts";
import { api, type Habit } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged, useDataRev } from "@/lib/dataEvents";
import { itemHue } from "@/lib/palette";
import { useI18n } from "@/lib/i18n";

const PATH = "/api/habits?archived=1";

/**
 * Archived habits, moved here from the Habits tab: each opens its detail page (history and stats
 * stay there) and can go back to the Habits tab in one tap.
 */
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
        <p className="mt-1 text-[11px] text-zinc-500">{m.settings.archivedHint}</p>
      </div>
      {habits === null ? (
        <div className="skeleton h-14" />
      ) : archived.length === 0 ? (
        <p className="py-2 text-sm text-zinc-500">{m.habits.noArchived}</p>
      ) : (
        <ul className="-mx-1.5 flex flex-col">
          {archived.map((h) => (
            <li key={h.id} className="flex items-center gap-2 rounded-xl px-1.5 py-1">
              <Link href={habitHref(h.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left">
                <ItemIcon icon={h.icon} className="text-lg" />
                <span className="truncate text-sm font-medium" style={{ color: itemHue(h) }}>
                  {h.title}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" aria-hidden />
              </Link>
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
