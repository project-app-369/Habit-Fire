"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import Link from "next/link";
import { Flame, Play, Sparkles } from "lucide-react";
import type { TodayState } from "@/lib/api";
import { useFocus } from "../focus/FocusProvider";
import { Crystal } from "./Crystal";
export function AscendHomeHero({ state }: { state: TodayState }) {
  const { t: tx, localeTag } = useLocale();
  const focus = useFocus();
  const next =
    state.queue.find((q) => !q.done && q.isMit) ??
    state.queue.find((q) => !q.done);
  const { level } = state.profile;
  return (
    <section className="card ascend-home-hero lg:col-start-1 lg:row-start-1">
      <div className="ascend-welcome">
        <span className="ascend-kicker">
          <LocaleText
            text={"M\u1ED6I NG\u00C0Y, M\u1ED8T B\u01AF\u1EDAC TI\u1EBEN"}
          />
        </span>
        <h2>
          <LocaleText text={"Ch\u00E0o "} />
          {state.user.displayName},<br />
          <LocaleText text={"s\u1EB5n s\u00E0ng l\u00EAn c\u1EA5p?"} />
        </h2>
        <p>
          <LocaleText text={"Kh\u00F4ng c\u1EA7n ho\u00E0n h\u1EA3o."} />
          <br />
          <LocaleText text={"Ch\u1EC9 c\u1EA7n ti\u1EBFp t\u1EE5c."} />
        </p>
      </div>
      <div className="ascend-level-card">
        <Crystal size={70} />
        <div className="min-w-0 flex-1">
          <span className="ascend-level-tag">
            <LocaleText text={"LEVEL "} />
            {level.level}
          </span>
          <h3>
            {level.level >= 10
              ? tx("Người kiến tạo")
              : level.level >= 5
                ? tx("Người bền bỉ")
                : tx("Người khởi đầu")}
          </h3>
          <p>
            {level.currentLevelXp} / {level.nextLevelXp}
            <LocaleText text={" XP"} />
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
          <Flame size={17} /> {state.streakIncludingToday}
          <LocaleText text={" ng\u00E0y ki\u00EAn tr\u00EC"} />
        </span>
        <span>
          <Sparkles size={16} /> {state.day.completedCount}/{state.day.dueCount}{" "}
          <LocaleText text={"h\u00F4m nay"} />
        </span>
        <span>{state.profile.totalXp} XP</span>
      </div>
      {next ? (
        <button
          className="btn btn-primary ascend-start"
          disabled={!focus.ready}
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
          {focus.timer
            ? tx("Tiếp tục phiên tập trung")
            : tx("Bắt đầu nhiệm vụ")}
        </button>
      ) : (
        <Link className="btn btn-primary ascend-start" href="/tasks">
          {state.day.completedCount
            ? tx("Hôm nay đã trọn vẹn · Lên kế hoạch tiếp")
            : tx("Thêm nhiệm vụ đầu tiên")}
        </Link>
      )}
    </section>
  );
}
