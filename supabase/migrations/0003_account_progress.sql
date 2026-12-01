-- Tawar Dong! · account-wide progress (story mode) + Mode Juragan haggling
--
-- Run AFTER 0001 and 0002. Paste the whole file into the Supabase SQL editor and run it once
-- (safe to run again).
--
-- juragan_players is the account table for the whole game (one row per Google account).
-- Story-mode progress (best grade + badges per level, and the unlock-all cheat) is saved per account
-- so it follows the player to any device. It's not competitive (no story leaderboard), so progress
-- made as a guest on this browser is merged in when they sign in.

alter table public.juragan_players
  add column if not exists unlock_all boolean not null default false;

create table if not exists public.tawar_story_progress (
  player_id uuid not null references public.juragan_players (id) on delete cascade,
  seller_id text not null check (seller_id ~ '^[a-z-]{1,40}$'),
  best_grade text check (best_grade in ('S', 'A', 'B', 'C', 'D')),
  badges text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (player_id, seller_id)
);

alter table public.tawar_story_progress enable row level security;
revoke all on public.tawar_story_progress from anon, authenticated;
grant select, insert, update, delete on public.tawar_story_progress to service_role;

-- Keep the best grade (S best … D worst) and the union of badges.
create or replace function public.tawar_save_story(p_player uuid, p_seller text, p_grade text, p_badges text[])
returns void
language sql
set search_path = public
as $$
  insert into public.tawar_story_progress as p (player_id, seller_id, best_grade, badges)
  values (p_player, p_seller, p_grade, coalesce(p_badges, '{}'))
  on conflict (player_id, seller_id) do update set
    best_grade = case
      when excluded.best_grade is null then p.best_grade
      when p.best_grade is null then excluded.best_grade
      when position(excluded.best_grade in 'SABCD') < position(p.best_grade in 'SABCD') then excluded.best_grade
      else p.best_grade
    end,
    badges = (select coalesce(array_agg(distinct b order by b), '{}') from unnest(p.badges || excluded.badges) as b),
    updated_at = now();
$$;

revoke all on function public.tawar_save_story(uuid, text, text, text[]) from public, anon, authenticated;
grant execute on function public.tawar_save_story(uuid, text, text, text[]) to service_role;

-- Haggling in Mode Juragan spends energy when the haggle starts ('haggle' ledger lines, cash 0).
alter table public.juragan_ledger drop constraint if exists juragan_ledger_reason_check;
alter table public.juragan_ledger
  add constraint juragan_ledger_reason_check check (reason in ('start', 'buy', 'sell', 'order', 'adjust', 'haggle'));
