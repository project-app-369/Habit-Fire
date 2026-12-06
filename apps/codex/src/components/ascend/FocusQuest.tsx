"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useFocusPrefs, resolveFocusMinutes } from "@/lib/focus-prefs";
import { Pause, Play, Target } from "lucide-react";
import type { Task } from "@/lib/api";
import { useFocus, useFocusClock } from "../focus/FocusProvider";
export function FocusQuest({ tasks }: { tasks: Task[] }) {
  const { t: tx, localeTag } = useLocale();
  const focus = useFocus();
  const prefs=useFocusPrefs();
  const remaining = useFocusClock();
  const next =
    tasks.find((t) => t.status === "today" && t.isMit) ??
    tasks.find((t) => t.status === "today") ??
    tasks.find((t) => t.status !== "completed" && t.status !== "extinguished");
  const seconds = focus.timer ? remaining : resolveFocusMinutes(prefs,"task",next?.pomodoroMinutes) * 60;
  if (!next && !focus.timer) return null;
  return (
    <section className="card ascend-focus-quest">
      <div className="flex items-center justify-between gap-2">
        <span className="ascend-kicker">
          <Target size={15} />
          <LocaleText text={" NHI\u1EC6M V\u1EE4 CH\u00CDNH"} />
        </span>
        {next?.isMit && (
          <span className="ascend-level-tag">
            <LocaleText text={"\u2605 \u01AFu ti\u00EAn"} />
          </span>
        )}
      </div>
      <h2 title={focus.timer?.target?.title ?? next?.title}>
        {focus.timer?.target?.title ?? next?.title}
      </h2>
      <p className="text-sm text-[color-mix(in_srgb,var(--accent)_45%,white)] opacity-80">
        {focus.timer?.phase === "short" || focus.timer?.phase === "long"
          ? tx(tx("Nghỉ để trở lại tốt hơn"))
          : tx(tx("Một phiên tập trung, một bước tiến."))}
      </p>
      <div
        className="ascend-focus-ring"
        role="timer"
        aria-label={tx("Thời gian còn lại")}
      >
        <span>
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:
          {String(seconds % 60).padStart(2, "0")}
        </span>
      </div>
      <button
        className="btn btn-primary w-full"
        disabled={!focus.ready}
        onClick={() => {
          if (focus.timer) focus.running ? focus.pause() : focus.resume();
          else if (next)
            focus.start(
              { kind: "task", id: next.id, title: next.title },
              next.pomodoroMinutes,
            );
        }}
      >
        {focus.running ? (
          <Pause size={17} />
        ) : (
          <Play size={17} fill="currentColor" />
        )}
        {focus.running
          ? tx("Tạm dừng")
          : focus.timer
            ? tx("Tiếp tục")
            : tx("Bắt đầu")}
      </button>
    </section>
  );
}
