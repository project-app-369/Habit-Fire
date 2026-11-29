"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Flame } from "lucide-react";
import { api, type ActivityData } from "@/lib/api";

export function ComboOverview() {
  const [data, setData] = useState<ActivityData | null>(null);
  useEffect(() => {
    let alive = true;
    api<ActivityData>("/api/activity")
      .then((v) => {
        if (alive) setData(v);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!data) return null;
  const recent = data.days.slice(-28);
  const week = recent.slice(-7);
  const active = recent.filter((d) => d.completedCount > 0).length;
  return (
    <section className="card ascend-combo">
      <div className="ascend-combo-banner">
        <Flame size={64} fill="currentColor" strokeWidth={1} />
        <div>
          <h2>{active} ngày</h2>
          <p>giữ nhịp trong 4 tuần</p>
          <Link href="/streaks">Xem lịch sử kiên trì →</Link>
        </div>
      </div>
      <div className="ascend-week">
        {week.map((day) => (
          <div key={day.date}>
            <span>
              {new Date(`${day.date}T12:00:00`).toLocaleDateString("vi-VN", {
                weekday: "short",
              })}
            </span>
            <span
              className={`ascend-day-dot ${day.completedCount ? "done" : ""}`}
              aria-label={`${day.date}: ${day.completedCount} hoàn thành`}
            >
              {day.completedCount > 0 && <Check size={16} />}
            </span>
          </div>
        ))}
      </div>
      <div className="ascend-combo-history">
        <h3>Lịch sử 4 tuần</h3>
        <div className="ascend-history-grid">
          {recent.map((day) => (
            <span
              key={day.date}
              tabIndex={0}
              title={`${day.date}: ${day.completedCount} hành động`}
              aria-label={`${day.date}: ${day.completedCount} hành động`}
              style={{
                background: day.completedCount
                  ? `rgba(198, 132, 245, ${Math.min(0.95, 0.3 + day.completedCount * 0.13)})`
                  : "#32253e",
              }}
            />
          ))}
        </div>
      </div>
      <div className="px-5 pb-4">
        <Link href="/" className="btn btn-primary w-full">
          <Check size={17} /> Check-in hôm nay
        </Link>
      </div>
      <p className="ascend-rest-note">
        Ngày nghỉ là một phần của hành trình. Trở lại cũng là tiến bộ.
      </p>
    </section>
  );
}
