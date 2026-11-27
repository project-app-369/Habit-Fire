# Habit Fire

> **Completion-first habit & task engine with a dark-forge RPG/pixel-art gamification loop.**

## Monorepo Structure

- `apps/web` — Next.js (App Router) Web & PWA client (`@habit-fire/web`)
- `apps/mobile` — Expo / React Native iOS & Android client (`@habit-fire/mobile`)
- `packages/core` — Shared domain models, Zod schemas, Flame Momentum Engine, XP/Combo math, and logical-date utilities (`@habit-fire/core`)
- `packages/db` — Drizzle ORM PostgreSQL schema & client (`@habit-fire/db`)

## Quick Start

```bash
# 1. Start PostgreSQL & Redis
docker compose up -d

# 2. Copy environment variables
cp .env.example .env

# 3. Install dependencies
pnpm install

# 4. Run unit tests & typecheck
pnpm test
pnpm typecheck

# 5. Start development servers
pnpm dev
```
