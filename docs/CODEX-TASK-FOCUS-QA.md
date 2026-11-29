# Task and focus component updates

Tasks now use the same local-update approach as habit check-ins. Background reconciliation preserves unchanged task/project object identities. Task rows are memoized and receive stable handlers; completion and undo update the affected task immediately while other rows stay mounted. Per-task locks prevent repeated submissions. Pending optimistic rows are retained during background refreshes, and closed-list requests are ordered so an older response cannot replace a newer list.

Task field patches are queued per task, preventing a slower earlier edit from overwriting later edits. Only the latest patch result reconciles the draft. The editor shows localized saving, saved and error states. Hard reload/navigation is guarded while requests are outstanding. Task completion waits for any queued field writes. Native due-date and reminder-date inputs now apply their input events; changing a task's date follows the existing server scheduling rules.

The countdown has its own numeric context. Only the dock and focus quest subscribe to clock ticks. The stable focus context carries commands, session state and summary data; task and habit pages do not subscribe to elapsed seconds. Clock ticks occur once per second, use the absolute end time, and resync on window focus/visibility changes. Pause snapshots remain fixed. Timer actions update the current-session reference synchronously; stopping or skipping does not run logging side effects inside React state updater callbacks. An outstanding block-completion request cannot bring back a timer the user already stopped or replaced.

## Mobile corrections

- The Tasks Lists action uses a compact icon on phones and retains an accessible label.
- Row focus controls have 44px touch targets.
- The focus quest clamps long titles to two lines on mobile, preserving the full title in its accessible text/title attribute rather than pushing all tasks far below the fold.
- Task navigation, summaries, priority labels, editor actions and timer status labels use the active language.
- Saving feedback fits on its own footer line. Sheets retain inner scrolling and safe-area padding.

## Validation

- Workspace type checks, 99 tests and the Codex production build passed. Counts: 53 core, 31 database, 15 Codex tests. Four added checks cover unchanged collection identity, surviving row identity through completion/undo/reordering, background timer gaps and pause/expiration boundaries.
- A disposable local account with three tasks was used for browser checks. Completing one task left both sibling row render revisions at `2`. Undo restored the task.
- While the dock timer counted from `04:52` to `04:37`, the Tasks page render revision stayed `32` and row revisions stayed `[2, 4, 2]`. Only the active timer displays updated.
- Pause/resume, minimize/reopen and reload restoration worked; a running timer restored at `04:28`. The QA timer was stopped afterward.
- 320×740 and 390×844 layouts had no horizontal page overflow, including a long Vietnamese title and the task editor. At 568×320, the timer sheet stayed within its 88dvh height (281.6px) and controls remained reachable through inner scrolling.
- A due date entered as November 30, 2026 selected Tomorrow immediately and persisted after reload, moving the task to Tomorrow. Priority and Vietnamese notes also persisted after queued edits and the Saved state. The final browser tab had no console errors; development profiling attributes are omitted during initial hydration and in production.
- The local app at port 3002 was exercised directly against the edited source. Build output uses `.next-build` separately from the running dev server. No production deployment or schema migration is required.

These are browser viewport checks, not physical-device certification. A full five-minute real-time block was not waited out during this review; existing database tests cover full/partial focus recording. The isolated QA account and its data are removed after validation. Existing accounts' tasks and timers were not used for mutation tests.
