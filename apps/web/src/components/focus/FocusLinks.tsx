"use client";

import Link from "next/link";
import { History, Trophy } from "lucide-react";
import { useT } from "@/lib/i18n";

/** Links to focus history and the leaderboard (focus sheet footer, Streaks). */
export function FocusLinks({ onGo, className = "" }: { onGo?: () => void; className?: string }) {
  const m = useT();
  return (
    <nav className={`flex w-full flex-wrap items-center justify-center gap-2 ${className}`} aria-label={m.focusHistory.title}>
      <Link href="/focus/history" onClick={onGo} className="btn btn-ghost gap-1.5 px-3 py-1.5 text-sm">
        <History className="h-4 w-4" aria-hidden /> {m.focusHistory.open}
      </Link>
      <Link href="/focus/leaderboard" onClick={onGo} className="btn btn-ghost gap-1.5 px-3 py-1.5 text-sm">
        <Trophy className="h-4 w-4" aria-hidden /> {m.leaderboard.open}
      </Link>
    </nav>
  );
}
