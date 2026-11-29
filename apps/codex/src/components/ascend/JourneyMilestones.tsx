import { Check, Flag, Gem, Target } from "lucide-react";
import type { JourneyChapter } from "@habit-fire/core";

export function JourneyMilestones({
  chapter,
  completions,
}: {
  chapter: JourneyChapter;
  completions: number;
}) {
  const milestones = [
    {
      title: "Bắt đầu hành trình",
      detail: chapter.plan.identity || "Xác định con người bạn muốn trở thành",
      done: !!chapter.plan.identity && chapter.plan.traits.length > 0,
      icon: Flag,
    },
    {
      title: `${completions} / ${chapter.plan.target} hành động`,
      detail: "Tích lũy từ tasks và habits đã hoàn thành",
      done: completions >= chapter.plan.target,
      icon: Target,
    },
    {
      title: "Dấu ấn chương mới",
      detail: chapter.achievedAt
        ? "Đã đạt mục tiêu và lưu review"
        : "Đạt mục tiêu, nhìn lại và mở chương mới",
      done: !!chapter.achievedAt,
      icon: Gem,
    },
  ];
  return (
    <section className="ascend-timeline" aria-label="Cột mốc hành trình">
      {milestones.map((m) => (
        <div
          className={`card ascend-milestone ${m.done ? "is-done" : ""}`}
          key={m.title}
        >
          <span>{m.done ? <Check size={20} /> : <m.icon size={19} />}</span>
          <div className="min-w-0">
            <h3>{m.title}</h3>
            <p>{m.detail}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
