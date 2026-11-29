"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Flame } from "lucide-react";
import { api, type ActivityData } from "@/lib/api";
export function ComboOverview() {
  const { t: tx, localeTag } = useLocale();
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
          <h2>
            {active}
            <LocaleText text={" ng\u00E0y"} />
          </h2>
          <p>
            <LocaleText text={"gi\u1EEF nh\u1ECBp trong 4 tu\u1EA7n"} />
          </p>
          <Link href="/streaks">
            <LocaleText
              text={"Xem l\u1ECBch s\u1EED ki\u00EAn tr\u00EC \u2192"}
            />
          </Link>
        </div>
      </div>
      <div className="ascend-week">
        {week.map((day) => (
          <div key={day.date}>
            <span>
              {new Date(`${day.date}T12:00:00`).toLocaleDateString(localeTag, {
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
        <h3>
          <LocaleText text={"L\u1ECBch s\u1EED 4 tu\u1EA7n"} />
        </h3>
        <div className="ascend-history-grid">
          {recent.map((day) => (
            <span
              key={day.date}
              tabIndex={0}
              title={`${day.date}: ${day.completedCount} hành động`}
              aria-label={`${day.date}: ${day.completedCount} hành động`}
              style={{
                background: day.completedCount
                  ? `color-mix(in srgb, var(--accent) ${Math.round(Math.min(0.95, 0.3 + day.completedCount * 0.13) * 100)}%, transparent)`
                  : "var(--heat-0)",
              }}
            />
          ))}
        </div>
      </div>
      <div className="px-5 pb-4">
        <Link href="/" className="btn btn-primary w-full">
          <Check size={17} />
          <LocaleText text={" Check-in h\u00F4m nay"} />
        </Link>
      </div>
      <p className="ascend-rest-note">
        <LocaleText
          text={
            "Ng\u00E0y ngh\u1EC9 l\u00E0 m\u1ED9t ph\u1EA7n c\u1EE7a h\u00E0nh tr\u00ECnh. Tr\u1EDF l\u1EA1i c\u0169ng l\u00E0 ti\u1EBFn b\u1ED9."
          }
        />
      </p>
    </section>
  );
}
