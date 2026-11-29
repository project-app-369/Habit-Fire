# Codex habit library

Updated by the [calendar dots and interaction design revision](CODEX-INTERACTION-DESIGN.md): full-width cards, exactly two grid columns, title-only list, year filtering, horizontal dot strips and component-local check-ins. Minimum-version UI is removed. The earlier validation below records the initial implementation.

Minimal mode has been removed from Today. The ASCEND hero, trait evidence and daily queue use one consistent layout.

## Habit overview

- Independent period and layout controls: weekly, monthly or a custom date range; cards or grid. Grid uses two columns on typical phones, one below 360px and three on wide screens.
- Month/date controls update history immediately. A custom range can contain up to 366 days. History is scoped to the signed-in account and uses logical completion dates.
- Each habit shows its chosen icon, title, today's check-in, trait names, current streak, completion count for the selected period and a calendar. Completed dates, minimum sessions, rest days and future dates have distinct styles. Calendar columns start on Monday.
- Tap the title or card body for details. Edit, archive, restore, delete, notes and focus controls are in details. Back returns to the existing filter and layout; editing has its own Back button.
- The overview check-in applies to today, even when viewing an older period. Historical cells are read-only. Unscheduled/archived habits cannot check in. Counter and duration habits open details to log an amount; minimum sessions and focus remain available there. Server completion rules compute XP and traits.

## Icons and notes

The shared Codex icon picker defaults to 16 Lucide flat icons, six color presets and a custom color control. Emoji remain available in a separate tab. A compact `f:key:#rrggbb` value fits the existing icon field limit and is rendered by the Codex `ItemIcon` component; existing emoji values continue to work. The preceding web client is unchanged and does not render this new flat-icon format.

Habit notes persist in the nullable `habits.notes` column, capped at 5,000 characters. Migration `0005_habit_notes` is additive and was applied locally. Fresh installations must run `pnpm db:migrate` before starting either client. Notes and history reuse existing ownership checks. No new third-party dependency was added.

## Validation and evidence

Workspace type checks, 90 tests (53 core, 30 database, 7 localization/font checks), and a Codex production build passed. New database tests cover account isolation, inclusive date bounds, minimum days, undo, invalid/reversed/oversized periods, notes persistence and ownership. Input validation retains the existing icon length bound and caps notes.

Browser checks covered 390px/320px without horizontal overflow, weekly seven-day history, a previous month (October 1–31), custom November 20–27 with matching first/last calendar dates, card/grid switching, detail/edit/back navigation, a colored flat-icon draft and Vietnamese notes draft. Drafts were discarded without saving changes to existing habits. Today has no Minimal action. A fresh final browser tab had no console errors after restarting the Codex server to refresh its shared-package export cache. Viewport overrides were reset. This does not certify physical devices or production deployment.

The calendar displays historical completion evidence. Schedule/trait labels describe the habit's current configuration; the database does not version old schedule edits. Current streak remains the live streak rather than a reconstructed streak for an old selected month.
