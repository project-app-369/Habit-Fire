# Habit Fire

> **A habit and task tracker that grows your personal traits.**

Link each habit or task to the traits it builds (Fitness, Energy, Intellect, Resilience, Focus, Knowledge, Charisma, Creativity). Every completion adds XP to those traits. Traits level up, evolve through six tiers behind consistency gates, keep weekly streaks and earn badges. The Traits screen compares each trait over recent months and shows its trend, and the app background slowly takes on the colours of the traits you are building.

Read [docs/CONCEPT.md](./docs/CONCEPT.md) for the audit of the old RPG concept and the full model.

## Monorepo structure

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js 15 (App Router) web app + PWA **and the JSON API** used by every client (`@habit-fire/web`) |
| `apps/mobile` | Expo / React Native app for iOS & Android, talks to the web API (`@habit-fire/mobile`) |
| `packages/core` | Pure rules shared by all clients: traits, trait levels and evolution gates, XP and day rhythm, momentum, streak and shield settlement, insights and trends, background appearance, quests, rewards catalog, badges, generated SVG art, Zod schemas, logical-date helpers (`@habit-fire/core`) |
| `packages/db` | Drizzle ORM schema, SQL migrations and the server-side services (auth, completions, trait progression, day rollover, quests, shop, profile, trait insights) (`@habit-fire/db`) |
| `packages/motion` | Remotion compositions for celebrations (level, trait level, evolution, complete day, streak) and a promo clip; played in the web app with `@remotion/player` (`@habit-fire/motion`) |
| `assets` | `pnpm assets:build` writes the generated SVG icons, tier emblems, badges and patterns to `assets/svg`, with a preview sheet |

## Quick start (local)

Requirements: Node 20+, pnpm 9, Docker (for PostgreSQL).

```bash
# 1. Start PostgreSQL (also creates the habit_fire_test database for tests)
docker compose up -d

# 2. Environment
cp .env.example .env
cp .env.example apps/web/.env.local      # Next.js reads env from its own folder

# 3. Install, migrate, seed a demo account
pnpm install
pnpm db:migrate
pnpm db:seed                              # demo@habitfire.dev / habitfire

# 4. Run the web app → http://localhost:3000
pnpm --filter @habit-fire/web dev
```

If your Postgres volume already existed before this change, create the test database once:
`docker exec -it habit-fire-postgres createdb -U habitfire habit_fire_test`

### Mobile app

```bash
cd apps/mobile
echo "EXPO_PUBLIC_API_URL=http://<your-computer-LAN-IP>:3000" > .env
pnpm dev            # scan the QR code with Expo Go
```

The phone must reach the web server, so use your computer's LAN IP (not `localhost`) and run the web app with `pnpm --filter @habit-fire/web dev -H 0.0.0.0`.

## Checks

```bash
pnpm typecheck      # all packages
pnpm test           # core unit tests + database integration tests (needs Postgres)
pnpm build          # run after typecheck, not at the same time (both write apps/web/.next)
```

CI (`.github/workflows/ci.yml`) runs the same three steps against a Postgres service on every push and pull request.

## Design system

Every tab uses the same few recipes (apps/web/src/app/globals.css, "Design system" block):

- `.eyebrow` for section and group headings, `.meta` for the small line under an item title.
- `.stat-value` for every big number (Sora display face).
- `.meter` + `.bar-fill meter-fill` for progress bars; set `--meter-color` to tint one with a trait colour.
- `.tier` for effort chips, `.trait-chip` / `TraitChips` for trait marks, `TraitPicker` to choose traits, `.icon-btn` for icon-only row actions, `.card-active` for the selected, equipped or running card.
- `EmptyState` (components/ui/EmptyState.tsx) for every empty list.
- Colours: CSS tokens in `:root`. `--accent` and `--trait-a/b/c` are set at runtime from the user's traits (`components/Appearance.tsx`) and animate through `@property`. Literal values for SVG or inline styles come from `lib/palette.ts` (one `HEAT` ramp for every calendar grid).
- Art: `components/art` (trait icons, tier emblems, decoration), all drawn from `packages/core/src/art.ts`. No glow effects.
- Mobile mirrors the same tokens in apps/mobile/lib/theme.ts (`colors`, `radius`, `type`).

## Motion (Remotion)

`packages/motion` holds the Remotion compositions: `LevelUp`, `TraitLevelUp`, `Evolution`, `PerfectDay`, `StreakMilestone`, `ChapterComplete`, `Comeback` (in-app celebrations, played only at milestones) and `Promo` (a square clip of a trait radar growing). They use the same trait icons and tier emblems as the app.

- In the web app they play with `@remotion/player`, loaded on demand, so pages do not ship Remotion until something is celebrated. Reduce motion shows a toast instead.
- Preview and edit: `pnpm --filter @habit-fire/motion studio`.
- Render: `pnpm --filter @habit-fire/motion render:promo` (MP4) or `render:stills`. Set `REMOTION_BROWSER` to a local Chromium if Remotion cannot download its own.
- The Remotion agent skills are installed in `.claude/skills` (from remotion-dev/skills, pinned in skills-lock.json).
- Licence: Remotion is free for individuals and companies of up to 3 people; larger teams need a company licence (https://www.remotion.dev/license).

## How it works

| Mechanic | Rule | Code |
| --- | --- | --- |
| XP | Effort sets base XP (Easy 10 / Medium 25 / Hard 50 / Intense 100), multiplied by day rhythm, momentum and the minimum version. Personal level n needs n × 100 more XP | `packages/core/src/rhythm.ts` |
| Traits | Each habit or task trains up to 3 traits. XP is split: 1 trait 100%, 2 traits 70% each, 3 traits 55% each | `core/src/traits.ts` |
| Trait level | Level n needs 40 + 20 × (n − 1) XP. Each new level pays coins once | `traits.ts`, `db/src/services/progression.ts` |
| Evolution | Novice → Developing → Proficient → Advanced → Expert → Master. Each tier needs a minimum level, active days in the last 28 and steady weeks in a row. XP past a closed gate is banked. Tiers never drop | `traits.ts` |
| Day rhythm | Today's completion ratio: Not started → Started → Steady (≥40%, x1.1) → Strong (≥70%, x1.25) → Complete day (100%, x1.5) | `rhythm.ts` |
| Momentum | 3rd–4th completion within 60 min x1.25, 5th+ x1.5 | `rhythm.ts` |
| Minimum version | Do the small version of a habit: half reward, streak still counts | `completions.ts` |
| Logical day | A day starts at the user's reset hour (default 04:00) in their timezone | `core/src/date.ts` |
| Streak & shields | Any completion keeps the streak. A missed day with something due burns a shield, otherwise the streak resets. Days with nothing due are rest days. A free shield every 7 streak days, max 3. Trait streaks count weeks with 2+ active days per trait | `core/src/streak.ts`, `db/src/services/day.ts`, `activity.ts` |
| Quests | 3 daily quests sized to the day, plus a weekly challenge aimed at the trait with the least recent XP | `core/src/quests.ts` |
| Insights | Month-by-month XP per trait (6 months, current month projected), 30-day trend vs the previous 30, radar of all traits | `core/src/insights.ts`, `db/src/services/traits.ts` |
| Background | Blend of up to 3 trait colours from 60-day decayed XP plus lifetime XP; intensity follows the trend | `insights.ts` (`computeAppearance`) |
| Rewards | Background patterns, streak shields and soundscapes, bought with coins | `core/src/catalog.ts` |
| Badges | 18 milestones (including chapters and comebacks) plus one evolution badge per trait and tier | `catalog.ts` |
| Growth loop | Inspiration → Aspiration → Motivation → Discipline → Resilience → Persistence → Acceleration → Goal achieved, then the next chapter. The current stage is derived from today's state, never stored | `core/src/loop.ts`, `db/src/services/journey.ts` |
| Chapters | One active chapter: who you are becoming, 1–3 focus traits, a goal (trait level, evolution tier or completions) and an optional deadline. Reaching it plus a short review pays 150 coins | `loop.ts`, `journey.ts` |
| Slips & comebacks | 3+ days with no completion, or a broken streak, is a slip: Today offers the minimum version or a planned return. The first completion after it counts as a comeback (once per day) | `loop.ts`, `journey.ts`, `completions.ts` |
| Acceleration | A habit done in full on 80%+ of its due days for 21 days gets a level-up offer: measured targets about +25%, binary habits one effort step. Accepting or "not now" waits another 21 days | `loop.ts` |
| Task hygiene | Scheduled tasks move into Today on their date; tasks untouched 14 days expire (and can be restored) | `day.ts` |

All rewards are computed on the server inside one transaction per completion, with an idempotency key, so double taps and retries never double-count.

Days are settled lazily: the first request of a new day replays any finished days (streak, shields, heatmap), so no cron job is needed.

## API

All endpoints are under `/api`, return JSON, and accept either the `hf_session` cookie (web) or `Authorization: Bearer <token>` (mobile).

| Method & path | Purpose |
| --- | --- |
| `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /me` | Accounts and sessions |
| `GET /state` | Everything for the Today screen: day rhythm, profile, trait snapshot, queue, quests |
| `GET /profile` | Level, traits, stats, badges, 84-day day history |
| `GET /traits` | Trait overview: levels, tiers, gates, weekly streaks, 6 months of XP, trends, what trains each trait |
| `GET /appearance` | Background colours, accent, intensity and pattern |
| `PATCH /settings` | Name, timezone, day reset hour, minimalist mode |
| `GET/POST /habits`, `PATCH/DELETE /habits/:id`, `POST /habits/:id/progress` | Habits, counter/duration progress |
| `GET/POST /tasks`, `PATCH/DELETE /tasks/:id`, `POST /tasks/:id/rekindle` | Tasks |
| `GET/POST /projects`, `DELETE /projects/:id` | Projects |
| `POST /completions`, `DELETE /completions` | Complete or undo (today only) |
| `GET /shop`, `POST /shop/purchase`, `POST /shop/equip` | Rewards (coins, patterns) |
| `GET /journey` | Growth loop stage, active and past chapters, inspiration wall, persistence stats |
| `GET/POST /inspirations`, `DELETE /inspirations/:id` | Inspiration wall |
| `POST /chapters`, `PATCH/DELETE /chapters/:id`, `POST /chapters/:id/complete` | Chapters: create, edit, close early, complete with a review |
| `POST/DELETE /habits/:id/level-up` | Accept or postpone an acceleration offer |
| `POST /comeback` | Plan a return to a habit (creates a light scheduled task) |

## Deploying

See [DEPLOY.md](./DEPLOY.md).
