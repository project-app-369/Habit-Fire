# Codex languages and Vietnamese typography

The Codex edition supports Vietnamese (default) and English. Change language in the header, login screen or Profile settings. The selection persists in a cookie and local storage; server-rendered HTML uses the selected `lang`. Switching language updates React context without reloading, preserving unsaved fields and running focus state.

Navigation, tasks, habits, focus controls, traits, calendar captions, journey stages, settings, dialogs and feedback use the shared catalog. User-authored task names, habit names, chapter names, notes and identity statements remain as entered. Existing saved English chapter names are therefore retained.

## Implementation

- `apps/codex/src/lib/i18n/catalog.ts`: shared English/Vietnamese catalog, NFC normalization and named interpolation. Unknown content is preserved. Extend this catalog when adding interface copy.
- `apps/codex/src/components/i18n/LocaleProvider.tsx`: locale context, text rendering and accessible language selector.
- `apps/codex/src/app/layout.tsx`: initial cookie selection and document language.
- `apps/codex/src/app/fonts.css`: local Be Vietnam Pro body faces (400–700) and Noto Serif headings (400–700), with Vietnamese, Latin Extended and Latin unicode ranges.
- `apps/codex/public/ascend/fonts`: 15 WOFF2 subsets, 427,668 font bytes, with SIL OFL licenses. No runtime font service is required. Heading line heights accommodate Vietnamese accents; mobile controls retain touch spacing. The service-worker version was bumped and local fonts are eligible for caching.

## Validation

Workspace type checks and 87 tests passed (53 core, 27 database and 7 localization/font checks). The localization tests cover bidirectional labels, Unicode normalization, whitespace, interpolation, unknown content, generated counts, placeholder parity and real WOFF2 signatures/ranges.

Browser checks at 390px and 320px confirmed language switching, selection persistence after reload, Vietnamese accents, no horizontal page overflow, translated journey milestones and retention of an unsaved Vietnamese chapter-name draft across a switch to English. The draft was restored without saving; Vietnamese was restored as the selected language. No browser console errors were observed in the final check. These are browser viewport checks, not physical-device certification.

## Scope and continuation

Only `apps/codex` and documentation changed. `apps/web`, shared domain rules, database schemas and user records are unchanged. Additional languages require catalog entries and a locale option; automatic translation of user content is intentionally absent. Build output and temporary verification scripts stay ignored under `.build`/`.next-build`.
