"use client";

import { useEffect, useState } from "react";
import { Clock, Flame as FlameIcon, Target, Trophy } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CountUp } from "@/components/motion";
import { FocusMap, type Lens } from "@/components/streaks/FocusMap";
import { StreakCards } from "@/components/streaks/StreakCards";
import { JourneyRegions } from "@/components/streaks/JourneyRegions";
import { useToast } from "@/components/Toasts";
import { api, type ActivityData } from "@/lib/api";

export default function StreaksPage() {
  const [data, setData] = useState<ActivityData | null>(null);
  const [lens, setLens] = useState<Lens>("none");
  const toast = useToast();

  useEffect(() => {
    api<ActivityData>("/api/activity").then(setData).catch((e) => toast("error", e.message));
  }, [toast]);

  if (!data) {
    return (
      <AppShell title="Streaks">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="skeleton h-36" />
          <div className="skeleton h-36" />
          <div className="skeleton h-36" />
        </div>
        <div className="skeleton h-72" />
      </AppShell>
    );
  }

  const { totals } = data;
  const streakLens = lens === "runs" || lens === "weeks" || lens === "months" ? lens : null;

  return (
    <AppShell title="Streaks">
      <StreakCards data={data} active={streakLens} onSelect={(l) => setLens(lens === l ? "none" : l)} />

      <FocusMap data={data} lens={lens} onLensChange={setLens} />

      <JourneyRegions longest={data.streaks.daily.longest} />

      <section className="stagger grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile icon={<Clock className="h-4 w-4 text-ember" />} label="Focus minutes" value={totals.focusMinutes} />
        <Tile icon={<Target className="h-4 w-4 text-gold" />} label="Avg per focus day" value={totals.avgFocusPerFocusDay} suffix="min" />
        <Tile icon={<FlameIcon className="h-4 w-4 text-ember" />} label="Active days" value={totals.activeDays} />
        <Tile
          icon={<Trophy className="h-4 w-4 text-inferno" />}
          label={totals.bestDay ? `Best day · ${totals.bestDay.date}` : "Best day"}
          value={totals.bestDay?.focusMinutes ?? 0}
          suffix="min"
        />
      </section>
    </AppShell>
  );
}

function Tile({ icon, label, value, suffix }: { icon: React.ReactNode; label: string; value: number; suffix?: string }) {
  return (
    <div className="card lift flex flex-col gap-1 p-3">
      <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
        {icon} {label}
      </span>
      <span className="font-display text-2xl font-bold text-zinc-100">
        <CountUp value={value} /> {suffix && <span className="text-xs font-medium text-zinc-500">{suffix}</span>}
      </span>
    </div>
  );
}
