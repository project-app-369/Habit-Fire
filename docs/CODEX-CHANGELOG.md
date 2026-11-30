# Codex change record

## Mobile Chapter and emotion reference polish

Fixed an emotion caption/face collision, matched the reference's icon-only semicircle, enlarged Chapter labels and stabilised the reflection sheet during saves. Notes now use 16px input text. See [320px/375px measurements and checks](CHAPTER-CYCLES-DAILY-REFLECTIONS.md#mobile-reference-follow-up).

## Chapter cycles, daily emotion records and shared Remotion feedback

Both versions display a development cycle per chapter and persist daily emotion/satisfaction records with task/habit outcome evidence. Removed the selected circle from Codex 2 navigation and added shared spring feedback plus chapter/save animations. See [behavior, migration and validation](CHAPTER-CYCLES-DAILY-REFLECTIONS.md).

## Icon navigation, separate balances and multi-year habit dots

Codex 2 mobile navigation now uses icons with an outlined, enlarged selected item. Both versions separate coin/XP badges and accept multi-year custom habit histories as dots (up to 3,660 days). See [behavior and validation](ICON-NAV-MULTIYEAR-HABITS.md).

## 320px/375px header and habit follow-up

Fixed mobile reward stacking, Vietnamese heading wrapping and calendar label readability in both versions. Authoritative reward balances now travel with successful mutations and update the header before the item action resolves. Added three regression tests. See [mobile verification details](HEADER-THEME-HABIT-CELLS.md#narrow-mobile-follow-up).

## Header themes, reward balances and compact habit labels

Both versions now offer light/dark switching and live coin/XP balances in the header. Language selection stays in Settings. Month dates and week weekday initials are inside their habit cells, retaining full accessible dates. See [implementation and validation](HEADER-THEME-HABIT-CELLS.md).

## Seven-stage Journey and hidden scrollbar chrome

Changed the Journey to Aspiration → Inspiration → Motivation → Discipline → Perseverance → Recovery → Achievement. New chapters begin at Aspiration; Recovery leads back to Discipline, and achievement keeps the linked-action/review requirements. Both Codex interfaces hide scrollbar chrome while preserving native scrolling. Existing stages are normalized without discarding plans or history. See [logic, compatibility and verification](JOURNEY-SEVEN-STAGES.md).

## Codex 2 full mobile audit and parallel runtimes

Unified clean styling across secondary pages, added Back/skip navigation and retry states, reduced Journey's initial density, and linked Today items directly to their details. Fixed Journey return-date persistence and atomic completion/reward rollback when measured habit progress drops below its goal. Added two regression tests and a launcher for Codex 2 (3002) plus the original (3003). See [audit scope, verification and running instructions](CODEX2-MOBILE-AUDIT.md).

## Codex 2 productivity branch

Created `codex/v2-productivity`: light surfaces, a concise Today workspace, floating mobile navigation, trait-coloured habit calendars and period completion statistics. Monthly grid is the default; week/month rectangles and year dots remain distinct. Removed the duplicate Tasks timer hero and moved syntax help into a disclosure. Added an optional device-local mood sheet. See [implementation and validation](CODEX2-PRODUCTIVITY.md).

## Period-aware rounded streak calendars

Only year history uses circular dots. Week and month calendars use rounded rectangular day buttons with dates inside. Card layouts use wider cells; two-column grids use compact cells and retain the selected period's history. List remains title-only. Layout changes preserve the current week/month/year selection and existing completion data. The shared calendar applies to habit cards, habit details and day history.

Verified all nine period/layout combinations at 390px, plus narrow 320px sizing, with no page overflow. Codex typecheck, 16 tests and production build passed.

## Floating layout controls and flat Pomodoro icons

The habit card/grid/list selector floats above bottom navigation, moves above an active focus dock, and stays fixed through page scrolling via a body portal. Icon buttons retain accessible labels, selected states and 44px touch targets. Pomodoro counts, estimates, wheel units and session runs share a flat TimerReset icon; browser titles and notifications use plain text. Wheel units retain a spoken text label for assistive technology.

Verified card/grid/list switching at 320px and the focus dialog at 390px against local port 3002: no horizontal overflow, selector clear of navigation/timer, and flat SVG icons rendered in the dialog. Workspace typecheck, all 100 tests and the Codex production build passed.

## Fitted week and month streaks

Week streaks now use a seven-day row; month streaks use a fitted calendar with localized weekdays and dates. Dot sizes adapt to full-width cards and narrow two-column grids. Year history retains weekly columns. Shared sizing applies to habit details and day history as well. See [period sizing verification](CODEX-INTERACTION-DESIGN.md#period-sizing-refinement).

## Task rows and isolated focus clock

Extended component-local updates to tasks and focus: stable row identities, memoized rows, per-task mutation locks, ordered autosave, explicit save feedback and a separate countdown context. Corrected task date-input persistence, compact mobile header controls, long focus titles and remaining localized labels. See [task/focus verification and local status](CODEX-TASK-FOCUS-QA.md).

## Calendar dots, reference design and local check-in updates

Added shared year/month/week dot history, horizontally scrolling seven-day habit columns and bottom icon controls for full-width cards, two-column grid and title-only list. Removed minimum-version UI. Check-ins now update the selected habit immediately, reconcile in the background and preserve unrelated card renders. Added quieter surfaces, reduced-motion check feedback and keyboard date navigation. See [implementation, source guidance and verification](CODEX-INTERACTION-DESIGN.md).

## Habit library and unified Today layout

Removed Minimal mode. Added weekly/monthly/custom habit periods, card/grid layouts, compact check-in cards and dedicated details with Back navigation. Added persistent notes and a flat-icon/emoji picker with custom colors. See [habit library behavior and verification](CODEX-HABIT-LIBRARY.md). The additive notes migration is applied locally; fresh installations must run migrations.

## Vietnamese / English and local Vietnamese fonts

Added persistent Vietnamese/English selection across the Codex interface, locale-aware calendar captions and a shared translation catalog. Replaced interface fonts with local Be Vietnam Pro and Noto Serif subsets, adjusted line heights for accents and refreshed offline font caching. Language changes preserve unsaved input. See [implementation and validation](CODEX-I18N.md).

## Mobile UX and dominant-trait theme

Codex now follows the dominant trait's palette, uses a simpler avatar and aligned, keyboard-accessible radar icons, and exposes calendar-month comparisons. Timer restoration/protection, modal focus, mobile scroll clearance and saving feedback were repaired. See [mobile QA and flow evidence](ASCEND-MOBILE-QA.md).

## ASCEND concept and independent folder

The concept implementation now lives in `apps/codex`, with separate runtime, visuals, session cookie and PWA identity. The previous `apps/web` source is preserved. See [ASCEND implementation and validation](ASCEND-IMPLEMENTATION.md) for the detailed change record, running instructions and generated artwork provenance.

## 2026-11-29

- Created `codex/growth-journey` from `feat/personal-traits` at e472a04, preserving the current trait-first application.
- Added the eight-stage Journey, inspiration cards, identity/trait/action planning, minimum recovery sessions, return commitments, evidence-backed persistence, gated acceleration, reviewed achievements, chapter badges and new-chapter loop.
- Added shared validated commands and transition rules, PostgreSQL persistence, account-scoped API and optimistic concurrency control.
- Linked Today and shared navigation to Journey. Added actual completed-action evidence to each trait card, with date and earned XP.
- Added a dedicated Remotion chapter-achievement composition and Studio entry. Reduced frequent full-screen trait-level celebrations; small daily gains stay quiet.
- Bundled Sora and Instrument Sans with OFL licenses to fix the existing network-dependent Next font build failure. Added optional isolated build output configuration.
- Added production/build-output ignores and enabled CI on Codex branch pushes. Added test database name guards before destructive integration-suite setup.

## Validation

- Workspace TypeScript checks passed across core, DB, motion, web and mobile.
- 80 tests passed: 53 core and 27 database. New coverage includes lifecycle gates, recovery, validation, ownership isolation, concurrent updates, stale writes, linked evidence, undo and archive/new-chapter behavior.
- Production web build passed with the Journey route and API. The additive migration was applied locally.
- Browser checks passed desktop rendering, stage switching, three-trait selection limit, unsaved-change guards and narrow-screen layout without horizontal overflow. Test-only unsaved selections were discarded; no user goal was changed.
- Final checks and publication status are reported with the branch delivery. Remote CI is separate from local validation; no production deployment or real-device certification is implied.
