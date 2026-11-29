# ASCEND · Codex Edition

Supports **Tiếng Việt / English** through the header selector, login screen and Profile settings. Local Be Vietnam Pro and Noto Serif fonts cover Vietnamese accents. See [language implementation and checks](../../docs/CODEX-I18N.md).

Independent Next.js app implementing the supplied ASCEND concept: amethyst surfaces, lavender edges, serif headings, a faceted crystal, illustrated landscape and avatar, XP, focus quests, consistency history, trait radar and chapter milestones.

The concept palette now follows the dominant trait returned by the appearance API. The trait profile uses a compact portrait and an aligned radar with calendar-month comparison; see [mobile UX review and flow checks](../../docs/ASCEND-MOBILE-QA.md).

## Run

From the repository root:

```sh
pnpm install --frozen-lockfile
# Copy .env.example to apps/codex/.env.local and set DATABASE_URL.
pnpm db:migrate
pnpm dev:codex
```

Open **http://localhost:3002**. The local environment was copied from the existing web app for this workspace only; `.env.local` is ignored and never committed. For a fresh checkout, create it as above. Existing local accounts can sign in, including the seeded demo account described in the root README.

```sh
pnpm build:codex
pnpm --filter @habit-fire/codex start
```

For a production build while the dev server is running, set `NEXT_BUILD_DIR=.next-build` for the build command to keep outputs separate. Start with the same variable if serving that build.

## Separation

- `apps/codex`: own routes, API adapters, components, styling, assets, manifest and configuration; package `@habit-fire/codex`.
- `apps/web`: preceding application preserved unchanged by this split.
- `packages/core`, `packages/db`, `packages/motion`: shared rules, persistence and milestone compositions. Both apps read the same data when configured with the same database. Use a separate database if separate account data is desired.
- Codex uses cookie `ascend_session`, namespaced local state and `ascend-*` service-worker caches. Signing out of Codex does not revoke the other app's separately issued session. Both origins still represent the same shared account/data.

## Screens

1. **Hôm nay**: illustrated welcome, earned level/XP, crystal card, daily work and focus entry in one consistent layout. Minimal mode has been removed.
2. **Tasks**: functional focus quest sourced from available tasks, real timer controls, existing lists/editors/completion actions.
3. **Habits**: year/week/month/custom periods, full-width cards, two-column grid or title-only list selected by bottom icons. Streaks use horizontally scrolling weekly dot columns. Check-ins update the selected card immediately and reconcile with the server without replacing the list. Tap a habit for editing, notes, archive/delete and focus controls. Flat icons support custom colors; emoji remain available. See [interaction design and validation](../../docs/CODEX-INTERACTION-DESIGN.md).
4. **Traits**: decorative avatar, actual name/level, activity-derived build, eight-axis radar and recorded-action evidence. No sample scores are injected.
5. **Hành trình**: landscape, evidence-driven milestone cards and the full eight-stage development cycle, recovery, review and next chapter.

Profile/settings and detailed streak history remain available through the header avatar and consistency panel. Desktop uses left navigation; phones use the concept's five-item bottom navigation. Accessibility focus states, reduced motion and existing Remotion celebration handling remain enabled.

Assets and exact image-generation prompts: [public/ascend/ASSETS.md](public/ascend/ASSETS.md). Implementation/change record: [../../docs/ASCEND-IMPLEMENTATION.md](../../docs/ASCEND-IMPLEMENTATION.md).
