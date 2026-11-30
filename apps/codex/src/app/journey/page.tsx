"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  Check,
  Compass,
  RotateCcw,
  Trophy,
} from "lucide-react";
import {
  JOURNEY_STAGES,
  TRAITS,
  type JourneyCommand,
  type JourneyPlan,
  type JourneyStage,
} from "@habit-fire/core";
import type { getJourney } from "@habit-fire/db";
import { AppShell } from "@/components/AppShell";
import { JourneyMilestones } from "@/components/ascend/JourneyMilestones";
import { api } from "@/lib/api";
import { useToast } from "@/components/Toasts";
import { useCelebrate } from "@/components/celebrate/CelebrationProvider";
type Data = Awaited<ReturnType<typeof getJourney>>;
export default function JourneyPage() {
  const cycle = useRef<HTMLElement>(null);
  const { t: tx, localeTag } = useLocale();
  const [data, setData] = useState<Data | null>(null);
  const [plan, setPlan] = useState<JourneyPlan | null>(null);
  const [view, setView] = useState<JourneyStage>("inspiration");
  const [review, setReview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  const celebrate = useCelebrate();
  const accept = useCallback((next: Data) => {
    setData(next);
    setPlan(next.document.chapter.plan);
    setView(next.document.chapter.stage);
  }, []);
  useEffect(() => {
    api<Data>("/api/journey")
      .then(accept)
      .catch((e) => setError(e.message));
  }, [accept]);
  useEffect(() => {
    const nav = cycle.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="step"]');
    if (nav && active && nav.scrollWidth > nav.clientWidth)
      nav.scrollLeft =
        active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }, [view, data?.document.chapter.stage]);
  async function send(command: JourneyCommand) {
    setBusy(true);
    setError("");
    try {
      const next = await api<Data>("/api/journey", { body: command });
      if (command.action === "save") {
        setData(next);
        setPlan(next.document.chapter.plan);
      } else accept(next);
      if (command.action === "achieve")
        celebrate({ kind: "chapter", number: next.document.chapter.number });
      else
        toast(
          "info",
          command.action === "save" ? "Chapter saved" : "Your chapter is ready",
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!data || !plan)
    return (
      <AppShell>
        {error ? (
          <p role="alert" className="card p-5">
            {tx(error)}{" "}
            <button className="btn" onClick={() => window.location.reload()}>
              <LocaleText text={"Retry"} />
            </button>
          </p>
        ) : (
          <div className="skeleton h-72" />
        )}
      </AppShell>
    );
  const chapter = data.document.chapter;
  const stage = JOURNEY_STAGES.find((s) => s.key === view)!;
  const dirty = JSON.stringify(plan) !== JSON.stringify(chapter.plan);
  const locked = !!chapter.achievedAt;
  const update = <K extends keyof JourneyPlan>(key: K, value: JourneyPlan[K]) =>
    setPlan((p) => p && { ...p, [key]: value });
  const text = (
    key: "title" | "identity" | "why" | "nextStep" | "minimum" | "challenge",
    label: string,
    placeholder: string,
    maxLength: number,
  ) => (
    <label className="journey-field">
      {tx(label)}
      <textarea
        rows={key === "why" ? 3 : 2}
        maxLength={maxLength}
        value={plan[key]}
        placeholder={tx(placeholder)}
        disabled={locked || busy}
        onChange={(e) => update(key, e.target.value)}
      />
    </label>
  );
  const command = (action: "advance" | "recover" | "resume" | "next") =>
    void send({ action, version: data.version });
  return (
    <AppShell>
      <section
        className={`card journey-hero ${locked ? "journey-achieved" : ""}`}
      >
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <Compass size={16} />
          <LocaleText text={" ASCEND \u00B7 CH\u01AF\u01A0NG "} />
          {String(chapter.number).padStart(2, "0")}
        </div>
        <h2 className="mt-3 font-display text-2xl font-semibold sm:text-3xl">
          {chapter.plan.title}
        </h2>
        <p className="p-journey-intro mt-2 max-w-xl text-sm text-zinc-400">
          <LocaleText
            text={
              "T\u1EEBng h\u00E0nh \u0111\u1ED9ng nh\u1ECF, m\u1ED9t h\u00E0nh tr\u00ECnh l\u1EDBn. Nh\u00ECn th\u1EA5y con ng\u01B0\u1EDDi b\u1EA1n \u0111ang tr\u1EDF th\u00E0nh."
            }
          />
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3 text-xs">
          <span className="journey-pill">
            {locked
              ? tx("Chapter achieved")
              : tx(JOURNEY_STAGES.find((s) => s.key === chapter.stage)!.title)}
          </span>
          <span>
            {data.evidence.completions}/{chapter.plan.target}
            <LocaleText text={" linked actions"} />
          </span>
          <span>
            {data.evidence.steadyDays}
            <LocaleText text="/7 steady days" />
          </span>
        </div>
        <progress
          className="journey-progress mt-3"
          value={Math.min(data.evidence.completions, chapter.plan.target)}
          max={chapter.plan.target}
          aria-label={tx("Chapter action target")}
        />
      </section>
      <details className="p-journey-milestones">
        <summary>{tx("Milestones")}</summary>
        <JourneyMilestones
          chapter={chapter}
          completions={data.evidence.completions}
        />
      </details>
      <nav
        ref={cycle}
        data-no-swipe
        aria-label={tx("Development cycle")}
        className="journey-cycle"
      >
        {JOURNEY_STAGES.map((s, i) => (
          <button
            key={s.key}
            type="button"
            aria-current={s.key === view ? "step" : undefined}
            onClick={() => setView(s.key)}
            className={
              view === s.key ? "journey-step selected" : "journey-step"
            }
          >
            <span>{String(i + 1).padStart(2, "0")}</span>
            {tx(s.title)}
            {s.key === chapter.stage && (
              <span className="sr-only">
                <LocaleText text={"Current chapter stage"} />
              </span>
            )}
          </button>
        ))}
      </nav>
      {error && (
        <p role="alert" className="card border-red-400/40 p-4 text-sm">
          {tx(error)}
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form
          className="card journey-panel"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void send({ action: "save", plan, version: data.version });
          }}
        >
          <div>
            <p className="eyebrow">
              <LocaleText text={"YOUR DEVELOPMENT CYCLE"} />
            </p>
            <h2 className="mt-2 text-xl font-semibold">
              {<LocaleText text={stage.title} />}
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              {<LocaleText text={stage.hint} />}
            </p>
          </div>
          {view === "inspiration" && (
            <>
              {text(
                "title",
                "Chapter name",
                "A stronger, more present version of me",
                120,
              )}
              {plan.inspirations.map((item, index) => (
                <fieldset key={index} className="journey-inspiration">
                  <legend className="meta">
                    <LocaleText text={"Inspiration "} />
                    {index + 1}
                  </legend>
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt={item.roleModel || "Saved inspiration"}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="journey-image"
                    />
                  )}
                  {(["quote", "roleModel", "imageUrl"] as const).map((key) => (
                    <label key={key} className="journey-field">
                      {tx(
                        {
                          quote: "Words to return to",
                          roleModel: "Role model",
                          imageUrl: "Image URL (HTTPS)",
                        }[key],
                      )}
                      <input
                        disabled={locked || busy}
                        type={key === "imageUrl" ? "url" : "text"}
                        value={item[key]}
                        maxLength={
                          key === "imageUrl"
                            ? 2000
                            : key === "quote"
                              ? 1000
                              : 160
                        }
                        onChange={(e) =>
                          update(
                            "inspirations",
                            plan.inspirations.map((v, j) =>
                              j === index ? { ...v, [key]: e.target.value } : v,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                  {!locked && (
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        update(
                          "inspirations",
                          plan.inspirations.filter((_, j) => j !== index),
                        )
                      }
                    >
                      <LocaleText text={"Remove"} />
                    </button>
                  )}
                </fieldset>
              ))}
              {!locked && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy || plan.inspirations.length >= 12}
                  onClick={() =>
                    update("inspirations", [
                      ...plan.inspirations,
                      { quote: "", roleModel: "", imageUrl: "" },
                    ])
                  }
                >
                  <Bookmark size={15} />
                  <LocaleText text={" Save an inspiration"} />
                </button>
              )}
            </>
          )}
          {view === "aspiration" && (
            <>
              {text(
                "identity",
                "I am becoming…",
                "Someone who follows through and makes time to learn",
                500,
              )}
              <fieldset>
                <legend className="journey-field">
                  <LocaleText text={"Traits to practise (up to three)"} />
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TRAITS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      aria-pressed={plan.traits.includes(t.key)}
                      disabled={
                        locked ||
                        busy ||
                        (!plan.traits.includes(t.key) &&
                          plan.traits.length >= 3)
                      }
                      className={`btn ${plan.traits.includes(t.key) ? "btn-primary" : ""}`}
                      onClick={() =>
                        update(
                          "traits",
                          plan.traits.includes(t.key)
                            ? plan.traits.filter((k) => k !== t.key)
                            : [...plan.traits, t.key],
                        )
                      }
                    >
                      {tx(t.short)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="journey-field">
                <LocaleText
                  text={"Goal: completed actions linked to these traits"}
                />
                <input
                  type="number"
                  min={1}
                  max={1000}
                  required
                  value={plan.target}
                  disabled={locked || busy}
                  onChange={(e) => update("target", Number(e.target.value))}
                />
              </label>
              <p className="text-xs text-zinc-500">
                <LocaleText
                  text={
                    "Only task/habit completions since this chapter began count. The target measures practice; you decide whether it achieved your intended outcome in the review."
                  }
                />
              </p>
            </>
          )}
          {view === "motivation" && (
            <>
              {text(
                "why",
                "Why I started",
                "This matters to me because…",
                1000,
              )}
              {text(
                "nextStep",
                "The next small step",
                "Open the book and read one page",
                300,
              )}
              <Link href="/tasks" className="btn">
                <LocaleText text={"Plan the step "} />
                <ArrowRight size={14} />
              </Link>
            </>
          )}
          {view === "discipline" && (
            <>
              <p className="text-sm text-zinc-300">
                {plan.nextStep ||
                  "Choose one small action. Keep today's promise manageable."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link href="/" className="btn btn-primary">
                  <LocaleText text={"Open today"} />
                </Link>
                <Link href="/habits" className="btn">
                  <LocaleText text={"Habit schedule"} />
                </Link>
                <Link href="/tasks" className="btn">
                  <LocaleText text={"Tasks & focus"} />
                </Link>
              </div>
              <p className="text-xs text-zinc-500">
                <LocaleText
                  text={
                    "Link your tasks and habits to this chapter's traits. Completions become evidence here automatically."
                  }
                />
              </p>
            </>
          )}
          {view === "resilience" && (
            <>
              {text(
                "minimum",
                "My return action",
                "Choose the action you will return to",
                300,
              )}
              <label className="journey-field">
                <LocaleText text={"When I will return"} />
                <input
                  type="datetime-local"
                  disabled={locked || busy}
                  value={plan.returnAt ? toLocalInput(plan.returnAt) : ""}
                  onInput={(e) =>
                    update(
                      "returnAt",
                      e.currentTarget.value
                        ? new Date(e.currentTarget.value).toISOString()
                        : null,
                    )
                  }
                />
              </label>
              <p className="text-xs text-zinc-500">
                <LocaleText
                  text={
                    "This is a saved return plan, not a scheduled notification. Complete a task or habit on Today to record your return."
                  }
                />
              </p>
              {chapter.stage === "resilience" && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || dirty}
                  onClick={() => command("resume")}
                >
                  <LocaleText text={"Commit to returning "} />
                  <ArrowRight size={14} />
                </button>
              )}
            </>
          )}
          {view === "persistence" && (
            <>
              <p className="text-sm">
                {data.evidence.completions}
                <LocaleText text={" completed actions."} />{" "}
                {data.evidence.returns.filter((r) => r.completed).length}{" "}
                <LocaleText text={"completed returns \u00B7 "} />
                {chapter.returns.length}
                <LocaleText text={" return commitments."} />
              </p>
              <p className="text-xs text-zinc-400">
                <LocaleText
                  text={
                    "A commitment becomes a completed return only when you take action. Your evidence below shows what actually happened."
                  }
                />
              </p>
              <Link href="/streaks" className="btn">
                <LocaleText text={"View history & streaks"} />
              </Link>
              {data.evidence.returns.map((r, i) => (
                <p key={r.plannedAt} className="text-xs text-zinc-500">
                  <LocaleText text={"Return "} />
                  {i + 1} ·{" "}
                  {new Date(r.plannedAt).toLocaleDateString(localeTag)} ·{" "}
                  {r.completed ? tx("Action recorded") : tx("Awaiting action")}
                </p>
              ))}
            </>
          )}
          {view === "acceleration" && (
            <>
              {text(
                "challenge",
                "One small increase",
                "Add five minutes to two reading sessions this week",
                300,
              )}
              <p className="text-sm text-zinc-400">
                {data.evidence.steadyDays}
                <LocaleText
                  text={
                    " active days in the last fourteen. Acceleration opens at seven. Stay at your current pace whenever that serves you better."
                  }
                />
              </p>
              <Link href="/habits" className="btn">
                <LocaleText text={"Adjust a habit deliberately"} />
              </Link>
            </>
          )}
          {view === "achievement" && (
            <>
              {locked ? (
                <>
                  <div className="journey-badge">
                    <Trophy size={28} />
                    <span>
                      <LocaleText text={"Chapter "} />
                      {chapter.number}
                      <LocaleText text={" \u00B7 Achieved"} />
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-zinc-300">
                    {chapter.review}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    className="btn btn-primary"
                    onClick={() => command("next")}
                  >
                    <LocaleText
                      text={"Find inspiration for the next chapter"}
                    />{" "}
                    <ArrowRight size={14} />
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm text-zinc-400">
                    <LocaleText text={"Reach "} />
                    {chapter.plan.target}
                    <LocaleText
                      text={
                        " linked actions, then reflect on what changed. Your badge marks this reviewed chapter."
                      }
                    />
                  </p>
                  <label className="journey-field">
                    <LocaleText
                      text={"What changed? What will I carry forward?"}
                    />
                    <textarea
                      rows={4}
                      maxLength={2000}
                      value={review}
                      onChange={(e) => setReview(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={
                      busy ||
                      dirty ||
                      review.trim().length < 10 ||
                      data.evidence.completions < chapter.plan.target
                    }
                    onClick={() =>
                      void send({
                        action: "achieve",
                        version: data.version,
                        review,
                      })
                    }
                  >
                    <Trophy size={16} />
                    <LocaleText text={" Complete & celebrate chapter"} />
                  </button>
                </>
              )}
            </>
          )}
          {!locked && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <button type="submit" className="btn" disabled={busy || !dirty}>
                <Check size={14} />
                {busy ? tx("Saving…") : tx("Save changes")}
              </button>
              {[
                "inspiration",
                "aspiration",
                "motivation",
                "discipline",
                "persistence",
              ].includes(chapter.stage) && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || dirty}
                  onClick={() => command("advance")}
                >
                  <LocaleText text={"Continue from"} />{" "}
                  {tx(
                    JOURNEY_STAGES.find((s) => s.key === chapter.stage)!.title,
                  )}{" "}
                  <ArrowRight size={14} />
                </button>
              )}
              {chapter.stage !== "resilience" && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy || dirty}
                  onClick={() => command("recover")}
                >
                  <RotateCcw size={14} />
                  <LocaleText text={" I need a reset"} />
                </button>
              )}
              {dirty && (
                <p className="text-xs text-zinc-400">
                  <LocaleText text={"Save your changes before continuing."} />
                </p>
              )}
            </div>
          )}
        </form>
        <aside className="flex flex-col gap-4">
          <section className="card journey-panel">
            <h2 className="eyebrow">
              <LocaleText text={"Evidence of becoming"} />
            </h2>
            <p className="text-xs text-zinc-400">
              <LocaleText
                text={
                  "Recorded completions, not aspirational scores. Latest 30 shown."
                }
              />
            </p>
            {data.evidence.recent.length ? (
              <ul className="divide-y divide-line">
                {data.evidence.recent.map((item) => (
                  <li key={item.id} className="py-3">
                    <p className="text-sm text-zinc-200">{item.title}</p>
                    <p className="mt-1 text-xs text-zinc-500">
                      {item.date} ·{" "}
                      {item.traits
                        .map((k) => TRAITS.find((t) => t.key === k)?.short ?? k)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-zinc-400">
                <LocaleText
                  text={
                    "Select traits in Aspiration, link them to a task or habit, then complete an action to begin your evidence."
                  }
                />
              </p>
            )}
            <Link href="/traits" className="text-sm text-accent">
              <LocaleText text={"Explore trait growth \u2192"} />
            </Link>
          </section>
          {data.document.history.length > 0 && (
            <section className="card journey-panel">
              <h2 className="eyebrow">
                <LocaleText text={"Chapters carried forward"} />
              </h2>
              {[...data.document.history].reverse().map((c) => (
                <details key={c.number}>
                  <summary className="cursor-pointer text-sm">
                    {c.number}. {c.plan.title}
                    <LocaleText text={" \u00B7 Achieved"} />
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap text-xs text-zinc-400">
                    {c.review}
                  </p>
                </details>
              ))}
            </section>
          )}
          <p className="px-2 text-xs leading-relaxed text-zinc-500">
            <LocaleText
              text={
                "This is a cycle, not a ladder. Return to recovery when life changes. Achievement opens space for new inspiration."
              }
            />
          </p>
        </aside>
      </div>
    </AppShell>
  );
}
function toLocalInput(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
