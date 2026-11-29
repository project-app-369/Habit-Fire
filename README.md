# Habit Fire

> **Completion-first habit & task engine with a dark-forge RPG/pixel-art gamification loop.**

Every habit or task you complete feeds your flame: you earn XP and Sparks, your daily Flame Stage grows from Cold Ash to a blue Inferno, quests and a weekly boss track your progress, and Sparks buy flame skins and streak shields.

## Monorepo structure

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js 15 (App Router) web app + PWA **and the JSON API** used by every client (`@habit-fire/web`) |
| `apps/mobile` | Expo / React Native app for iOS & Android, talks to the web API (`@habit-fire/mobile`) |
| `packages/core` | Pure game rules shared by all clients: XP/level math, Flame stages, combo, streak & shield settlement, quests, shop catalog, achievements, Zod schemas, logical-date helpers (`@habit-fire/core`) |
| `packages/db` | Drizzle ORM schema, SQL migrations and the server-side services (auth, completions, day rollover, quests, shop, profile) (`@habit-fire/db`) |
| `packages/motion` | Remotion compositions for celebrations, the sign-in loop and promo clips; played in the web app with `@remotion/player` (`@habit-fire/motion`) |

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
- `.stat-value` for every big number (pixel display face).
- `.meter` + `.bar-fill meter-fill` for progress bars (`.meter-boss` for the weekly boss).
- `.tier` for difficulty chips, `.icon-btn` for icon-only row actions, `.card-active` for the selected, equipped or running card.
- `EmptyState` (components/ui/EmptyState.tsx) for every empty list.
- Colours: CSS tokens in `:root`; literal values for SVG or inline styles come from `lib/palette.ts` (one `HEAT` ramp for every calendar grid).
- Mobile mirrors the same tokens in apps/mobile/lib/theme.ts (`colors`, `radius`, `type`).

## Motion (Remotion)

`packages/motion` holds the Remotion compositions: `LevelUp`, `BossDefeated`, `PerfectDay`, `StreakMilestone` (in-app celebrations), `ForgeLoop` (sign-in hero) and `Promo` (12 s square clip).

- In the web app they play with `@remotion/player`, loaded on demand, so pages do not ship Remotion until something is celebrated. Reduce motion shows a toast instead.
- Preview and edit: `pnpm --filter @habit-fire/motion studio`.
- Render: `pnpm --filter @habit-fire/motion render:promo` (MP4) or `render:stills`. Set `REMOTION_BROWSER` to a local Chromium if Remotion cannot download its own.
- The Remotion agent skills are installed in `.claude/skills` (from remotion-dev/skills, pinned in skills-lock.json).
- Licence: Remotion is free for individuals and companies of up to 3 people; larger teams need a company licence (https://www.remotion.dev/license).

## How the game works

| Mechanic | Rule | Code |
| --- | --- | --- |
| XP & Sparks | Spark 10 XP / Ember 25 / Flame 50 / Inferno 100, multiplied by stage, combo and stoke. Level n needs n × 100 more XP | `packages/core/src/flame.ts` |
| Flame Stage | Today's completion ratio: Cold Ash (0) → Spark → Ember (≥40%, x1.1) → Blaze (≥70%, x1.25) → Inferno (100%, x1.5) | `flame.ts` |
| Combo | 3rd–4th completion within 60 min x1.25, 5th+ x1.5 | `flame.ts` |
| Stoke | Do the small version of a habit: half reward, streak still counts | `completions.ts` |
| Logical day | A day starts at the user's reset hour (default 04:00) in their timezone | `core/src/date.ts` |
| Streak & shields | Any completion keeps the streak. A missed day with something due burns a shield, otherwise the streak resets. Days with nothing due are rest days. A free shield every 7 streak days, max 3 | `core/src/streak.ts`, `db/src/services/day.ts` |
| Quests | 3 daily quests sized to the day, plus a weekly boss (~70% of the week's planned items) | `core/src/quests.ts` |
| Shop | Flame skins, streak shields, soundscapes, bought with Sparks | `core/src/catalog.ts` |
| Achievements | 12 milestones (streaks, levels, task counts, perfect days…) that pay Sparks | `catalog.ts` |
| Task hygiene | Scheduled tasks move into Today on their date; tasks untouched 14 days are extinguished (can be rekindled) | `day.ts` |

All rewards are computed on the server inside one transaction per completion, with an idempotency key, so double taps and retries never double-count.

Days are settled lazily: the first request of a new day replays any finished days (streak, shields, heatmap), so no cron job is needed.

## API

All endpoints are under `/api`, return JSON, and accept either the `hf_session` cookie (web) or `Authorization: Bearer <token>` (mobile).

| Method & path | Purpose |
| --- | --- |
| `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /me` | Accounts and sessions |
| `GET /state` | Everything for the Today screen: flame, profile, queue, quests |
| `GET /profile` | Level, attributes, stats, achievements, 84-day heatmap |
| `PATCH /settings` | Name, timezone, day reset hour, minimalist mode |
| `GET/POST /habits`, `PATCH/DELETE /habits/:id`, `POST /habits/:id/progress` | Habits, counter/duration progress |
| `GET/POST /tasks`, `PATCH/DELETE /tasks/:id`, `POST /tasks/:id/rekindle` | Tasks |
| `GET/POST /projects`, `DELETE /projects/:id` | Projects |
| `POST /completions`, `DELETE /completions` | Complete or undo (today only) |
| `GET /shop`, `POST /shop/purchase`, `POST /shop/equip` | Shop |

## Deploying

See [DEPLOY.md](./DEPLOY.md).
