"use client";
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Circle,
  Flame,
  Frown,
  Meh,
  Plus,
  Smile,
  Timer,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Sheet } from "@/components/Sheet";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { FOCUS_LOGGED_EVENT, useFocus } from "@/components/focus/FocusProvider";
import { ItemIcon } from "@/components/ui/IconPicker";
import { refreshAppearance } from "@/components/Appearance";
import { useToast } from "@/components/Toasts";
import { api, newKey, type QueueItem, type TodayState } from "@/lib/api";
import { reconcileRows } from "@/lib/collections";

export function ProductivityToday() {
  const { localeTag } = useLocale();
  const vi = localeTag.startsWith("vi");
  const [state, setState] = useState<TodayState | null>(null);
  const [error, setError] = useState(false);
  const [title, setTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const locks = useRef(new Set<string>());
  const request = useRef(0);
  const focus = useFocus();
  const toast = useToast();
  const load = useCallback(async () => {
    const version = ++request.current;
    try {
      const next = await api<TodayState>("/api/state");
      if (version !== request.current) return;
      setState((old) => ({
        ...next,
        queue: reconcileRows(old?.queue ?? null, next.queue),
      }));
      setError(false);
    } catch (e) {
      if (version !== request.current) return;
      setError(true);
      throw e;
    }
  }, []);
  useEffect(() => {
    const refresh = () => {
      void load().catch(() => {});
    };
    refresh();
    window.addEventListener(FOCUS_LOGGED_EVENT, refresh);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, refresh);
  }, [load]);
  const toggle = useCallback(
    async (item: QueueItem) => {
      if (locks.current.has(item.id)) return;
      locks.current.add(item.id);
      setPending(new Set(locks.current));
      try {
        if (item.done)
          await api("/api/completions", {
            method: "DELETE",
            body: { entityType: item.kind, entityId: item.id },
          });
        else if (item.kind === "habit" && item.trackingType !== "binary") {
          await api(`/api/habits/${item.id}/progress`, {
            body: { delta: Math.max(0, item.targetValue - item.progressValue) },
          });
        } else
          await api("/api/completions", {
            body: {
              entityType: item.kind,
              entityId: item.id,
              idempotencyKey: newKey(),
            },
          });
        setState((old) =>
          old
            ? {
                ...old,
                queue: old.queue.map((q) =>
                  q.id === item.id ? { ...q, done: !item.done } : q,
                ),
              }
            : old,
        );
        refreshAppearance();
        await load();
      } catch (e) {
        toast("error", (e as Error).message);
      } finally {
        locks.current.delete(item.id);
        setPending(new Set(locks.current));
      }
    },
    [load, toast],
  );
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || adding) return;
    setAdding(true);
    try {
      await api("/api/tasks", {
        body: { title: title.trim(), status: "today" },
      });
      setTitle("");
      await load();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setAdding(false);
    }
  }
  const done = state?.queue.filter((q) => q.done).length ?? 0;
  const total = state?.queue.length ?? 0;
  return (
    <AppShell>
      <div className="productivity-home">
        <section className="p-day-heading">
          <div>
            <p>
              {state &&
                new Date(`${state.today}T12:00:00`).toLocaleDateString(
                  localeTag,
                  { weekday: "long", day: "numeric", month: "long" },
                )}
            </p>
            <h2>{vi ? "Một việc, trọn tâm." : "One thing at a time."}</h2>
          </div>
          {state && <MoodCheck user={state.user.id} day={state.today} />}
        </section>
        <section className="p-focus-card">
          <span className="p-focus-icon">
            <Timer size={26} />
          </span>
          <div>
            <p>{vi ? "Giữ nhịp tập trung" : "Make room for focus"}</p>
            <strong>
              25 <small>{vi ? "phút" : "min"}</small>
            </strong>
          </div>
          <button
            className="p-focus-start"
            onClick={() =>
              focus.timer ? focus.setSheetOpen(true) : focus.start(null, 25)
            }
            aria-label={vi ? "Mở phiên tập trung" : "Open focus session"}
          >
            <ArrowUpRight size={26} />
          </button>
        </section>
        <div className="p-day-progress">
          <span>
            {vi ? "Hôm nay" : "Today"}{" "}
            <b>
              {done}/{total}
            </b>
          </span>
          <progress
            value={done}
            max={total || 1}
            aria-label={vi ? "Tiến độ hôm nay" : "Today's progress"}
          />
          <span>
            <Flame size={15} />
            {state?.streakIncludingToday ?? 0}
          </span>
        </div>
        <form onSubmit={add} className="p-quick-add">
          <Plus size={20} aria-hidden />
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder={vi ? "Thêm việc cần làm…" : "Add a task…"}
            aria-label={vi ? "Task mới" : "New task"}
          />
          <button
            type="submit"
            disabled={adding || !title.trim()}
            aria-label={vi ? "Thêm task" : "Add task"}
          >
            <ArrowUpRight size={20} />
          </button>
        </form>
        {error && (
          <button
            className="btn btn-ghost"
            onClick={() => void load().catch(() => {})}
          >
            {vi ? "Tải lại" : "Retry"}
          </button>
        )}
        {!state && !error && (
          <div
            className="skeleton h-40"
            role="status"
            aria-label={vi ? "Đang tải" : "Loading"}
          />
        )}
        {state && (
          <div className="p-today-columns">
            {(["task", "habit"] as const).map((kind) => {
              const items = state.queue.filter((q) => q.kind === kind);
              return (
                <section className="p-queue-section" key={kind}>
                  <div className="p-section-heading">
                    <h3>
                      {kind === "task"
                        ? vi
                          ? "Việc cần làm"
                          : "Tasks"
                        : vi
                          ? "Thói quen"
                          : "Habits"}
                    </h3>
                    <Link
                      href={kind === "task" ? "/tasks" : "/habits"}
                      aria-label={
                        kind === "task"
                          ? vi
                            ? "Tất cả task"
                            : "All tasks"
                          : vi
                            ? "Tất cả thói quen"
                            : "All habits"
                      }
                    >
                      <ArrowUpRight size={19} />
                    </Link>
                  </div>
                  {items.length ? (
                    items.map((item) => (
                      <ProductivityRow
                        key={item.id}
                        item={item}
                        pending={pending.has(item.id)}
                        onToggle={toggle}
                      />
                    ))
                  ) : (
                    <p className="p-empty">
                      {vi
                        ? "Chưa có mục nào hôm nay."
                        : "Nothing planned today."}
                    </p>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

const ProductivityRow = memo(function ProductivityRow({
  item,
  pending,
  onToggle,
}: {
  item: QueueItem;
  pending: boolean;
  onToggle: (item: QueueItem) => void;
}) {
  const { localeTag } = useLocale();
  const vi = localeTag.startsWith("vi");
  const focus = useFocus();
  return (
    <div
      className={`p-queue-row ${item.done ? "is-done" : ""}`}
      aria-busy={pending}
    >
      <button
        className="p-row-check"
        disabled={pending}
        aria-pressed={item.done}
        aria-label={`${vi ? (item.done ? "Bỏ hoàn thành" : "Hoàn thành") : item.done ? "Undo" : "Complete"}: ${item.title}`}
        onClick={() => onToggle(item)}
      >
        {item.done ? <Check size={18} /> : <Circle size={21} />}
      </button>
      <Link
        href={
          item.kind === "task"
            ? `/tasks?task=${item.id}${item.done ? "&status=completed" : ""}`
            : `/habits?habit=${item.id}`
        }
        className="p-row-title"
      >
        <ItemIcon icon={item.icon} />
        <span>{item.title}</span>
      </Link>
      {!item.done && (
        <button
          className="p-row-focus"
          onClick={() =>
            focus.start(
              { kind: item.kind, id: item.id, title: item.title },
              item.pomodoroMinutes,
            )
          }
          aria-label={`${vi ? "Tập trung" : "Focus"}: ${item.title}`}
        >
          <Timer size={18} />
        </button>
      )}
    </div>
  );
});

const MOODS = [
  { key: "low", vi: "Mệt", en: "Low", Icon: Frown, color: "#a99bd7" },
  { key: "neutral", vi: "Ổn", en: "Okay", Icon: Meh, color: "#93bdcf" },
  { key: "good", vi: "Tốt", en: "Good", Icon: Smile, color: "#7ec6a9" },
  { key: "great", vi: "Hứng khởi", en: "Great", Icon: Zap, color: "#efbf6d" },
];
function MoodCheck({ user, day }: { user: string; day: string }) {
  const { localeTag } = useLocale();
  const vi = localeTag.startsWith("vi");
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState("");
  const key = `codex2.mood.${user}.${day}`;
  useEffect(() => {
    try {
      setMood(localStorage.getItem(key) ?? "");
    } catch {}
  }, [key]);
  const selected = MOODS.find((m) => m.key === mood);
  const Icon = selected?.Icon ?? Smile;
  return (
    <>
      <button
        className="p-mood-open"
        onClick={() => setOpen(true)}
        aria-label={vi ? "Cảm xúc hôm nay" : "Today's mood"}
        title={selected ? (vi ? selected.vi : selected.en) : undefined}
      >
        <Icon size={23} />
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={vi ? "Bạn đang cảm thấy thế nào?" : "How are you feeling?"}
      >
        <div className="p-mood-options">
          {MOODS.map((m) => (
            <button
              key={m.key}
              aria-pressed={mood === m.key}
              onClick={() => {
                try {
                  localStorage.setItem(key, m.key);
                } catch {}
                setMood(m.key);
                setOpen(false);
              }}
            >
              <span style={{ background: m.color }}>
                <m.Icon size={30} />
              </span>
              {vi ? m.vi : m.en}
            </button>
          ))}
        </div>
        <p className="p-empty">
          {vi ? "Lưu trên thiết bị này." : "Saved on this device."}
        </p>
      </Sheet>
    </>
  );
}
