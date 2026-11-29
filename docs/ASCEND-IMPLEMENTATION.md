# ASCEND folder split and concept implementation

## Scope and decisions

Requested: separate the Codex version into its own folder and implement the supplied ASCEND concept. Branch: `codex/growth-journey`. The preceding application remains in `apps/web`; the new independent Next.js workspace package is `apps/codex` (`@habit-fire/codex`). Core rules, database services and milestone compositions remain shared.

The new app defaults to port **3002** because existing web dev servers occupy 3000 and 3001. Existing servers were preserved. The local `.env.local` was copied to the new app and remains ignored. No production deployment or new external service was introduced.

## Changes

- Own package, configuration, routes, API adapters, public assets, fonts and PWA manifest. Root `dev:codex`/`build:codex` scripts and lockfile workspace entry make it independently runnable.
- ASCEND branding and a violet concept skin isolated to `apps/codex/src/app/ascend.css`: plum surfaces, lavender borders, restrained light, serif headings, pill controls and gradient XP/primary actions.
- Custom faceted SVG crystal and generated mountain/portrait artwork. Optimized WebP artwork totals 74,898 bytes. Exact prompts and asset metadata are retained with the assets.
- Today crystal/level card and welcome scene use the real account name, XP, streak and daily queue. Focus entry selects an actual pending action. A minimal layout toggle no longer changes the account setting shared with the old app.
- Tasks gains a working focus quest driven by the open-task list and existing FocusProvider. Existing active timers retain priority; pause/resume operates on that timer. No demonstration task is fabricated.
- Habits gains real four-week active-day totals, seven recent dates with completion marks, a 28-day history and check-in link. These are activity counts, not a claim that all activity belongs to a single reading streak.
- Traits gains a cosmetic avatar, actual earned level and activity-derived build, retaining all eight existing traits, radar, XP and action evidence. Empty profiles display honest empty radar values.
- Journey gains landscape styling and real identity/action/achievement milestone cards, retaining the eight-stage cycle, recovery and reviewed chapter loop.
- Concept navigation: five mobile items and consistent desktop sidebar. Profile/settings and detailed streaks remain reachable outside the five main destinations.
- Separate `ascend_session` cookie, namespaced browser state and app-scoped service-worker cache cleanup prevent session/cache collisions. Accounts and data remain shared when both apps use the same database.

## Validation and practical limits

The production build passed, including the new visual components and API routes. Codex TypeScript checks passed. Browser checks passed demo login, desktop crystal/landscape rendering, task focus panel, avatar/radar, mobile habit history (28 actual cells), chapter milestones, five-item navigation, loaded images and no horizontal overflow at the tested narrow viewport. Temporary viewport overrides were reset. Existing data was used; no sample goal, XP or task completion was injected for screenshots.

Final workspace checks passed across all six packages (eight tasks), all 80 core/database tests passed, and the final Codex production build passed. HTTP session-isolation smoke checks returned 200 for each app's own session and 401 when the other app's cookie was supplied; the temporary smoke-test sessions were logged out. Git publication is recorded in the delivery. The native app and production hosting are unchanged. Some retained editors and development-cycle labels remain English; the concept branding, new primary copy and navigation are Vietnamese/mixed as shown. The implementation is a functional responsive interpretation of the concept, not a static five-phone mockup.

## Maintenance pointers

Entry points: `apps/codex/src/components/ascend`, `apps/codex/src/app/ascend.css`, `apps/codex/src/components/AppShell.tsx`, `apps/codex/src/app/journey/page.tsx`. Asset provenance: `apps/codex/public/ascend/ASSETS.md`. Running instructions: `apps/codex/README.md`. Shared behavioral design: `docs/CODEX-EDITION.md`.
