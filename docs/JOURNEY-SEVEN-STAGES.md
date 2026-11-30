# Seven-stage Journey

This replaces the earlier eight-stage Journey in both Codex interfaces.

| Order | Stage | Behaviour |
| --- | --- | --- |
| 1 | Khát vọng / Aspiration | Define identity, linked traits and an action target. |
| 2 | Cảm hứng / Inspiration | Save a quote, role model or HTTPS image. |
| 3 | Động lực / Motivation | Save the reason and a small next action. |
| 4 | Kỷ luật / Discipline | Complete actual linked tasks/habits and focus work. |
| 5 | Bền bỉ / Perseverance | See accumulation and return records; action evidence gates progress. |
| 6 | Phục hồi / Recovery | At any unfinished stage, choose a return action and future time. Committing returns to Discipline. |
| 7 | Thành tựu / Achievement | Reach the linked-action target and write a review; the next chapter starts at Aspiration. |

Recovery is available whenever needed rather than a compulsory failure step. A goal that has enough evidence can proceed from Perseverance to its review. Entering Achievement does not mark a chapter complete: the review action still validates identity, traits and actual completions. Removed the Acceleration stage and its seven-day/challenge prerequisite.

## Existing data

Legacy `resilience` chapters are presented as `recovery`; legacy `acceleration` chapters are presented as `persistence`. This applies to active chapters and archived history. Plans, evidence, dates, reviews and the old optional challenge field are retained. Read normalization does not change the row version or write to the database; the next successful command persists the canonical document with the existing optimistic concurrency guard. No database migration is required.

The legacy web consumer was adjusted to the same stage keys so the shared model remains type-safe, without changing its visual style.

## Scrolling

Both Codex layouts import `scrollbars.css`. The stylesheet hides scrollbar chrome across pages, sheets, lists and horizontal strips using `scrollbar-width: none` and WebKit scrollbar rules. It does not change overflow, intercept wheel/touch events, or disable native scrolling. Keyboard navigation remains available for dense history/calendar controls.

## Validation

- Workspace typecheck and all 105 tests passed: 55 core, 34 database and 16 Codex.
- Both Codex production builds passed in isolated `.next-build` directories.
- At 375px, both interfaces displayed exactly the seven Vietnamese stage labels in order, with no horizontal page overflow.
- Mouse scrolling moved the document to `scrollY: 812` in each interface while computed scrollbar width remained `none`.
- An isolated QA account completed the new planning gates, recovery/return, evidence-based review and Chapter 2 restart at Aspiration. The original version's Recovery form also rendered correctly.
- Tests cover legacy-stage normalization without data mutation, persistence on the next command and concurrent version rejection.

Codex 2 runs at <http://localhost:3002> on `codex/v2-productivity`. The original runs at <http://localhost:3003> from `.build/codex-original` on `codex/original-journey`. The paired launcher now uses the updated original remote branch when preparing a fresh checkout. Existing local edits and user data are preserved.
