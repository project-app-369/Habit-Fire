# Codex history and mobile interaction update

## Period sizing refinement

Week and month views now use their own fitted layouts across habit cards, habit details, Profile and Day History. A week displays seven days horizontally. A month uses a Monday-first calendar with date captions and four to six week rows. Dots scale with their containing card, including two-column mobile grids. Neither short-period view uses the horizontal year-strip layout. Annual habit history retains its scrolling seven-dot columns; annual day history still fits in two bands. Custom ranges up to seven days use the week layout, up to 42 days use the calendar, and longer ranges use weekly columns.

Arrow keys follow the visible orientation: one day horizontally and seven days vertically for week/month calendars. Year columns keep their previous navigation. At 320px the week showed seven dates and November showed all 30 dates with no page overflow, including in the two-column grid. The year strip retained 53 columns with seven day positions each. November 29 → ArrowLeft selected November 28. No browser console errors were observed. Type checks, 100 workspace tests and a Codex production build accompany this refinement.

## Direction from the supplied references

Use calm charcoal surfaces, clear metric hierarchy, compact calendar marks and color at meaningful states. The dominant trait continues to set accents, heatmap intensity and focus feedback. Cards retain the ASCEND display typography and Vietnamese body font. Everyday check-ins use a short check animation; they do not replay a page entrance or a milestone celebration.

References reviewed for this implementation:

- [Anthropic frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md): deliberate typography, restrained structure and a visual identity specific to ASCEND.
- [Vercel React Best Practices](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices): stable callbacks, functional state updates and memoized expensive components.
- [Vercel Web Interface Guidelines](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines): labeled icon buttons, focus visibility, responsive layout, safe areas and keyboard alternatives.
- [Motion accessibility guidance](https://motion.dev/docs/react-accessibility): reduced-motion preferences and small, interruptible feedback. Existing CSS motion is sufficient for check-ins; no new animation dependency was added. Existing Remotion milestone compositions remain separate.

These sources were reviewed as implementation references. No global skill installation or framework migration was performed.

## History and habit layouts

Profile and Streaks share a year/month/week day-history view. A calendar year contains every date, including February 29. Columns run Monday through Sunday. Annual views split into two compact bands; dates remain dots rather than numbered calendar boxes. A dot exposes the full localized year, month, day, focus minutes and check-ins. Focus intensity uses 1/15/30/60-minute thresholds, and completions without focus time retain a small center mark. A source selector filters by habit.

Habit streaks use one horizontal strip of weekly columns: seven dot positions per column, with padding for boundary weeks. Overflow stays inside the strip; the initial scroll position reveals the current week. Date selection does not open the habit editor or change completion records.

Layout icons sit after the habit collection. Cards use the full row; grid uses exactly two cards per row; list contains only titles. Each title opens details with edit, notes, archive/delete and focus actions. Period filters also support a full year. Future dates are visible and disabled. Arrow keys move through a heatmap, with a single date in the Tab order instead of hundreds of stops.

Minimum-version controls and labels were removed from Today, habit details and the editor. New/edited Codex habits clear the legacy minimum setting. Journey recovery uses a return action and return time, without a reduced-reward habit option. Historical completion records and the compatible database fields remain intact.

## Component-local check-ins

`HabitTile` is memoized. Parent refreshes retain unchanged habit object references; tiles receive stable action callbacks and primitive completion signatures. A pending check updates that habit immediately and disables only its check button. A background request reconciles completion state, counts and traits with the server. Errors remove the optimistic state and reconcile again. Per-habit locks prevent duplicate submissions; independent habits can be submitted separately.

The habit collection is not replaced by a loading placeholder during a mutation. Dates, layout, DOM nodes and strip positions remain mounted. Server refreshes use functional state updates and request ordering to prevent older responses replacing newer state. Loading placeholders remain for initial/period data requests. Focus timer context updates do not force unchanged memoized tiles to render.

## Verification

- Workspace type checks and 95 tests passed: 53 core, 31 database, 11 Codex localization/calendar checks. Coverage includes exact date bounds, weekdays, leap years, invalid periods and account-scoped year queries.
- A disposable local QA account with two habits was used for browser check/undo. The target card's development render revision changed `4 → 8 → 14`; the unrelated card stayed at `2` throughout. The target checkbox changed immediately while its request was pending. No existing account's completion data was changed by this test.
- Mobile checks covered full-year dot counts, an inner scrolling habit strip, list-only titles, detail/edit navigation and absence of minimum-version controls. Viewport checks are not physical-device certification.
- Final checks confirmed 365 annual dots at 320px without page overflow, 366 dots for 2024, Profile using the same year view, and ArrowLeft moving from November 29 to November 22. The 320px grid retained two columns, cards used one full-width column, and list rendered four titles with zero check buttons or date dots. A fresh review showed no browser console errors.
- A development-only render revision attribute supports verification; it is absent from production markup. The QA account is removed after validation.

Only the Codex client and additive shared activity-query support changed; the preceding web client remains untouched. No migration is needed for this update.
