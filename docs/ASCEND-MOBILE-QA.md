# Codex mobile UX review

## Changes

- Restored the appearance API's dominant trait accent. ASCEND surfaces, borders, buttons, crystal facets, navigation and radar now derive their colours from that accent, keeping the concept's hierarchy and restrained glow. Landscape backgrounds use luminosity blending. No fixed purple skin overrides earned identity. The dominant label uses the same appearance result, rather than a competing lifetime-XP ranking.
- Simplified the avatar to a compact 56 px portrait in the trait profile; removed the pendant, thick ornamental frame and glow. Header avatars keep the same clean treatment.
- Rebuilt radar label geometry from each spoke's angle. Icon centres sit 26 SVG units beyond the outer ring, with 44-unit targets and keyboard support. DOM geometry checks found zero angular cross-product error on all eight axes.
- Added calendar-month radar comparison, two six-month selectors, a shared XP scale, six-month totals chart and per-trait XP/delta table. The current partial month is clearly labeled; forecasts are not presented as earned XP. Clicking a radar icon exposes its selected-month values and links to action evidence.
- Fixed modal labeling, keyboard containment, Escape dismissal and focus restoration. The shared Sheet no longer reinitializes focus whenever an inline close callback changes while typing. Focus timer now uses that accessible sheet and can scroll on small screens.
- Protected an active timer from being replaced by a different task/habit start button. Prevented initial persistence from erasing a restored timer and cleared timer storage on sign-out. Removed the automatic notification-permission prompt from starting a focus session.
- Increased icon hit targets and bottom scroll clearance so the mini timer does not cover the final habit controls. Opening a habit editor hides the large consistency panel and focuses the labeled title input.
- Disabled daily completion controls while another completion is being saved; added pending-save/archival feedback and guards to the habit editor. Bright dominant accents use dark primary-button text for legibility.

## Browser checks

The following were exercised against the running local Codex app using a newly created local **Codex Mobile QA** account at `127.0.0.1:3002`. The existing `localhost:3002` user session and its task/habit/goal data were preserved. The QA session was signed out afterward; its sample records remain isolated under that test account for inspection.

| Flow | Observed result |
| --- | --- |
| Responsive screens | 390 px and 320 px viewports; no horizontal overflow in trait comparison or Journey; no broken images. Temporary viewport overrides restored. |
| Dominant theme | Existing profile rendered Fitness green (`rgb(74,222,128)`); earning Knowledge on the QA account changed the accent to teal. |
| Traits | Compact avatar measured 56 px; all eight icon centres collinear with their spokes. September/August selection updated the table and overlaid profiles with recorded monthly values. |
| Habit creation | Created a daily binary habit linked to Knowledge; it appeared in Today. |
| Habit completion | Completion added recorded XP and updated the dominant colour; undo and recompletion worked. |
| Habit maintenance | Renamed the habit, archived it, switched to Archived and restored it. |
| Tasks | Created a Today task, completed and undid it, edited its title, assigned Knowledge and set High priority. Updated title and priority counts persisted. |
| Focus | Started the task timer, paused/resumed, wrapped keyboard focus within the sheet, dismissed with Escape, navigated and reloaded with timer intact. Starting another habit retained the original task timer. |
| Focus recording | After more than two minutes, skipping to a break saved partial focus; Tasks displayed `Focus today 2m`. Skip-break returned to ready; Stop dismissed it. A full 25-minute real-time session was not waited out in this browser review; existing database tests cover completed-block rewards/progress. |
| Journey prerequisites | Missing identity/traits rejected; saved identity, Knowledge and one-action target. Existing linked completion counted as evidence. |
| Journey stages | Advanced through Motivation, Discipline and Persistence. Acceleration correctly rejected insufficient steady days. |
| Recovery | Saved a minimum action and future return time using the native date control, then committed back to Discipline. Return plans remain plans until subsequent action evidence exists. |
| Achievement loop | Saved a review, completed the evidenced chapter, dismissed the celebration and opened Chapter 2. |
| Inspiration | Saved a quote and role model in Chapter 2; both remained after reload. |

## Validation scope

Workspace typecheck, core/database regression tests and an isolated Codex production build accompany this change. Browser checks use desktop browser mobile viewports; they do not certify installed-PWA background execution, offline focus delivery or physical iOS/Android behavior. No production deployment or database migration is included in this UI review. The preceding `apps/web` app remains unchanged.
