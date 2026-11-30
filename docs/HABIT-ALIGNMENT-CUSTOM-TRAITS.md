# Compact habits and custom traits

Applied to `codex/v2-productivity` and `codex/original-journey`.

## Interface

- Habit cards group the icon, title and streak in one header, put history directly underneath, and show completion percentage and active-day count in the footer. Habits without an assigned icon use their first trait icon.
- Week/month/year and card/grid/list controls share one compact toolbar. Week and month keep rounded day cells; year and custom ranges longer than a year use dots. Native touch/mouse scrolling remains available.
- Add habit is a viewport-fixed circular button above the bottom navigation. It moves above the minimized focus timer.
- Habit details contain editing, notes and progress actions. Measured habits on Today open their details rather than completing the entire target with one tap.
- The focus dialog has one drag handle and one scroll container.
- Icon selection supports flat icons with custom colour and emoji. The trait picker uses the reference four-column grid, tinted selection and an inline Add category form.

## Tracking and storage

- Binary: yes/no check-in.
- Counter: numeric target, optional unit (up to 32 characters), increment/decrement and direct Set value. Entering zero removes recorded progress via the existing delta mechanism.
- Pomodoro: target session count and minutes per session. Only a completed focus block meeting the configured duration adds one session. Early stops retain focus time without awarding a completed Pomodoro.
- Existing duration habits retain minute-based tracking and remain editable.
- Migration `0007_habit_units.sql` adds the nullable habit unit.
- Migration `0008_custom_traits.sql` adds the account-owned `codex_trait_types` table. An existing unrelated `custom_traits` table is preserved.

## Trait categories

The displayed categories are Physical, Mental, Intellect, Creativity, Connection, Discipline, Wellbeing and Career. Existing storage keys are retained to preserve historical XP:

| Display category | Existing key |
| --- | --- |
| Physical / Thể chất | fitness |
| Mental / Tinh thần | energy |
| Intellect / Trí tuệ | intellect |
| Creativity / Sáng tạo | creativity |
| Connection / Kết nối | charisma |
| Discipline / Kỷ luật | resilience |
| Wellbeing / Lành mạnh | knowledge |
| Career / Sự nghiệp | focus |

Each account can add up to 16 custom categories with a name, icon/emoji and colour. Up to three categories can be assigned to a task, habit or journey plan. Custom categories receive actual XP and participate in undo, progression, insights, monthly comparison and the trait radar. Assignment validates ownership; another account's category cannot be used. Duplicate category names are rejected.

## Verification

- Workspace typecheck passed; 117 tests passed (58 core, 39 database, 20 Codex).
- Database tests are guarded to use `habit_fire_test`; the app database `habit_fire` was verified separate.
- Production builds passed for both versions. The full build exposed a missing shared loading-state component, which was restored before rebuilding.
- API smoke checks passed on ports 3002 and 3003: saved custom catalog, counter units, early/full Pomodoro accounting and unauthenticated catalog rejection.
- Mobile checks at 320px and 375px covered the compact toolbar, card/grid/list layouts and period-specific cells without document overflow. The yearly card was approximately 208px high; the weekly card approximately 148px. Focus dialog and floating add button did not overlap the minimized timer.
- A separate synthetic local account was used for creation, progress, XP and timer checks, and removed after validation.

Local development: minimalist version at `http://localhost:3002`, full version at `http://localhost:3003`.
