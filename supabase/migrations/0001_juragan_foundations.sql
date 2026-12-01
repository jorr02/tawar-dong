-- Tawar Dong! · Mode Juragan · step 1: foundations
--
-- Paste this whole file into the Supabase SQL editor and run it once.
-- It is safe to run again (everything is "if not exists" / "or replace").
--
-- Security model
--   * Row Level Security is ON for every table, with NO policies: the browser keys
--     (anon / publishable) can't read or write anything.
--   * Only the game's server touches these tables, using the secret (service role) key.
--   * Money and energy only change through juragan_apply(), which locks the player's row,
--     checks energy and cash, updates them and writes a ledger line in one transaction.
--     Each action has an idempotency key, so a retried request can't apply twice.

-- ---------- Tables ----------

create table if not exists public.juragan_players (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 16),
  created_at timestamptz not null default now()
);

-- One season per calendar month (Asia/Jakarta). Everything per season is wiped by starting a new one.
create table if not exists public.juragan_seasons (
  id text primary key check (id ~ '^\d{4}-\d{2}$'), -- e.g. '2026-12'
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at)
);

create table if not exists public.juragan_player_state (
  player_id uuid not null references public.juragan_players (id) on delete cascade,
  season_id text not null references public.juragan_seasons (id),
  cash bigint not null default 100000 check (cash >= 0),
  energy integer not null default 30 check (energy >= 0),
  energy_updated_at timestamptz not null default now(),
  goal_reached_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (player_id, season_id)
);

-- Every rupiah that moves. Summing cash_delta per player and season gives their cash.
create table if not exists public.juragan_ledger (
  id bigint generated always as identity primary key,
  player_id uuid not null,
  season_id text not null,
  idempotency_key text not null check (char_length(idempotency_key) between 1 and 120),
  cash_delta bigint not null,
  energy_cost integer not null default 0 check (energy_cost >= 0),
  reason text not null check (reason in ('start', 'buy', 'sell', 'order', 'adjust')),
  meta jsonb not null default '{}'::jsonb,
  cash_after bigint not null,
  created_at timestamptz not null default now(),
  foreign key (player_id, season_id) references public.juragan_player_state (player_id, season_id) on delete cascade,
  unique (player_id, idempotency_key)
);

create index if not exists juragan_ledger_player_season_idx
  on public.juragan_ledger (player_id, season_id, created_at desc);

-- ---------- Lock down: RLS on, no policies, no browser access ----------

alter table public.juragan_players enable row level security;
alter table public.juragan_seasons enable row level security;
alter table public.juragan_player_state enable row level security;
alter table public.juragan_ledger enable row level security;

revoke all on public.juragan_players, public.juragan_seasons, public.juragan_player_state, public.juragan_ledger
  from anon, authenticated;
grant select, insert, update, delete on public.juragan_players, public.juragan_seasons, public.juragan_player_state, public.juragan_ledger
  to service_role;

-- ---------- The only way money and energy change ----------
--
-- Energy refills by 1 every p_refill_seconds, up to p_max_energy. It is stored as a value plus
-- the time it was last counted (energy_updated_at), and counted up here on each action.
-- The same formula lives in src/lib/juragan/energy.ts for display.

create or replace function public.juragan_apply(
  p_player uuid,
  p_season text,
  p_key text,
  p_cash_delta bigint,
  p_energy_cost integer,
  p_reason text,
  p_meta jsonb,
  p_max_energy integer,
  p_refill_seconds integer
)
returns table (ok boolean, error text, cash bigint, energy integer, energy_updated_at timestamptz)
language plpgsql
set search_path = public
as $$
#variable_conflict use_column
declare
  s public.juragan_player_state%rowtype;
  v_now timestamptz := now();
  v_gained integer;
  v_energy integer;
  v_anchor timestamptz;
begin
  if p_energy_cost < 0 or p_refill_seconds <= 0 or p_max_energy <= 0 then
    return query select false, 'bad_input'::text, null::bigint, null::integer, null::timestamptz;
    return;
  end if;

  -- Lock the player's row so concurrent actions run one after another.
  select * into s from public.juragan_player_state ps
    where ps.player_id = p_player and ps.season_id = p_season
    for update;
  if not found then
    return query select false, 'no_state'::text, null::bigint, null::integer, null::timestamptz;
    return;
  end if;

  -- Already applied (a retried request): return the current state, change nothing.
  if exists (select 1 from public.juragan_ledger l where l.player_id = p_player and l.idempotency_key = p_key) then
    return query select true, 'duplicate'::text, s.cash, s.energy, s.energy_updated_at;
    return;
  end if;

  -- Count energy up to now.
  if s.energy >= p_max_energy then
    v_energy := s.energy;
    v_anchor := v_now;
  else
    v_gained := floor(extract(epoch from (v_now - s.energy_updated_at)) / p_refill_seconds)::integer;
    v_energy := least(p_max_energy, s.energy + v_gained);
    if v_energy >= p_max_energy then
      v_anchor := v_now;
    else
      v_anchor := s.energy_updated_at + make_interval(secs => v_gained * p_refill_seconds);
    end if;
  end if;

  if v_energy < p_energy_cost then
    return query select false, 'no_energy'::text, s.cash, v_energy, v_anchor;
    return;
  end if;
  if s.cash + p_cash_delta < 0 then
    return query select false, 'no_cash'::text, s.cash, v_energy, v_anchor;
    return;
  end if;

  update public.juragan_player_state ps
    set cash = s.cash + p_cash_delta,
        energy = v_energy - p_energy_cost,
        energy_updated_at = v_anchor
    where ps.player_id = p_player and ps.season_id = p_season;

  insert into public.juragan_ledger (player_id, season_id, idempotency_key, cash_delta, energy_cost, reason, meta, cash_after)
    values (p_player, p_season, p_key, p_cash_delta, p_energy_cost, p_reason, coalesce(p_meta, '{}'::jsonb), s.cash + p_cash_delta);

  return query select true, null::text, s.cash + p_cash_delta, v_energy - p_energy_cost, v_anchor;
end;
$$;

revoke all on function public.juragan_apply(uuid, text, text, bigint, integer, text, jsonb, integer, integer)
  from public, anon, authenticated;
grant execute on function public.juragan_apply(uuid, text, text, bigint, integer, text, jsonb, integer, integer)
  to service_role;
