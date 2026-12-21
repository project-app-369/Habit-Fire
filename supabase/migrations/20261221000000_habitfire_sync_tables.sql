-- Habit Fire cloud copy: one row per account holding the same gzip+base64 JSON document the app keeps in localStorage.
create table if not exists public.hf_user_docs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data text,
  saved_at text,
  goal text,
  updated_at timestamptz not null default now(),
  constraint hf_user_docs_size check (coalesce(length(data), 0) <= 1500000 and coalesce(length(goal), 0) <= 600000)
);

create table if not exists public.hf_leaderboard (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(name) <= 80),
  photo text check (photo is null or length(photo) <= 1000),
  days jsonb not null default '{}'::jsonb,
  poms jsonb not null default '{}'::jsonb,
  total_sec bigint not null default 0,
  total_poms integer not null default 0,
  updated_at timestamptz not null default now()
);

create or replace function public.hf_touch() returns trigger language plpgsql
set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists hf_user_docs_touch on public.hf_user_docs;
create trigger hf_user_docs_touch before insert or update on public.hf_user_docs for each row execute function public.hf_touch();
drop trigger if exists hf_leaderboard_touch on public.hf_leaderboard;
create trigger hf_leaderboard_touch before insert or update on public.hf_leaderboard for each row execute function public.hf_touch();

alter table public.hf_user_docs enable row level security;
alter table public.hf_leaderboard enable row level security;

-- Each person reads and writes only their own document.
create policy hf_user_docs_select on public.hf_user_docs for select to authenticated using ((select auth.uid()) = user_id);
create policy hf_user_docs_insert on public.hf_user_docs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy hf_user_docs_update on public.hf_user_docs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy hf_user_docs_delete on public.hf_user_docs for delete to authenticated using ((select auth.uid()) = user_id);

-- Leaderboard: every signed-in account can read all rows, each writes only its own.
create policy hf_leaderboard_select on public.hf_leaderboard for select to authenticated using (true);
create policy hf_leaderboard_insert on public.hf_leaderboard for insert to authenticated with check ((select auth.uid()) = user_id);
create policy hf_leaderboard_update on public.hf_leaderboard for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy hf_leaderboard_delete on public.hf_leaderboard for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.hf_user_docs, public.hf_leaderboard from anon;
