"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Smile, Check } from "lucide-react";
import type { getDailyReflections } from "@habit-fire/db";
import { api } from "@/lib/api";
import { Sheet } from "./Sheet";
import { useLocale } from "./i18n/LocaleProvider";
const Saved = dynamic(() => import("./ReflectionSaved"), { ssr: false });
type Data = Awaited<ReturnType<typeof getDailyReflections>>;
const moods = [
  ["Rất tệ", "Awful", "#fa6470"],
  ["Tệ", "Bad", "#ff9948"],
  ["Chưa ổn", "Low", "#f5bd31"],
  ["Bình thường", "Neutral", "#a1b1c4"],
  ["Ổn", "Okay", "#99d276"],
  ["Tốt", "Good", "#36bd89"],
  ["Tuyệt vời", "Excellent", "#4ba0ed"],
];
function Face({ value }: { value: number }) {
  return (
    <svg viewBox="0 0 60 60" aria-hidden="true">
      <circle cx="30" cy="30" r="29" fill={moods[value - 1][2]} />
      {value === 7 ? (
        <path
          d="M18 25 Q22 18 26 25 M34 25 Q38 18 42 25"
          fill="none"
          stroke="#253240"
          strokeWidth="3"
          strokeLinecap="round"
        />
      ) : (
        <>
          <circle cx="22" cy="24" r="2.8" fill="#253240" />
          <circle cx="38" cy="24" r="2.8" fill="#253240" />
        </>
      )}
      {value === 1 && (
        <path
          d="m18 17 9 5 m15-5-9 5"
          fill="none"
          stroke="#253240"
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}
      <path
        d={
          value < 4
            ? value === 1
              ? "M18 43 Q30 28 42 43"
              : value === 2
                ? "M19 40 Q30 29 41 40"
                : "M20 38 Q30 34 40 38"
            : value === 4
              ? "M19 37 H41"
              : value === 5
                ? "M22 35 Q30 41 38 35"
                : value === 6
                  ? "M19 34 Q30 47 41 34"
                  : "M18 34 Q30 51 42 34 Z"
        }
        fill={value === 7 ? "#253240" : "none"}
        stroke="#253240"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function DailyReflection({ compact = false }: { compact?: boolean }) {
  const { localeTag } = useLocale();
  const vi = localeTag.startsWith("vi");
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [mood, setMood] = useState<number | null>(null);
  const [satisfied, setSatisfied] = useState<boolean | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [motion, setMotion] = useState(false);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMotion(!query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setError("");
    setData(null);
    setSaved(false);
    api<Data>("/api/reflections")
      .then((next) => {
        if (!active) return;
        setData(next);
        setMood(next.entry?.mood ?? null);
        setSatisfied(next.entry?.satisfied ?? null);
        setNote(next.entry?.note ?? "");
      })
      .catch(() => {
        if (active)
          setError(
            vi
              ? "Chưa tải được. Đóng và thử lại."
              : "Could not load. Close and try again.",
          );
      });
    return () => {
      active = false;
    };
  }, [open, vi]);
  async function save() {
    if (!mood || satisfied === null || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await api<Data>("/api/reflections", {
        body: { mood, satisfied, note },
      });
      setData(next);
      setSaved(true);
    } catch {
      setError(
        vi ? "Chưa lưu được. Hãy thử lại." : "Could not save. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className={compact ? "p-mood-open" : "daily-reflection-open card"}
        onClick={() => setOpen(true)}
        aria-label={
          vi ? "Cảm xúc & nhìn lại hôm nay" : "Mood & daily reflection"
        }
      >
        <Smile size={23} aria-hidden="true" />
        {!compact && (
          <span>{vi ? "Hôm nay của bạn thế nào?" : "How was your day?"}</span>
        )}
      </button>
      <Sheet
        className="reflection-sheet"
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={vi ? "Nhìn lại hôm nay" : "Reflect on today"}
      >
        {!data && !error && (
          <p role="status">{vi ? "Đang tải…" : "Loading…"}</p>
        )}
        {error && (
          <p role="alert" className="reflection-error">
            {error}
          </p>
        )}
        {data && (
          <div className="daily-reflection">
            <p className="reflection-day">
              {new Date(`${data.today}T12:00:00`).toLocaleDateString(
                localeTag,
                { day: "numeric", month: "long", year: "numeric" },
              )}
            </p>
            <p className="reflection-outcome">
              {vi ? "Hôm nay" : "Today"}: Tasks {data.currentOutcome.tasksDone}/
              {data.currentOutcome.tasksTotal} · Habits{" "}
              {data.currentOutcome.habitsDone}/{data.currentOutcome.habitsTotal}
            </p>
            <fieldset className="mood-wheel">
              <legend>
                {vi ? "Bạn cảm thấy thế nào?" : "How do you feel?"}
                <small>{mood ? moods[mood - 1][vi ? 0 : 1] : ""}</small>
              </legend>
              {moods.map(([vn, en], i) => {
                const angle = Math.PI + (i * Math.PI) / 6;
                return (
                  <button
                    key={en}
                    type="button"
                    disabled={busy}
                    aria-pressed={mood === i + 1}
                    aria-label={vi ? vn : en}
                    title={vi ? vn : en}
                    style={{
                      left: `${50 + 39 * Math.cos(angle)}%`,
                      top: `${74 + 57 * Math.sin(angle)}%`,
                    }}
                    onClick={() => {
                      setMood(i + 1);
                      setSaved(false);
                    }}
                  >
                    <Face value={i + 1} />
                    <span>{vi ? vn : en}</span>
                  </button>
                );
              })}
            </fieldset>
            <fieldset className="reflection-satisfaction">
              <legend>
                {vi
                  ? "Hài lòng với tasks & habits hôm nay?"
                  : "Satisfied with today's tasks & habits?"}
              </legend>
              <div>
                {[true, false].map((value) => (
                  <button
                    type="button"
                    key={String(value)}
                    disabled={busy}
                    aria-pressed={satisfied === value}
                    onClick={() => {
                      setSatisfied(value);
                      setSaved(false);
                    }}
                  >
                    {value
                      ? vi
                        ? "Hài lòng"
                        : "Satisfied"
                      : vi
                        ? "Chưa hài lòng"
                        : "Not satisfied"}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="reflection-note">
              {vi ? "Một điều bạn muốn ghi nhớ" : "One thing to remember"}
              <textarea
                value={note}
                maxLength={1000}
                rows={2}
                disabled={busy}
                onChange={(e) => {
                  setNote(e.target.value);
                  setSaved(false);
                }}
              />
            </label>
            <button
              type="button"
              className="btn-primary reflection-save"
              disabled={!mood || satisfied === null || busy}
              onClick={() => void save()}
            >
              {busy
                ? vi
                  ? "Đang lưu…"
                  : "Saving…"
                : vi
                  ? "Lưu hôm nay"
                  : "Save today"}
            </button>
            <div className="reflection-saved" role="status">
              {saved && (
                <>
                  {motion ? (
                    <span aria-hidden="true">
                      <Saved />
                    </span>
                  ) : (
                    <Check aria-hidden="true" />
                  )}
                  {vi
                    ? "Đã lưu cảm xúc và kết quả hôm nay"
                    : "Saved your mood and today's outcome"}
                </>
              )}
            </div>
            {data.entry && (
              <p className="reflection-outcome">
                {vi ? "Kết quả lúc lưu" : "Outcome when saved"}: Tasks{" "}
                {data.entry.outcome.tasksDone}/{data.entry.outcome.tasksTotal} ·
                Habits {data.entry.outcome.habitsDone}/
                {data.entry.outcome.habitsTotal}
              </p>
            )}
            {!!data.recent.length && (
              <details className="reflection-history">
                <summary>{vi ? "Những ngày gần đây" : "Recent days"}</summary>
                {data.recent.map((r) => (
                  <article key={r.day}>
                    <Face value={r.mood} />
                    <div>
                      <strong>
                        {new Date(`${r.day}T12:00:00`).toLocaleDateString(
                          localeTag,
                        )}
                      </strong>
                      <p>
                        {r.satisfied
                          ? vi
                            ? "Hài lòng"
                            : "Satisfied"
                          : vi
                            ? "Chưa hài lòng"
                            : "Not satisfied"}{" "}
                        · Tasks {r.outcome.tasksDone}/{r.outcome.tasksTotal} ·
                        Habits {r.outcome.habitsDone}/{r.outcome.habitsTotal}
                      </p>
                      {r.note && <p>{r.note}</p>}
                    </div>
                  </article>
                ))}
              </details>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
