import { NextResponse } from "next/server";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

/** Readiness checks connectivity and the schema required by both Codex versions. */
export async function GET() {
  try {
    const db = getDb();
    await db.execute('select codex_focus_short_minutes, codex_focus_long_minutes from users limit 0');
    await db.execute('select codex_counter_target, codex_pomodoro_target from habits limit 0');
    await db.execute('select codex_pomodoros from habit_day_progress limit 0');
    return NextResponse.json({ status: "ok", database: "ready" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "unavailable", database: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
