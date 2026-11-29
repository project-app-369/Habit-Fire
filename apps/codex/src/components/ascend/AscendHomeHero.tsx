"use client";
import Link from "next/link";
import { Flame, Play, Sparkles } from "lucide-react";
import type { TodayState } from "@/lib/api";
import { useFocus } from "../focus/FocusProvider";
import { Crystal } from "./Crystal";

export function AscendHomeHero({ state }: { state: TodayState }) {
  const focus = useFocus();
  const next =
    state.queue.find((q) => !q.done && q.isMit) ??
    state.queue.find((q) => !q.done);
  const { level } = state.profile;
  return (
    <section className="card ascend-home-hero lg:col-start-1 lg:row-start-1">
      <div className="ascend-welcome">
        <span className="ascend-kicker">MỖI NGÀY, MỘT BƯỚC TIẾN</span>
        <h2>
          Chào {state.user.displayName},<br />
          sẵn sàng lên cấp?
        </h2>
        <p>
          Không cần hoàn hảo.
          <br />
          Chỉ cần tiếp tục.
        </p>
      </div>
      <div className="ascend-level-card">
        <Crystal size={70} />
        <div className="min-w-0 flex-1">
          <span className="ascend-level-tag">LEVEL {level.level}</span>
          <h3>
            {level.level >= 10
              ? "Người kiến tạo"
              : level.level >= 5
                ? "Người bền bỉ"
                : "Người khởi đầu"}
          </h3>
          <p>
            {level.currentLevelXp} / {level.nextLevelXp} XP
          </p>
          <div className="meter meter-lg mt-2">
            <div
              className="bar-fill meter-fill"
              style={{ width: `${Math.round(level.progress * 100)}%` }}
            />
          </div>
        </div>
      </div>
      <div className="ascend-daily-stats">
        <span>
          <Flame size={17} /> {state.streakIncludingToday} ngày kiên trì
        </span>
        <span>
          <Sparkles size={16} /> {state.day.completedCount}/{state.day.dueCount}{" "}
          hôm nay
        </span>
      </div>
      {next ? (
        <button
          className="btn btn-primary ascend-start"
          onClick={() =>
            focus.timer
              ? focus.setSheetOpen(true)
              : focus.start(
                  { kind: next.kind, id: next.id, title: next.title },
                  next.pomodoroMinutes,
                )
          }
        >
          <Play size={17} fill="currentColor" />
          {focus.timer ? "Tiếp tục phiên tập trung" : "Bắt đầu nhiệm vụ"}
        </button>
      ) : (
        <Link className="btn btn-primary ascend-start" href="/tasks">
          {state.day.completedCount
            ? "Hôm nay đã trọn vẹn · Lên kế hoạch tiếp"
            : "Thêm nhiệm vụ đầu tiên"}
        </Link>
      )}
    </section>
  );
}
