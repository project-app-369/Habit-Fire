# Habit Fire concept: personal traits

This document audits the original RPG concept and describes the trait-based model that replaces it.

## 1. Audit of the RPG concept

The first version wrapped a habit and task tracker in a fantasy RPG: a flame companion ("Cinder"), four heroes, journey maps with regions, weekly bosses, flame skins, and an ember/forge visual theme with glows. The tracker underneath was solid (logical days, streaks with shields, idempotent completions, quests, focus timer). The game layer on top of it did not fit the tracker well.

| Problem | Why it did not work |
| --- | --- |
| **The reward was about a character, not the user.** | XP raised the level of a fictional hero. Finishing "Read 20 pages" made a sword-wielding character stronger, which says nothing about the person who read. People track habits to change themselves, so the reward should describe them. |
| **Attributes were too coarse and too fantastical.** | Four attributes (vitality, focus, craft, mind) were named for a game. "Call a friend" or "Meditate" had no honest home, so most items were tagged "focus" by default and the radar was meaningless. |
| **Each item could only train one thing.** | A run builds fitness *and* energy; a hard conversation builds charisma *and* resilience. A single attribute tag forced a wrong choice. |
| **Bosses and maps added work without meaning.** | The weekly boss was "complete 70% of the week" with a monster on it. Maps and regions were decoration keyed to level, and hero art had to be produced for every new idea. They raised asset cost (3D renders, sprites) without adding a decision. |
| **Levels never pushed for consistency.** | Level was pure XP. One heroic weekend counted the same as eight steady weeks, which teaches the wrong habit. |
| **Looking back was impossible.** | There was no way to see whether a part of your life was improving or fading month over month. The data existed in the completion log but no screen asked the question. |
| **The theme was loud.** | Ember gradients, glows, flickering flames and fire-named everything (sparks, stoke, inferno, rekindle) dominated the UI and made the app feel like a game you had to play, not a tool you use daily. |

What was kept: the logical-day engine, daily streak with shields and rest days, effort-based XP with day and momentum multipliers, the minimum-version fallback (was "stoke"), quests, the focus timer, idempotent server-side rewards, and the no-cron lazy day settlement.

## 2. The new model

The app is now built around **personal traits**: real qualities a person wants to grow. Every habit and task says which traits it trains, completions add XP to those traits, and each trait has its own level, evolution tier, weekly streak, rewards and badges.

### Traits

| Trait | Short | Examples |
| --- | --- | --- |
| Physical fitness | Fitness | Workouts, walks, stretching, sport |
| Mental energy | Energy | Sleep, rest, breaks, hydration |
| Intellect | Intellect | Problem solving, puzzles, analysis, maths |
| Psychological resilience | Resilience | Journaling, meditation, hard things done anyway |
| Focus | Focus | Deep work, pomodoros, single-tasking |
| Knowledge | Knowledge | Reading, courses, study, language practice |
| Charisma | Charisma | Calls, meeting people, speaking, writing to others |
| Creativity | Creativity | Drawing, writing, music, side projects |

Each trait has its own colour and line icon. The list lives in `packages/core/src/traits.ts`.

### XP

1. A completion earns base XP from its **effort**: Easy 10, Medium 25, Hard 50, Intense 100.
2. The **day rhythm** multiplies it: Started x1, Steady (40%+) x1.1, Strong (70%+) x1.25, Complete day (100%) x1.5.
3. **Momentum** (several completions within 60 minutes) multiplies by x1.25 or x1.5.
4. The **minimum version** of a habit pays half and keeps the streak.
5. The result goes to the overall personal level, and is **split across the item's traits**: one trait gets 100%, two get 70% each, three get 55% each. Training several things at once is worth a little more in total, without being a loophole.

### Trait levels

Trait level n needs 40 + 20 × (n − 1) XP: level 2 at 40 XP, level 3 at 100, level 10 at 1,080. Each new trait level pays 4 + 2 × level coins, once (undo and redo cannot farm it).

### Evolution tiers and gates

XP alone cannot make a trait advanced. Each trait evolves through six tiers, and each tier has a gate:

| Tier | Min level | Active days in last 28 | Steady weeks in a row | Reward |
| --- | --- | --- | --- | --- |
| Novice | 1 | 0 | 0 | |
| Developing | 3 | 6 | 1 | 40 coins + badge |
| Proficient | 6 | 10 | 2 | 80 coins + badge |
| Advanced | 10 | 14 | 4 | 150 coins + badge |
| Expert | 15 | 18 | 8 | 250 coins + badge |
| Master | 22 | 20 | 12 | 400 coins + badge |

A **steady week** has at least two active days on that trait. When XP would take a trait past its next gate level but the consistency parts are not met, the visible level is held at the gate and the extra XP is **banked**, never lost. As soon as the gate is met, the level catches up and the trait evolves. Tiers never go down.

### Streaks

* **Daily streak**: any completion keeps it. Shields cover a missed day; a free shield every 7 streak days, max 3. Days with nothing due are rest days.
* **Weekly and monthly streaks** on the Streaks screen.
* **Trait streaks**: per trait, weeks in a row with two or more active days. These feed the evolution gates.

### Rewards and badges

Coins come from completions, new trait levels, evolutions, quests and badges. They buy background patterns, streak shields and focus soundscapes. Badges are global milestones (first step, streaks, levels, task and habit counts, complete days, quests, and "well-rounded" for developing 3 or 6 traits) plus one evolution badge per trait and tier.

### Quests

Three daily quests sized to the day (for example "Get going", "Train Fitness: complete 2 Fitness items", "Keep the routine: complete 2 habits") and a **weekly challenge** that targets the trait with the least recent XP among those you have planned at least twice. It nudges balance instead of fighting a monster.

### Insights: recent months and trend

The Traits screen answers "which parts of me are growing?":

* **Radar** of all eight traits: the filled shape is XP in the last 30 days, the dashed outline is the 30 days before. A second view shows levels.
* **Month by month**: XP per month for the last six months, with the current month's projected total drawn as a dashed extension so a half-finished month is not read as a drop.
* **Trend** per trait and overall: Rising, Easing, Steady, New or Quiet, comparing the last 30 days with the previous 30. A change counts only if it is at least 15% and at least 15 XP, so a quiet week does not flip the arrow.
* Gate requirements, weekly streak and the habits and tasks that train each trait.

### A background that follows the user

The app background is tinted by the user's traits. Up to three trait colours are blended from a 60-day weighted XP mix (recent days weigh most, decaying linearly) plus about 20% from lifetime XP, so colours drift slowly rather than jumping after each completion. Intensity rises while the user is trending up and softens when they ease off. The colours are CSS custom properties registered with `@property`, so changes animate over several seconds. The accent colour (buttons, active states) is the strongest trait's colour. Background patterns from the Rewards screen are drawn on top.

Code: `computeAppearance` in `packages/core/src/insights.ts`, `components/Appearance.tsx` in the web app.

### Visual language

* Flat line icons on a 24 px grid, 1.75 stroke, round caps; one per trait plus badge glyphs.
* Evolution emblems: the frame gains sides and points with each tier (disc, diamond, hexagon, octagon, eight-point star, twelve-point rosette).
* Quiet SVG decoration (orbit rings, profile silhouette, tileable patterns). No glow, no fire.
* All art is generated from `packages/core/src/art.ts` and shared by the web app, Remotion celebrations and the asset build (`pnpm assets:build` writes `assets/svg` and `assets/preview.html`).

## 3. The growth loop

Consistency and discipline can be dull, so the app also needs moments of reward. Habit Fire frames progress as a loop that repeats once per chapter:

**Inspiration → Aspiration → Motivation → Discipline → Resilience → Persistence → Acceleration → Goal achieved → (next chapter)**

| Stage | In the app |
| --- | --- |
| Inspiration | The inspiration wall on Journey: quotes, image links and role models. One rotates onto Today each day. |
| Aspiration | A chapter: "I am becoming…", 1–3 focus traits, one measurable goal (trait level, evolution tier or completions) and an optional deadline. |
| Motivation | Today's loop card repeats why the chapter matters and offers one small next step, picked from open items that train a focus trait, lightest first. |
| Discipline | Tasks, habit schedule and focus sessions, unchanged. |
| Resilience | After 3+ quiet days or a broken streak, Today shows a comeback card: do the minimum version now, or plan the return for tomorrow. |
| Persistence | Journey shows what has added up: active days, completions, best streak, comebacks, minimum days, chapters and 12 weeks of active days. Each trait on Traits lists its evidence: actions, active days, returns after a week away, and the latest actions by name. |
| Acceleration | A habit done in full on 80% of due days for three weeks gets a one-tap level-up (target about +25%, or one effort step up). |
| Goal achieved | The chapter clip plays, a short review closes it (what went well, what was hard, what carries over), 150 coins and chapter badges are paid, and trait levels at the start and end are kept. |

The stage is derived from today's data in a fixed order (goal met, no chapter, slip, day not started, items left, level-up ready, long streak), so it is always current and never needs a job to update it. A slip anywhere sends the user to Resilience, not back to the start.

### Calm days, bright milestones

Daily actions stay quiet: a tick, a small XP line and a light haptic. A trait level or a complete day is a short toast. Full Remotion clips with light and motion are kept for milestones: a trait evolving, a new personal level, a chapter completed, the 1st and 7th complete day, streak milestones (3, 7, 14, 30, 50, 100 and on) and a comeback.

Code: `packages/core/src/loop.ts` (rules), `packages/db/src/services/journey.ts` (data), `apps/web/src/app/journey`, `components/loop`, migration `0004_growth_loop.sql`.

### Terminology map

| Old | New |
| --- | --- |
| Flame stage (Cold Ash → Inferno) | Day rhythm (Not started → Complete day) |
| Difficulty tier (spark, ember, flame, inferno) | Effort (easy, medium, hard, intense) |
| Attribute (vitality, focus, craft, mind) | Traits (up to three per item) |
| Combo | Momentum |
| Stoke | Minimum version |
| Sparks | Coins |
| Achievements | Badges |
| Weekly boss | Weekly challenge |
| Flame skins | Background patterns |
| Extinguished / rekindle | Expired / restore |

Migration `packages/db/drizzle/0003_personal_traits.sql` converts existing data: vitality → Fitness, focus → Focus, craft → Creativity, mind → Knowledge; difficulty tiers map to effort in order; attribute XP becomes trait XP.
