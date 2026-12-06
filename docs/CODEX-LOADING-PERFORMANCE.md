# Codex loading and deferred rendering — 2026-12-06

Scope: Codex Minimalism (3002) and Full (3003). No Claude checkout or server was changed.

## Changes

- Habits bootstraps the user's effective day from one Today request, then loads the requested calendar range. Removed the initial default-history request and the second Today request. Changing week/month/year only requests history.
- Concurrent identical GETs share their in-flight promise. Completed responses are not cached. Writes clear pending-read reuse at both start and finish; failures are evicted so retry works. Old reads cannot remove newer pending entries. Mutations are never coalesced.
- TaskDetail is a dynamic chunk, mounted only when a task is selected. The initial task list does not load the full editor. A localized status provides feedback while that chunk loads.
- The optional Remotion Chapter arc waits until its section is within 160px of the viewport. Static SVG and stage controls remain available. Reduced-motion users keep the static version.
- Calendar date labels reuse memoized Intl formatters and one formatted string per day for both title and accessible name, instead of recreating formatters for every attribute on every dot.
- Skeletons now resemble task rows, habit cards, profile/radar and chapter surfaces. Habit calendar placeholders vary by week/month/year and card/grid/list. One localized status announces each group; decorative shapes are hidden from assistive technology. The subtle pulse honors reduced motion.
- Failed initial habit loads show a retry state instead of an indefinite skeleton. Full Today uses its existing recoverable error state with the new loading shape; the shared Today component also handles initial failure.

## Evidence

| Check | Before | After |
| --- | --- | --- |
| Full initial Habits API requests | 11 | 9 |
| Full initial Today/history requests within Habits | 4 | 2 |
| Full change calendar period | history + Today | history only |
| Minimalism initial Habits API requests | baseline not separately recorded | 9 |
| Minimalism Tasks first-load JS, Next production report | 182 kB | 178 kB |
| Full Tasks first-load JS, Next production report | 183 kB | 179 kB |

Network events were recorded in the local browser. Full TaskDetail's chunk was absent from initial task-list requests and requested after tapping a task. The editor opened with the correct title on both versions.

Held only the Full habit-history Fetch request: mobile skeleton stayed visible, document width matched 375px, and all four habits replaced it when the request continued. At 320px, Minimalism's year view rendered its dots without horizontal document overflow. Simulated failure of Minimalism's habit-list Fetch: the retry state replaced loading, and clicking Retry recovered all four habits. Temporary interception and viewport overrides were cleared.

The production bundle figures come from `.build/refinement-build-*.log` and `.build/loading-build-*.log`. They measure bytes, not elapsed load time. No Lighthouse score, field LCP or exact CLS improvement is claimed; skeleton heights approximate real content because titles, dates and user data vary.

## Validation

- Production builds passed on both branches; TypeScript checks passed.
- Minimalism tests: 28/28. Full tests: 30/30. Four new tests on each branch cover in-flight read sharing, failed-read retry, invalidation across writes/older reads, and independent mutations.
- Synthetic-account API workflows passed on both ports: task create/edit/subtasks/complete/undo, habit counter/Pomodoro/archive/validation, focus accounting, and journey save/conflict/recovery/achievement/new chapter/history. The isolated account was then removed with the existing identity guard.
- Live health endpoints remained ready on ports 3002 and 3003.
