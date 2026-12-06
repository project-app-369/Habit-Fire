# Codex visual refinement — 2026-12-06

Both Codex branches use the shared `refinement.css` layer after the theme fixes. Claude versions are untouched.

## Design decisions

- Keep the locally hosted Be Vietnam Pro fonts for Vietnamese. Use calmer 500–600 weights, 17–22px navigation titles, 15px list titles, 12–13px supporting controls, and a 16px base. Full retains Noto Serif for narrative headings and quotes.
- Standardize Lucide strokes at 1.7px, with 2px for active navigation. Preserve user-selected emoji and flat habit/task icons. Keep icon-control touch areas at least 44px.
- Full uses larger gaps between groups, roomier hero/profile/journey surfaces, restrained shadows and a smaller character title.
- Minimalism hides repeated instructions, the redundant trait-profile introduction, duplicate row XP and secondary task-summary lines. Dates, warnings, field labels, progress, streaks and header reward/XP remain.
- Move the mobile task-list picker into the task toolbar so the 320px header has enough room for its title, rewards, theme and profile controls.
- Show short daily quotes at 23–32px with a small quote glyph. Personal inspiration/reason takes priority and is displayed in full; long entries use 19–25px. Default Vietnamese/English messages are short and action-oriented.
- Refine existing Remotion spring feedback to a subtle 1.5% compression with a 200ms settle. Page entry is 220ms with only 5px travel; remove cascading list delays. Existing component-only data updates remain unchanged.
- Reduced-motion preferences disable CSS animation/transitions and the delegated Remotion spring.

## Guidance and validation

Used the installed UI/UX Pro Max skill's accessibility, icon, typography, spacing and interaction guidance. Its Python search utility could not run because this machine has no Python installation; the bundled written guidance was used directly. No new dependencies were installed.

Inspected both apps through the local browser at 320px and 375px, including light/dark surfaces, Today/quotes, task rows and the relocated list sheet, habits, trait charts and journey. The inspected documents matched their viewport width. Minimalism was also checked at 812×375 landscape. Browser error logs were empty in the inspected flows. Reduced-motion emulation reported `animation-name: none`; the emulation and temporary viewport were reset afterward.

This pass changes presentation and quote rendering, not data schemas or completion/accounting behavior. Existing user tasks, habits and focus timers were not changed during the visual checks.

Validation: both production builds and TypeScript checks passed; existing regression suites passed 24/24 on Minimalism and 26/26 on Full.
