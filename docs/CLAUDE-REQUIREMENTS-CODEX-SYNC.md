# Claude requirements synchronized to Codex

Date: 2026-12-04. Scope: Codex Minimalism (`codex/v2-productivity`) and Codex Full (`codex/original-journey`) only. Claude folders, branches, servers and application databases were read for reference and were not modified.

## Requirement sources

The user request dated 2026-12-03 21:52 Asia/Saigon asked for XP on the streak/task line, Preset/Fine-tune Pomodoro, a time-zone dropdown, and sign-in/sync in Profile. The latest local Claude Full/Minimalism changes were also reviewed: commits `2492070` / `458a970` (#64/#63), `bfa4156` / `bbdaf09` (#70/#69), and the adjacent Today/order/calendar/task-list changes. Retrieved coordinator deployment instructions were treated as reference, not executed against Claude checkouts.

## Result in both Codex versions

| Requirement | Implementation |
| --- | --- |
| XP with streak/task stats | Today keeps streak, completed count and total XP together. Habit card/grid/list headers show streak and XP together; task rows include XP. Pending rows show base XP; completed Today/habit rows use the actual award when available. Header coins and XP remain separate. |
| Preset Pomodoro | Settings selects Preset or Fine-tune. Timer offers 15/3/10, 25/5/20, 50/10/30 and 90/15/30 minute presets. Invalid/obsolete preferences fall back to supported values. |
| Exact Fine-tune | Timer has one-minute sliders and numeric entry for focus, short and long break. Focus is 1–120 min, short break 1–60, long break 1–120. Edits affect the next block without resetting the current countdown. Mode/focus are stored on the device; break lengths are stored in the account. Habit-specific focus lengths continue to respect that habit's configured Pomodoro duration, and explicit non-default task lengths are retained. Focus previews use the same length selection as the actual timer. |
| Timer background and floating controls | Controls live on the timer. Turning background off pauses on hiding the tab; background on retains wall-clock timing. Notifications are requested only after an explicit toggle. Always-on-top uses Document Picture-in-Picture and becomes unavailable with a clear message if the browser rejects it. It cannot be guaranteed in unsupported browsers. |
| Time-zone dropdown | Searchable IANA zone list with the current device zone first; selection saves immediately. Existing aliases such as Asia/Saigon remain selectable. |
| Account in Profile | Profile checks the session on the server and hosts sign-in/registration when signed out. Signed-in Profile contains name editing, email, server sync status, refresh/sync and sign-out. Settings contains language/time and the timer mode. Protected APIs still require authentication. The existing `/login` URL remains a compatibility entry. |
| Counter/Pomodoro separation | Counter amounts and Pomodoro counts use separate fields, with independent remembered targets. Switching modes restores each mode's progress and target; the counter unit is retained. Old Pomodoro data is migrated into the new field. |
| Arbitrary dates | Tasks quick add includes a native calendar date picker. Task details/reminders and custom habit history retain date pickers; history supports periods up to 3660 days, with year/long-period dots. Week/month/year presets stay available. |
| Tap details; tick completion | Today titles open task/habit details; only the separate check/progress action changes completion. A missing Full task deep-link handler was repaired, including completed-task links. |
| Keep completed Today items in place | Existing queue order is retained across completion and reload. API checks assert the same ID order before and after completion. |
| Primary task lists | Today, Tomorrow, Next 7 days and Overdue lead the mobile task-list controls; Inbox remains available in the full list selector. |
| Daily inspiration | Today prominently shows the chapter's saved quote/reason, with a daily Vietnamese/English fallback. Existing Codex chapter/reflection/trait features are preserved. |
| Mobile layout | Both styles retain their own theme and navigation. Compact metadata, wrapping units/date fields and tabular numerals reduce clipping and movement. |

## Storage and deployment

Migration `0009_codex_requirement_sync.sql` adds Codex-prefixed counter/Pomodoro fields and account break settings. It preserves existing habit counts and targets. Local app migration was applied only to Codex's configured `habit_fire` database. Tests are guarded to use the separate `habit_fire_test` database.

No Claude changes were cherry-picked wholesale. No Claude checkout, application database, running port or GitHub Pages deployment was changed. Codex continues to use its own `apps/codex` source and branches.

Local launch: `scripts/dev-codex-pair.ps1` runs Codex Minimalism on port 3002 and Codex Full on port 3003. Production verification uses `.next-build`, separate from `.next-local` dev output.

## Validation

- Core: 58 tests; database: 41 tests, including independent mode progress/targets and saved break lengths.
- Codex Minimalism: 22 UI/unit tests. Codex Full: 24, retaining its two startup-recovery regressions.
- API checks on both ports: counter/Pomodoro counts and targets, preserved units, shared account break settings and stable Today completion order.
- Browser checks used an isolated synthetic account on 127.0.0.1, separate from localhost user cookies. Exact 37/7/23 minute settings saved, and a new focus session began at 37:00. Profile sign-in/sync and Full task-detail links were exercised. Arbitrary task date 2027-01-15 selected successfully.
- Habit grids were checked at 320px and 375px in both versions without document overflow. The fine-tune timer sheet fit a 320×812 viewport with one scrolling body. No JavaScript errors were captured during the layout checks.
- Floating-window opening was rejected in the test browser; unsupported feedback was verified in code, and the feature remains browser-dependent.
- Both production builds and final type checks are recorded in local scratch logs under `.build/requirement-*`.
