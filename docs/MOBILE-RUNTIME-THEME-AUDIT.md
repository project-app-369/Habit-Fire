# Codex mobile runtime and theme audit — 2026-12-06

Scope: Codex Minimalism (`codex/v2-productivity`, port 3002) and Codex Full (`codex/original-journey`, port 3003). Claude versions were not changed.

## Fixes

- Full's trait profile used a dark-only background while its text followed the light theme. Both versions now use semantic surface/text colors, including the radar's current and previous comparison shapes. Light-theme trait icons retain their hues with darker strokes.
- Full's welcome, focus, streak, level and journey cards now follow the selected theme instead of retaining dark artwork surfaces with dark text.
- At 320px, two-column habit headers squeezed titles between the icon and check control, and an overridden padding rule let the streak overlap the title. Grid cards now place titles and streak/XP on separate rows. Checks retain 44px touch targets.
- Timer launch controls wait for persisted timer restoration. Pomodoro mode buttons wait for hydration, preventing initial clicks before their handlers/state are ready.

## Direct mobile checks

Both versions were inspected at 320px and 375px across the relevant views; document width matched viewport width. This was desktop browser responsive emulation, not a physical-device test.

| Area | Observed result |
| --- | --- |
| Tasks | Created from Full Tasks and Minimalism Today. Detail title opens without completing. Notes persisted on reopening/reload. Completion updates reward/XP; undo returns the task to open items. |
| Habits | Binary check-in, counter set to target and below target, saved notes, detail/back, Pomodoro creation on Minimalism and editing on Full worked. Notes/progress were visible across both versions. |
| Habit layouts | Week/month rounded cells, year dots, card/grid/list switches inspected. The 320px grid overlap was repaired and visually rechecked in both versions. |
| Focus | A real one-minute free-focus session completed on each version, logged focus and advanced to short break. Full running timer survived reload. Minimalism paused timer survived reload and resumed. Habit-linked start opened the correct title and duration. QA timers were stopped afterward. |
| Journey | Identity and traits saved on Full and appeared on Minimalism. Stage advance and recovery selection worked; the return plan requires both an action and a future time. The seven-label chapter ring fit at 320px without overlap. |
| Themes | Full light Traits: white surface, text `rgb(32,44,53)`. Dark Traits: surface `rgb(25,35,45)`, text `rgb(234,240,245)`. Current/previous chart strokes and icons remained visible. |
| Runtime | Browser console error list was empty after the exercised flows on each version. |

## Persistence/API checks

An isolated synthetic local account exercised both ports. Assertions passed for task create/edit/subtasks/complete/undo; counter and Pomodoro accounting; decrement/undo; archive/unarchive; invalid negative targets rejected without changing stored data; partial/full focus logs; journey save, stale-version conflict, recovery/resume, achievement, next chapter and retained chapter history. Writes were read back through the other version.

The scratch runner/results are `.build/mobile-runtime-audit.cjs` and `.build/mobile-runtime-results.json` (ignored local artifacts). The synthetic account is cleaned up using an email-pattern and exact-user-ID guard. Existing user records are not reset.

## Automated validation

- Production builds passed for both versions using `.next-build`, separate from live `.next-local`.
- Workspace TypeScript and Full's independent TypeScript checks passed after builds.
- Minimalism regression tests: 24 passed. Full regression tests: 26 passed.

These results cover the listed flows and mobile sizes; they do not assert that every possible device, interruption or offline failure has been tested.
