# Icon navigation, split balances and multi-year habit history

- Codex 2 mobile navigation shows icons only. The selected item has a trait-coloured circular outline and its icon scales to 130%. Targets remain 48px, accessible names and `aria-current` identify destinations, and reduced-motion preferences disable transitions. The full version retains its navigation labels.
- Both versions display coins and XP in separate outlined badges, each with its own flat icon. They stack on phones and sit side by side on desktop. Existing authoritative balance updates are retained.
- Habit year history remains dots. Custom history now supports up to 3,660 inclusive days; ranges longer than a year no longer fail the old 366-day limit. Frontend rendering and account-scoped API validation use the same bound. Dots retain seven days per column, native horizontal scrolling and full dates in accessible names. Week/month rounded calendars remain unchanged.
- The pair launcher now reserves `.next-local` for development, separate from production build output. During verification, stalled development navigation recovered after restarting only the two Codex servers with this fresh cache. Other local applications and user records were untouched.

Validation: workspace typecheck, 110 tests (55 core, 35 database, 20 Codex) and both production builds passed. Regression coverage checks multi-year date preservation, leap days, invalid bounds and API acceptance. Browser checks at 320px/375px verified no horizontal page overflow, separate balance badges, hidden Codex 2 labels, selected icon outline/enlargement and Tasks navigation. Both habit libraries rendered all 1,096 days for 2024–2026 using dots; the full version was inspected in dark mode and Codex 2 in light mode. The viewport was restored after testing. No habits or task completions were changed.

Local runtimes: Codex 2 at `http://localhost:3002`, full Codex at `http://localhost:3003`.
