# Deploying Habit Fire

The web app serves both the website and the API, so a beta needs two things: a PostgreSQL database and a host for the Next.js app. The mobile app then points at that host.

## 1. Database (Neon or Supabase, free tier is enough)

1. Create a Postgres project and copy its connection string (with `?sslmode=require`).
2. From your computer, run the migrations against it:

   ```bash
   DATABASE_URL="postgresql://…?sslmode=require" pnpm db:migrate
   ```

   Run this again after every schema change (`pnpm db:generate` creates a new migration from `packages/db/src/schema.ts`).

## 2. Web app on Vercel

1. Push the repository to GitHub and import it in Vercel.
2. Set **Root Directory** to `apps/web` and **Build Command** to `cd ../.. && pnpm turbo run build --filter=@habit-fire/web` (this builds `core` and `db` first).
3. Add the environment variable `DATABASE_URL` (the Neon/Supabase string). For serverless, prefer the provider's **pooled** connection string.
4. Deploy. Visit `https://<your-app>.vercel.app`, create an account, and on a phone use "Add to Home Screen" to install the PWA.

Any Node host works too (Railway, Fly.io, a VPS): `pnpm install && pnpm build`, then `pnpm --filter @habit-fire/web start` with `DATABASE_URL` set.

## GitHub Pages (no server, data in the browser)

`.github/workflows/pages.yml` (runs from `main`) publishes one Pages site: the landing page (`site/`) at https://project-app-369.github.io/Habit-Fire/ and this edition, built from branch `feat/minimal-github-pages`, at https://project-app-369.github.io/Habit-Fire/minimal/ (`/minmal/` redirects there). After pushing app changes, run the workflow again (Actions → Deploy site to GitHub Pages → Run workflow).

- There is no database server. The same services run in the browser on [PGlite](https://pglite.dev) (Postgres in WebAssembly), and all data is one JSON document in `localStorage` (key `habitfire:data`), saved after every change. Settings → "Data on this device" downloads, loads or erases that JSON file.
- Each browser is its own account, created on the first visit. Clearing site data erases it, so download a backup first.
- Build it locally: `pnpm turbo run build --filter=@habit-fire/web^...` then `NEXT_PUBLIC_BASE_PATH=/Habit-Fire/minimal pnpm --filter @habit-fire/web build:pages` (output in `apps/web/out`). The script bundles the SQL migrations into `src/local/migrations.gen.ts`, so commit that file after adding a migration.
- Pages source stays **GitHub Actions**; deploys only run from `main` (environment rule).

## 3. Mobile app

1. In `apps/mobile/.env` set `EXPO_PUBLIC_API_URL=https://<your-app>.vercel.app`.
2. For testers on Expo Go: `pnpm --filter @habit-fire/mobile dev` and share the QR code.
3. For store builds, install EAS (`npm i -g eas-cli`), run `eas build:configure` in `apps/mobile`, then `eas build --platform android` / `ios`. Bundle id and package are `dev.habitfire.app` in `app.json`; change them to your own before publishing.

## Checklist before inviting testers

- [ ] `pnpm typecheck && pnpm test && pnpm build` pass (CI does this on every push)
- [ ] Migrations applied to the production database
- [ ] You can register, complete a habit, and see XP on both web and phone
- [ ] Timezone is set correctly in Profile → Settings (it is detected at sign-up)
