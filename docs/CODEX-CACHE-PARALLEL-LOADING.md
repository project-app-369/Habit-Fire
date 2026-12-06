# Codex resource loading and cache policy — 2026-12-06

Implemented on both Codex branches. Claude checkouts and services were not changed.

## What loads concurrently

The root client provider starts independent requests together before child passive effects: appearance, trait catalog, profile/preferences, focus summary and rewards. Today state starts first on Today/Habits. Existing consumers share the same in-flight promise. The application's existing database aggregates already run independent SQL reads through `Promise.all`.

Habit history still waits for the user's effective day from Today state; this respects the user's timezone and custom day boundary. It must not guess the calendar range from the browser clock. Essential Be Vietnam Pro 400 Latin and Vietnamese font subsets are preloaded in parallel with page resources. Task editor and optional motion remain deferred.

## Cache layers

| Resource | Browser | Redis | Notes |
| --- | --- | --- | --- |
| Trait catalog | Memory + validated localStorage, up to 5 minutes | 5 minutes | Partitioned by session in browser, authenticated user on server |
| Appearance/theme | Memory 30 seconds; existing last-painted theme storage | 30 seconds | Changes invalidate caches |
| Profile/preferences | Memory 10 seconds | Not cached | No profile/task-note snapshots on disk |
| Tasks, habits | Memory 10 seconds | Not cached | Mutations invalidate reads |
| Traits, activity, habit history | Memory 20 seconds | 20 seconds | Keys include requested range/query |
| Projects | Memory 60 seconds | 60 seconds | User-specific |
| Today, rewards/XP, focus, journey/version, auth | In-flight sharing only | Not cached | Fresh authoritative responses |
| Public fonts/images/assets | HTTP: 1 day, stale-while-revalidate 7 days | Not needed | Production worker refreshes non-hashed assets in background |
| Hashed Next.js JS/CSS | Browser/production worker cache-first | Not needed | URL changes invalidate; worker retains at most 160 assets |

Non-catalog short caches expire no later than the next minute boundary. These are maximum lifetimes, not forced delays.

## Invalidation and isolation

- Browser scope is an opaque SHA-256 digest of the server-side session token; the token itself is never exposed to JavaScript or localStorage. Completed responses are capped at 80 memory entries. Logout/account change clears the previous browser scope.
- Any API mutation clears client cache before starting and after settling. A generation check rejects stale in-flight results. Same-origin tabs receive a storage invalidation signal; returning focus clears cache so changes from another app/origin are refreshed.
- Redis responses use `ascend:codex:resources:v1:<userId>` keys shared by Full and Minimalism. Authentication is checked before every server lookup. Protected writes increment that user's generation before and after handling. An atomic Lua comparison prevents a pre-mutation read from repopulating the new generation.
- Redis is optional, configured with `REDIS_URL`. Connection/command timeouts and a 15-second circuit backoff prevent repeated stalls. Redis failure falls back to PostgreSQL. Invalidation is best-effort during an outage; bounded TTLs limit aging of cached summaries. Balances, Today readiness, sessions and journey versions remain outside Redis.
- The production service worker caches only public assets and a generic offline page. It never stores authenticated HTML or API bodies, never caches failed/redirected asset responses, and removes only its own older Codex cache namespaces.

## Verification

- Redis local `PING` returned `PONG`. Real HTTP checks proved a shared `HIT` across ports 3002/3003, a `MISS` after mutation, separate results for two synthetic users, and a 401 for an unauthenticated cache read. Synthetic users were removed afterward with identity guards.
- Browser network events on Minimalism showed Today/appearance/profile/focus/rewards starting within 0–1ms of one another; habit/task reads followed at 4–5ms. History began after Today resolved, as required. These figures measure request start spacing, not full-page load time.
- After a document reload, the catalog needed no network request, confirming persisted catalog reuse. Returning from Tasks to Habits reused cached history. Both mobile pages rendered all four existing habits without horizontal overflow or unexpected console errors.
- Production builds and TypeScript checks passed on both versions. Regression suites: 36 Minimalism, 38 Full. Tests cover session isolation, validated/expired/corrupt disk data, write invalidation, late reads, authoritative endpoints, Redis generations/outage fallback, and service-worker navigation/API privacy.
- Full task/habit/focus/journey API workflow audit passed on both ports with Redis enabled.
- Dependency setup uses shared workspace junctions. The paired launcher now also ensures package-level core/db/motion dependency junctions, avoiding missing Remotion resolution in the Full checkout.

No production LCP/CLS or percentage speed improvement is claimed. Redis client APIs were checked against the [official ioredis documentation](https://github.com/redis/ioredis#readme).
