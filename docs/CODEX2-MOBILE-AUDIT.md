# Codex 2 mobile audit — 2026-11-30

The clean interface now covers Today, Tasks, Habits, Traits, Journey, Profile, Settings, History, Rewards, Login and Offline. The original Codex interface runs alongside it in a separate checkout.

## Running both versions

| Version | Local URL | Source |
| --- | --- | --- |
| Codex 2 | <http://localhost:3002> | Active `codex/v2-productivity` branch, `apps/codex` |
| Original Codex | <http://localhost:3003> | Checkout `.build/codex-original`, updated branch `codex/original-journey` (based on pre-v2 `6db5f6a`) |

From the repository root, run `powershell -NoProfile -File scripts/dev-codex-pair.ps1`. The launcher prepares the original checkout, shares installed dependencies, copies the ignored local environment file if needed, checks each port with a socket probe, and starts missing servers hidden. Existing listeners are left running. Logs from launcher-started processes live in `.build/*-pair.stdout.log` and `.build/*-pair.stderr.log`.

Both interfaces use the same local database and shared compiled packages, with separate Next build directories. Actions on the same account are reflected in both. The original UI source is preserved; the shared measured-progress correction applies to the backend used by both local runtimes. No migration is required.

## Changes

- Shared light form/text/empty-state colours now cover secondary pages, including the previously pale character name, Journey labels and inputs. Progress rings use theme tokens.
- Subpages have explicit Back controls. Redundant avatar controls are omitted there, and mobile Sign out uses a labelled icon to leave room for the page title. Added a keyboard skip link and scroll clearance for focused controls.
- Primary buttons and icon actions have larger touch areas. Removed whole-page swipe navigation, keeping calendar scrolling separate from tab navigation. Route entry is brief; reduced-motion CSS suppresses entry and component animations.
- Journey milestones are an optional disclosure. The eight-stage selector is compact, locally scrollable and keeps the selected stage in view. Form actions and evidence remain accessible.
- Today task/habit titles open their actual detail views. Completed task links select the completed list, overriding an unrelated saved list preference.
- Added retry states to Traits, Profile, Settings, History and Rewards; Settings disables duplicate saves. Fixed remaining dynamic Vietnamese labels in Rewards, Profile and streak summaries.
- Habit dates before creation are labelled consistently with their rest state. Week/month rectangles and year dots remain distinct across card/grid layouts; list remains title-only.

## Functional defects corrected

The Journey return-date control could display a newly entered datetime while the plan remained unchanged. It now reads the input event directly. Browser validation confirmed that Save becomes available, the date persists and a return commitment is created.

Removing measured habit progress below its goal previously left the completion, streak and rewards active. The progress transaction now also reverses that completion and its item rewards before committing. Counter/duration regression tests verify the reduced value, incomplete state, XP/coin rollback, successful recompletion and no duplicate completion on extra progress. Existing quest/badge payout rules are preserved.

## Verification

| Area | Evidence |
| --- | --- |
| Responsive pages | All 11 routes loaded at 320px and 375px without page-level horizontal overflow; Today also checked at 812×375 landscape. |
| Tasks | Created, completed and undid a task; opened direct details and saved notes. |
| Habits | Binary check/undo, note save/reopen, title edit, counter target completion/removal and duration progress. All nine period/layout combinations checked. |
| Focus | Habit-linked start, pause, reload restoration with identical remaining time, resume, navigation, minimise and stop. Full-session logging remains covered by database tests. |
| Journey | Saved inspiration, aspiration and motivation; advanced into discipline; saved recovery datetime and commitment; verified actual linked task evidence; reviewed achievement and opened Chapter 2. Acceleration eligibility remains enforced by existing lifecycle tests. |
| Secondary pages | Trait comparison, Settings save/Back and Vietnamese Rewards labels checked. |
| Original version | Separate dark interface loaded; task completion/undo and focus start/pause/stop checked on the isolated QA account. |
| Automated checks | Workspace typecheck passed; 102 tests passed (53 core, 33 database, 16 Codex); Codex 2 production build passed. |

Testing used an isolated local QA account, removed afterward; the user's completions and timer were not changed. Browser viewport overrides were reset and QA timers stopped. Responsive checks are browser emulation, not physical-device or screen-reader certification. Reduced-motion rules were reviewed in source; the attempted browser media emulation was interrupted and is not counted as a passed runtime check.

Design review applied the installed `ui-ux-pro-max` checklist for contrast, touch, focus visibility, safe-area clearance and progressive disclosure. Its Python search could not run because no Python interpreter is installed; no generated design-system search result is claimed.
