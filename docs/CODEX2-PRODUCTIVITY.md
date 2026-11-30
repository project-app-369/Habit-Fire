# Codex 2 — productivity edition

Branch: `codex/v2-productivity`. Source: `apps/codex`. Local preview: <http://localhost:3002>.

This branch builds on the current Codex implementation. Previous branches retain the earlier visual direction. The existing database, account boundaries, task/habit APIs, timer persistence and Vietnamese/English support remain shared. No schema migration or new runtime dependency is needed.

## Design

- A light neutral canvas, sans-serif Vietnamese fonts, quieter borders and restrained dominant-trait colour replace the dark fantasy presentation.
- Today prioritizes quick task entry, task completion, habits and a focus launcher. XP, character art and long explanatory panels leave the daily workspace; Traits and Journey remain accessible.
- Mobile uses a floating five-tab navigation. Desktop retains the left sidebar and shows tasks/habits in two columns.
- Habit view starts with a monthly two-column calendar. Week/month use rounded day rectangles; year retains circular dots. Card/grid/list selection and period filters work together, with preferences stored separately from the previous version.
- Habit colours follow linked traits. Completion percentages count scheduled, elapsed days since creation, excluding rest/future days; the accompanying count shows completed scheduled days in the chosen period.
- Tasks omit the duplicate large timer hero. Syntax help is available through a disclosure instead of a permanent paragraph.
- An optional four-choice mood sheet is inspired by the supplied reference. It saves only in this browser, keyed by account and logical date; it is not synced or used as trait evidence.

## Interaction and accessibility

Today uses existing account-scoped API commands, per-item mutation locks and memoized rows. Reconciliation retains unchanged row identities and ignores stale load responses. A timer tick does not subscribe the entire workspace to the clock. Task submission preserves the typed title on failure. Existing measured habit targets, completion undo, timer restoration and reduced-motion preferences remain supported.

Decorative icons have accessible action labels. Sheets retain focus trapping, Escape/backdrop dismissal and focus return. Mobile task entry uses 16px text. The light theme overrides inherited dark text/surface tokens, selected wheel labels and empty-state contrast.

## Validation

- Codex TypeScript check and 16 existing tests passed.
- Production build passed; isolated output is `.next-build` so the dev preview remains usable.
- Browser checks at 320px, 390px and 1280px found no page-level horizontal overflow. Verified a settled two-column desktop workspace and a floating mobile navbar.
- An isolated local QA account verified task creation, completion, undo, mood selection/reopening, English switching and focus start/pause/resume/stop. The QA timer was stopped; the account was removed after verification.
- Habit monthly calendars, trait colours and actual period statistics were inspected against existing local data without changing the user's completions or timer.

Run with `corepack pnpm --filter @habit-fire/codex dev` from the repository root. Codex 2 uses port 3002. To run the original alongside it on port 3003, use `powershell -NoProfile -File scripts/dev-codex-pair.ps1`. Both use the local backend. See [the full mobile audit](CODEX2-MOBILE-AUDIT.md) for secondary-page changes, functional corrections and validation.
