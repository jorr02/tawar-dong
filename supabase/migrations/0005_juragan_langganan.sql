-- Tawar Dong! · Mode Juragan · langganan (relationships) and character memory
--
-- Run AFTER 0004. Paste the whole file into the Supabase SQL editor and run it once
-- (safe to run again).
--
-- One row per player, season and character: relationship points and what happened last time.
-- Points only change through juragan_relate(), which is idempotent per event key, so a retried
-- request can't count twice. Everything is per season, so a new month starts everyone at "Baru".

create table if not exists public.juragan_relationships (
  player_id uuid not null,
  season_id text not null,
  place text not null check (place ~ '^[a-z-]{1,40}$'),
  points integer not null default 0 check (points >= 0),
  deals integer not null default 0 check (deals >= 0),
  haggles integer not null default 0 check (haggles >= 0),
  -- Memory: the last thing that happened with this character.
  last_side text check (last_side in ('buy', 'sell')),
  last_item text,
  last_qty integer,
  last_price bigint,
  last_outcome text check (last_outcome in ('deal', 'no_deal', 'walked_away', 'angry')),
  last_at timestamptz,
  primary key (player_id, season_id, place),
  foreign key (player_id, season_id) references public.juragan_player_state (player_id, season_id) on delete cascade
);

create table if not exists public.juragan_relationship_events (
  player_id uuid not null,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  primary key (player_id, idempotency_key)
);

alter table public.juragan_relationships enable row level security;
alter table public.juragan_relationship_events enable row level security;
revoke all on public.juragan_relationships from anon, authenticated;
revoke all on public.juragan_relationship_events from anon, authenticated;
grant select, insert, update, delete on public.juragan_relationships to service_role;
grant select, insert, update, delete on public.juragan_relationship_events to service_role;

create or replace function public.juragan_relate(
  p_player uuid,
  p_season text,
  p_place text,
  p_key text,
  p_points integer,   -- can be negative; points never go below 0
  p_deal boolean,
  p_haggle boolean,
  p_side text,
  p_item text,
  p_qty integer,
  p_price bigint,
  p_outcome text
)
returns boolean       -- false = this event was already counted
language plpgsql
set search_path = public
as $$
#variable_conflict use_column
begin
  insert into public.juragan_relationship_events (player_id, idempotency_key)
    values (p_player, p_key)
    on conflict do nothing;
  if not found then
    return false;
  end if;

  insert into public.juragan_relationships as r
    (player_id, season_id, place, points, deals, haggles, last_side, last_item, last_qty, last_price, last_outcome, last_at)
  values (
    p_player, p_season, p_place, greatest(0, p_points),
    case when p_deal then 1 else 0 end, case when p_haggle then 1 else 0 end,
    p_side, p_item, p_qty, p_price, p_outcome, now()
  )
  on conflict (player_id, season_id, place) do update set
    points = greatest(0, r.points + p_points),
    deals = r.deals + case when p_deal then 1 else 0 end,
    haggles = r.haggles + case when p_haggle then 1 else 0 end,
    last_side = excluded.last_side,
    last_item = excluded.last_item,
    last_qty = excluded.last_qty,
    last_price = excluded.last_price,
    last_outcome = excluded.last_outcome,
    last_at = excluded.last_at;
  return true;
end;
$$;

revoke all on function public.juragan_relate(uuid, text, text, text, integer, boolean, boolean, text, text, integer, bigint, text)
  from public, anon, authenticated;
grant execute on function public.juragan_relate(uuid, text, text, text, integer, boolean, boolean, text, text, integer, bigint, text)
  to service_role;
