-- Tawar Dong! · Mode Juragan · leaderboard
--
-- Run AFTER 0003. Paste the whole file into the Supabase SQL editor and run it once
-- (safe to run again).
--
-- One read-only function that lists this season's players who have made at least one trade,
-- with their cash, goods and when they bought the motor. The game server values the goods at
-- today's buyback prices and sorts the board; player ids never reach the browser.

create or replace function public.juragan_leaderboard(p_season text)
returns table (player_id uuid, display_name text, cash bigint, goal_reached_at timestamptz, inventory jsonb)
language sql
stable
set search_path = public
as $$
  select
    s.player_id,
    p.display_name,
    s.cash,
    s.goal_reached_at,
    coalesce(
      (select jsonb_object_agg(i.item, i.qty)
         from public.juragan_inventory i
        where i.player_id = s.player_id and i.season_id = s.season_id and i.qty > 0),
      '{}'::jsonb
    ) as inventory
  from public.juragan_player_state s
  join public.juragan_players p on p.id = s.player_id
  where s.season_id = p_season
    -- Hidden until their first trade (people who only signed in once don't clutter the board).
    and exists (
      select 1 from public.juragan_ledger l
       where l.player_id = s.player_id and l.season_id = s.season_id and l.reason in ('buy', 'sell')
    );
$$;

revoke all on function public.juragan_leaderboard(text) from public, anon, authenticated;
grant execute on function public.juragan_leaderboard(text) to service_role;
