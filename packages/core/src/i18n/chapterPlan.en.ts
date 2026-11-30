/**
 * Text for the prefilled chapters, chapter criteria, the four setup questions and
 * the "your reason" card. Kept in its own file so it merges cleanly; en.ts and
 * vi.ts each add it under `chapterPlan`.
 */

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const chapterPlanEn = {
  chapterN: (n: number) => `Chapter ${n}`,
  goalCriteria: (n: number) => `${n} ${s(n, "criterion", "criteria")}`,
  templates: {
    foundation: {
      title: "Foundation",
      blurb: "Know why you start, then begin with one habit.",
      prompt: "Write down who you are and why you want to change. One habit is enough this week.",
    },
    tiny: {
      title: "Small steps",
      blurb: "Habits so small they take under two minutes.",
      prompt: "Make it too easy to skip: one push-up, one line, one glass of water.",
    },
    system: {
      title: "System and identity",
      blurb: "Give each habit a time, and act as the person you are becoming.",
      prompt: "Every done task is a vote for who you want to be. Give each habit a time of day.",
    },
    deep: {
      title: "Deep work",
      blurb: "Protected focus time on what matters most.",
      prompt: "Show up for the work even when it resists. One pomodoro on your top task first.",
    },
    grit: {
      title: "Grit and coming back",
      blurb: "Missing a day is normal. Coming back fast is the skill.",
      prompt: "Missed a day? Never miss two. Come back within two days and keep going.",
    },
  },
  inspiredBy: (books: string) => `Inspired by ${books}`,
  /** Criterion text with its target. */
  criteria: {
    setup: () => "Write the 4 setup answers",
    habits: (n: number) => `Create ${n} ${s(n, "habit", "habits")}`,
    tiny_habits: (n: number) => `${n} tiny ${s(n, "habit", "habits")} (under 2 min)`,
    active_days: (n: number) => `Check in on ${n} ${s(n, "day", "days")}`,
    streak: (n: number) => `Main habit streak of ${n} ${s(n, "day", "days")}`,
    task_rate: (n: number) => `Complete ${n}% of tasks`,
    priority_rate: (n: number) => `Complete ${n}% of priority tasks`,
    cues: (n: number) => (n >= 100 ? "Set a time of day for every habit" : `Set a time of day for ${n}% of habits`),
    pomodoros: (n: number) => `${n} pomodoro ${s(n, "session", "sessions")}`,
    focus_week: (n: number) => `${n} focus minutes a week`,
    comeback: (n: number) => (n === 1 ? "Miss a beat, come back within 2 days" : `Come back within 2 days, ${n} times`),
    habit_rate: (n: number) => `Do ${n}% of habit days`,
    reflection: () => "Write one look back",
    free: () => "Your own criterion",
  },
  /** Short names for the criterion picker. */
  kindNames: {
    setup: "Setup",
    habits: "Habits",
    tiny_habits: "Tiny habits",
    active_days: "Active days",
    streak: "Streak",
    task_rate: "Task rate",
    priority_rate: "Priority rate",
    cues: "Habit times",
    pomodoros: "Pomodoros",
    focus_week: "Focus min/week",
    comeback: "Comebacks",
    habit_rate: "Habit rate",
    reflection: "Look back",
    free: "Free",
  },
  units: { count: "", days: "d", pct: "%", min: "min" } as Record<string, string>,
  needSample: "Needs at least 3 items",
  questions: {
    selfNow: "Who am I?",
    want: "What do I want?",
    identity: "Who or what do I want to become?",
    why: "Why do I want to change?",
  },
  placeholders: {
    selfNow: "Right now I am…",
    want: "I want…",
    identity: "I am becoming someone who…",
    why: "Because…",
  },
  setupTitle: "Set up the chapter",
  setupHint: "Your own words come back to you on days you drift away.",
  prefilled: "Prefilled",
  writeOwn: "Write my own",
  ownRequired: "From chapter 6, the chapter is yours to define: name it, say what it means, pick how to measure it.",
  definition: "What this chapter means",
  definitionHint: "Who or what you become by the end of it.",
  length: "Length",
  days: (n: number) => `${n} ${s(n, "day", "days")}`,
  criteriaTitle: "Criteria",
  addCriterion: "Add criterion",
  freePlaceholder: "Describe it in your words",
  markDone: "Mark done",
  editCriteria: "Edit criteria",
  doneEditing: "Save criteria",
  reflection: "Look back",
  reflectionPlaceholder: "What changed, what was hard, what you keep",
  saveReflection: "Save",
  saved: "Saved",
  allMet: "Every criterion is met.",
  planNote: "Chapters 1 to 5 are prefilled (about 91 days). Change any criterion, or write your own.",
  reason: {
    title: "Your reason",
    intro: {
      1: (d: number) => `${d} days away. Here is what you wrote:`,
      2: (d: number) => `It has been ${d} days. No rush, start again gently:`,
      3: () => "A week or more has passed. Your words are still here:",
    } as Record<number, (d: number) => string>,
    ok: "I remember",
    oneStep: "One small step",
    notifyTitle: "Your reason",
    notifyBody: (why: string) => (why ? `You wrote: "${why}"` : "Your chapter is waiting. One small step is enough."),
  },
};

export type ChapterPlanMessages = typeof chapterPlanEn;
