# Local PostgreSQL recovery — 2026-12-06

Both Codex apps rendered HTML but their data APIs returned 500 with `ECONNREFUSED` to localhost:5432. Docker Desktop's Linux engine was not running. An anonymous Profile response could still return HTTP 200 because a missing session token did not query PostgreSQL; checking that page alone was insufficient.

Docker Desktop was started and the existing `habit-fire-postgres` container resumed with its existing volume. No database was recreated, cleared or migrated in this repair.

Changes applied to Codex Full and Minimalism:

- `scripts/dev-codex-pair.ps1` checks PostgreSQL and the required Codex schema before reporting success. When necessary it locates Docker CLI outside PATH, starts Docker Desktop, resumes the existing PostgreSQL container, and waits for readiness. It starts a Compose PostgreSQL service only when that container does not exist. It never removes volumes or resets the database.
- `scripts/check-codex-db.mjs` makes read-only queries against the configured Codex database without printing credentials.
- `/api/health` checks the database and required schema and returns 503 on failure. It does not expose connection details or user data, and is never cached.
- Profile catches session-query connection failures and offers a retry instead of the generic application exception.
- New database connections use a five-second connection timeout.

The two Codex servers alone were restarted to load the connection setting. Claude source folders and servers were not modified. Existing user data and timer storage were preserved.

Validation: readiness reported `status: ok, database: ready` on ports 3002 and 3003. Both existing browser tabs loaded account data after reload. Regression tests cover healthy and unavailable database responses, including non-disclosure of private connection errors. Both production builds and final type checks are recorded in `.build/db-recovery-*` logs.

Run both versions from `E:\PROJECTS\HabitFire`:

```powershell
.\scripts\dev-codex-pair.ps1
```

Codex Minimalism: http://localhost:3002. Codex Full: http://localhost:3003.
