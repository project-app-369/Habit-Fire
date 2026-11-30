# Header controls and compact habit cells

Applied to both `codex/v2-productivity` and `codex/original-journey`.

- The main app header now contains a light/dark toggle and an available-coins/lifetime-XP balance. Both values are visible on phones; desktop uses an inline layout. The balance links to Rewards, which no longer repeats its own balance control in the action slot.
- Default colour mode remains light for Codex 2 and dark for original Codex. Switching mode preserves the dominant-trait accent. A per-origin browser preference is read before first paint and survives reloads; no account/database change is required.
- The language selector moved out of the main header. It remains in Settings. Existing language persistence and translated day labels remain unchanged.
- Month day numbers render inside rounded day buttons. Week buttons contain the localized short weekday (`T2…CN` in Vietnamese, narrow weekdays in English), with no separate weekday/date row. Full dates and status remain in accessible labels/tooltips; arrow-key selection is retained. Year history stays circular dots.
- Header controls use 44px touch areas and compact mobile spacing. Codex 2 loading/error messages remain visible while habit history loads.

`GET /api/rewards` requires authentication and selects only the current account's coin and XP fields. The header refreshes after reward-affecting completions/undo, focus logging, shop actions and window focus; stale responses are ignored. This avoids loading the full profile/history solely to display a balance.

Validation: workspace typecheck and all 105 tests passed. Both production builds passed. Browser checks on both versions verified theme switching/reload persistence, no header language selector, Settings language access, compact week/month cells and no page overflow at 320px/375px. A completion/undo updated the live header balance. API checks on both ports matched `/api/profile` balances and returned 401 without authentication. Tests used an isolated local account, cleaned up afterward; user data was preserved.

## Narrow mobile follow-up

- Fixed the mobile balance display cascade: coins and XP now occupy two rows in a stable 64px badge. Desktop retains the inline layout. Header controls have 6px gaps, and Vietnamese headings can wrap at 320px rather than clip. Stronger selectors prevent the Codex 2 stylesheet from overriding these rules.
- Week/month labels use 11px type and remain centered. Rest/future cells keep legible labels rather than reducing opacity; future days retain dashed outlines. Year dots and calendar keyboard behavior are unchanged.
- Completion/undo, measured habit progress, focus logging and shop mutation responses now include the authenticated account's authoritative `rewardBalance`. The API client publishes it before resolving the mutation; the header accepts it immediately and invalidates older pending balance reads. Background reconciliation remains available. Invalid or failed responses never publish balances.
- Added three regression tests covering balance validation, publish-before-resolution ordering and failed mutation handling.

Browser verification used an isolated account with 123,456 coins and 98,765 XP to stress compact formatting. Both versions had zero horizontal overflow at 320px and 375px. Week/month card labels measured 11px with less than 0.01px center error; compact monthly grids measured at most 0.51px. Light/dark surfaces and Vietnamese wrapped headings were visually inspected. Task completion/undo changed the live header on both versions without navigation (25 XP and 5 coins per completion; separately awarded milestone coins remain after undo). Workspace typecheck and all 108 tests passed; production builds were checked separately from the running development servers.
