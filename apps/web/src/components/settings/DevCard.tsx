"use client";

import { useCallback, useEffect, useState } from "react";
import { Gauge, RotateCcw } from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { useI18n } from "@/lib/i18n";
import { LOCAL_DB, loadSync } from "@/local/flags";
import { devCounters, devEnabled, readSnapshot, resetDev, setDevEnabled, subscribeDev, type DevSnapshot } from "@/lib/devStats";

const bytes = (n: number | null) => {
  if (n === null) return "–";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
};
const clock = (t: number) => (t ? new Date(t).toLocaleTimeString() : "");

/** Profile → Developer mode: off by default; when on it shows live request, cache, refresh and memory numbers. */
export function DevCard() {
  const { m } = useI18n();
  const t = m.profile.dev;
  const [on, setOn] = useState(false);
  const [, bump] = useState(0);
  const [snap, setSnap] = useState<DevSnapshot | null>(null);
  const [sync, setSync] = useState<{ phase: string; last: string | null } | null>(null);

  useEffect(() => setOn(devEnabled()), []);
  useEffect(() => {
    if (!on) return;
    const off = subscribeDev(() => bump((n) => n + 1));
    let live = true;
    const read = () => void readSnapshot().then((s) => live && setSnap(s));
    read();
    const id = setInterval(read, 1500);
    let offSync = () => {};
    try {
      if (LOCAL_DB && localStorage.getItem("hf.sync.on") === "1") {
        void loadSync().then((s) => {
          if (!live) return;
          const pull = () => setSync({ phase: s.getSyncState().phase, last: s.getSyncState().lastSync ?? null });
          pull();
          offSync = s.subscribeSync(pull);
        });
      }
    } catch {
      /* ignore */
    }
    return () => {
      live = false;
      off();
      offSync();
      clearInterval(id);
    };
  }, [on]);

  const toggle = useCallback((v: boolean) => {
    setDevEnabled(v);
    setOn(v);
  }, []);

  const c = devCounters();
  const total = c.get + c.write;
  const cacheTotal = c.cacheHit + c.cacheMiss;
  const rows: [string, string, string?][] = [
    [t.requests, String(total), `${c.get} ${t.reads} · ${c.write} ${t.writes} · ${c.failed} ${t.failed} · ${c.deduped} ${t.deduped}`],
    ["", "", LOCAL_DB ? t.requestsLocal : t.requestsServer],
    [t.avg, total ? `${Math.round(c.totalMs / total)} ms` : "–"],
    [t.slowest, c.slowestMs ? `${Math.round(c.slowestMs)} ms` : "–", c.slowestPath],
    [t.last, c.lastPath ? clock(c.lastAt) : "–", c.lastPath],
    [t.cache, cacheTotal ? `${Math.round((c.cacheHit / cacheTotal) * 100)}%` : "–", `${c.cacheHit} ${t.cacheHit} · ${c.cacheMiss} ${t.cacheMiss}`],
    [t.refresh, String(c.pullRefresh), `${c.pullRefresh} ${t.pulls} · ${c.remounts} ${t.remounts} · ${c.syncRuns} ${t.syncRuns}${c.lastRefreshAt ? ` · ${clock(c.lastRefreshAt)}` : ""}`],
  ];
  if (LOCAL_DB && sync) rows.push([t.syncState, sync.phase, `${t.lastSync}: ${sync.last ? new Date(sync.last).toLocaleTimeString() : t.never}`]);
  if (snap) {
    rows.push(
      [t.ram, snap.heapUsed === null ? "–" : bytes(snap.heapUsed), snap.heapUsed === null ? t.ramNone : `${bytes(snap.heapTotal)} / ${bytes(snap.heapLimit)}`],
      [t.dom, String(snap.domNodes)],
      [t.storage, bytes(snap.storageUsed), snap.storageQuota ? `/ ${bytes(snap.storageQuota)}` : undefined],
      [t.local, bytes(snap.localStorageBytes), t.keys(snap.localStorageKeys)],
      [t.cached, bytes(snap.cacheBytes), t.keys(snap.cacheKeys)],
      [t.network, String(snap.netRequests), t.netNote(snap.netRequests, bytes(snap.netBytes))],
      ["", snap.online ? t.online : t.offline],
    );
  }
  rows.push([t.build, process.env.NEXT_PUBLIC_BUILD_ID ?? "dev"], [t.uptime, `${Math.round((Date.now() - c.since) / 1000)} s`]);

  return (
    <section className="card flex flex-col gap-3 p-4" id="dev">
      <div className="flex items-center gap-2">
        <Gauge className="h-5 w-5 text-zinc-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <Switch on={on} onChange={toggle} label={t.title} note={t.note} />
        </div>
      </div>
      {on && (
        <>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
            {rows.map(([k, v, note], i) => (
              <div key={i} className="flex min-w-0 flex-col">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-xs text-zinc-500">{k}</dt>
                  <dd className="font-display text-base font-bold tabular-nums text-zinc-50">{v}</dd>
                </div>
                {note && <span className="truncate text-right text-xs tabular-nums text-zinc-500">{note}</span>}
              </div>
            ))}
          </dl>
          <button type="button" className="btn btn-ghost self-start" onClick={() => resetDev()}>
            <RotateCcw className="h-4 w-4" aria-hidden /> {t.reset}
          </button>
        </>
      )}
    </section>
  );
}
