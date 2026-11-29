# Codex edition: quiet practice, meaningful milestones

This version starts from the existing personal-traits branch, not the older RPG implementation. It preserves all eight current traits and the user's existing tasks, habits, XP and history. It does not make claims about measuring dopamine biologically. The product interpretation is occasional meaningful delight amid dependable daily work.

## Development cycle

| Stage | Implemented experience |
| --- | --- |
| Inspiration | Save up to twelve inspiration cards per chapter: HTTPS image URL, quote and role model. Images are externally hosted references, not uploads. |
| Aspiration | Describe an intended identity, choose up to three traits, and define an action target (1–1,000). |
| Motivation | Save the reason for starting and a next step small enough to begin. Link into task planning. |
| Discipline | Open Today, habit schedules, tasks and their focus controls. Linked completions automatically populate chapter evidence. |
| Resilience | Enter recovery from any unfinished stage; save a minimum session and future return time. Committing returns to Discipline. The saved time does not schedule a notification. |
| Persistence | See accumulated linked actions, history/streaks, return commitments and returns backed by subsequent actions. |
| Acceleration | Requires seven distinct active days in the last fourteen and a deliberately chosen small challenge. Habit changes remain an explicit user action. |
| Goal Achievement | Meet the linked-action target and write a review of at least ten characters. Receive a chapter badge, dismissible Remotion celebration, and access to a new inspiration chapter. |

All stage panels can be explored before becoming the active stage; viewing a panel never grants progress. Advancing checks prerequisites on the server. Recovery offers a loop back to practice rather than a punitive failure screen. Achievement can be reviewed once the goal is evidenced without requiring acceleration first.

## Evidence and persistence

- PostgreSQL `growth_journeys` stores a versioned document per user, containing the active chapter and the latest fifty completed chapter reviews. API reads and writes derive ownership from the authenticated session; clients cannot select another owner.
- `GET /api/journey` returns the chapter and evidence. `POST /api/journey` accepts validated save, advance, recover, resume, achieve and next commands. Optimistic version checks reject stale or competing updates with HTTP 409. Reload before retrying a stale edit.
- Only actual task/habit completion records created since the chapter began, linked to at least one selected trait, count toward the goal. Each completion counts once regardless of how many traits overlap. Minimum completions count as showing up; undo removes their current evidence. Changing selected traits recalculates the evidence.
- Goal targets describe practice, not an objective verdict on real-world success. The review asks the user to assess what changed. Chapter completion does not manufacture task completions or award duplicate XP/coins.
- A return commitment is distinct from a completed return. A linked action after that commitment and before the next commitment evidences the return. Multiple commitments cannot use the same action as separate returns.
- Chapter evidence stops at its achievement time. Opening the next chapter starts a new evidence window. Archived badges and reviews preserve the user's reflection; they are not immutable snapshots of every source action.
- Journey lists the latest thirty linked completions. Every trait card separately shows up to five matching actions from the latest 500 completions over thirty days, including recorded date and trait XP.

## Presentation and motion

The existing shared AppShell includes Journey and the Today screen links to the current chapter. Stage controls wrap to two/four/eight columns. Ordinary trait level gains retain existing XP feedback without full-screen clips. Trait evolution, player levels, streak milestones, complete days with at least three due actions, and chapter achievement retain prominent celebrations. This version introduces no random reward mechanism or forced difficulty escalation.

The new `ChapterAchievement` composition uses Remotion frame-based spring/interpolation, a short badge reveal and restrained light. It is available in both the lazy-loaded web Player and Remotion Studio. Existing reduced-motion handling substitutes text feedback. Users can dismiss celebrations via click or Escape.

## Running and release boundaries

Run the existing quick-start steps, including `pnpm db:migrate`, then `pnpm --filter @habit-fire/web dev`. Open `/journey`. Migration `0004_growth_journey` adds one table and does not rewrite existing trait data. Its journal timestamp follows migration 0003 even where the generation host's clock is earlier.

To avoid sharing development output, production validation can use PowerShell `$env:NEXT_BUILD_DIR='.next-codex'` followed by `pnpm --filter @habit-fire/web build`. Clear that environment variable before a normal dev command. Both fonts are bundled locally with their licenses; production builds no longer fetch Google Fonts.

This branch delivers the web Journey plus shared core/database rules. A native Journey screen, scheduled recovery notifications, uploaded inspiration storage and production hosting changes are not included. The existing Pages workflow still publishes the separate `site` directory; pushing this branch does not deploy the authenticated app. CI runs on `codex/**` pushes. GitHub Pages + Supabase remains a separate release integration for this newer baseline.
