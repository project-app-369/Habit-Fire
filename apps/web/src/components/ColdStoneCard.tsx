"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { ColdStone } from "@habit-fire/core";
import { Flame } from "lucide-react";
import { StoneIcon } from "@/components/StoneIcon";
import { ItemIcon } from "@/components/ui/IconPicker";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/dataEvents";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/components/Toasts";

/**
 * Procrastination score: how cold the open tasks have grown (late, moved again and again, or left
 * alone). Shows the level, the coldest few tasks and a button that warms each one up again.
 * `refreshKey` reloads it when the screen around it changed tasks.
 */
export function ColdStoneCard({ refreshKey, hideWhenWarm = false }: { refreshKey?: unknown; hideWhenWarm?: boolean }) {
  const { m } = useI18n();
  const toast = useToast();
  const [data, setData] = useState<ColdStone | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api<ColdStone>("/api/cold-stone")
      .then(setData)
      .catch(() => {});
  }, []);
  useEffect(load, [load, refreshKey]);
  useDataChanged(load);

  const warm = async (id: string) => {
    setBusy(id);
    try {
      await api(`/api/tasks/${id}/warm`, { method: "POST", body: {} });
      toast("info", m.coldStone.warmed);
      load();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!data || (hideWhenWarm && data.score === 0)) return null;
  const c = m.coldStone;

  return (
    <section className="card flex flex-col gap-3 p-4" data-level={data.level}>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-info/10 text-info">
          {data.level === "warm" ? <Flame className="h-5 w-5 text-accent" /> : <StoneIcon className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="eyebrow">{c.title}</h2>
          <p className="flex items-baseline gap-2">
            <span className="stat-value text-2xl">{data.score}</span>
            <span className="meta">{c.levels[data.level]}</span>
          </p>
        </div>
        <p className="meta shrink-0 text-right">
          {data.overdue > 0 && <span className="block">{c.overdue(data.overdue)}</span>}
          {data.postponed > 0 && <span className="block">{c.postponed(data.postponed)}</span>}
        </p>
      </div>
      <div className="meter">
        <div className="bar-fill meter-fill" style={{ width: `${data.score}%`, ["--meter-color" as string]: "var(--info)" }} />
      </div>
      {data.coldest.length === 0 ? (
        <p className="meta">{c.allWarm}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.coldest.map((t) => (
            <li key={t.id} className="flex items-center gap-3">
              <Link href={`/tasks?task=${t.id}`} className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                  {t.icon ? <ItemIcon icon={t.icon} className="shrink-0 text-base" /> : null}
                  <span className="truncate">{t.title}</span>
                </span>
                <span className="meta">
                  {[t.overdueDays > 0 && c.late(t.overdueDays), t.postponedCount > 0 && c.moved(t.postponedCount), t.idleDays > 3 && t.overdueDays === 0 && c.idle(t.idleDays)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
              <button type="button" className="btn btn-ghost shrink-0" disabled={busy === t.id} onClick={() => warm(t.id)}>
                <Flame className="h-4 w-4 text-accent" /> {c.warmUp}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
