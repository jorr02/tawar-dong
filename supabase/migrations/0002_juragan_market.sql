-- Tawar Dong! · Mode Juragan · step 2: markets and quick trades
--
-- Run AFTER 0001_juragan_foundations.sql. Paste the whole file into the Supabase SQL editor
-- and run it once (safe to run again).
--
-- Adds the gudang (inventory) and juragan_trade(): one locked transaction that checks energy,
-- cash, today's stock/demand and the gudang, then moves money and goods and writes the ledger.
-- Prices come from the game server (src/lib/juragan/market.ts); the browser never sends them.

create table if not exists public.juragan_inventory (
  player_id uuid not null,
  season_id text not null,
  item text not null check (item ~ '^[a-z_]{1,40}$'),
  qty integer not null default 0 check (qty >= 0),
  -- What the player paid in total for the units they hold (for "average paid").
  cost_total bigint not null default 0 check (cost_total >= 0),
  updated_at timestamptz not null default now(),
  primary key (player_id, season_id, item),
  foreign key (player_id, season_id) references public.juragan_player_state (player_id, season_id) on delete cascade
);

alter table public.juragan_inventory enable row level security;
revoke all on public.juragan_inventory from anon, authenticated;
grant select, insert, update, delete on public.juragan_inventory to service_role;

-- Counting today's stock and demand reads the ledger by day, place and item.
create index if not exists juragan_ledger_day_idx
  on public.juragan_ledger (player_id, season_id, reason, (meta ->> 'day'), (meta ->> 'place'), (meta ->> 'item'));

create or replace function public.juragan_trade(
  p_player uuid,
  p_season text,
  p_key text,
  p_side text,          -- 'buy' | 'sell'
  p_item text,
  p_qty integer,
  p_unit_price bigint,  -- set by the server from the day's market
  p_place text,
  p_day text,           -- market day 'YYYY-MM-DD' (starts 05:00 WIB)
  p_daily_limit integer, -- today's stock (buy) or demand (sell) at this place; null = no limit
  p_energy_cost integer,
  p_max_energy integer,
  p_refill_seconds integer,
  p_goal_item text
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
  v_total bigint;
  v_used integer;
  v_inv public.juragan_inventory%rowtype;
  v_cash_delta bigint;
begin
  if p_side not in ('buy', 'sell') or p_qty < 1 or p_qty > 100 or p_unit_price <= 0
     or p_energy_cost < 0 or p_refill_seconds <= 0 or p_max_energy <= 0 then
    return query select false, 'bad_input'::text, null::bigint, null::integer, null::timestamptz;
    return;
  end if;

  select * into s from public.juragan_player_state ps
    where ps.player_id = p_player and ps.season_id = p_season
    for update;
  if not found then
    return query select false, 'no_state'::text, null::bigint, null::integer, null::timestamptz;
    return;
  end if;

  if exists (select 1 from public.juragan_ledger l where l.player_id = p_player and l.idempotency_key = p_key) then
    return query select true, 'duplicate'::text, s.cash, s.energy, s.energy_updated_at;
    return;
  end if;

  -- Count energy up to now (same formula as juragan_apply and src/lib/juragan/energy.ts).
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

  v_total := p_unit_price * p_qty;
  v_cash_delta := case when p_side = 'buy' then -v_total else v_total end;
  if s.cash + v_cash_delta < 0 then
    return query select false, 'no_cash'::text, s.cash, v_energy, v_anchor;
    return;
  end if;

  -- Today's stock (buy) or demand (sell) at this place, counted from the ledger under the lock.
  if p_daily_limit is not null then
    select coalesce(sum((l.meta ->> 'qty')::integer), 0) into v_used
      from public.juragan_ledger l
      where l.player_id = p_player and l.season_id = p_season and l.reason = p_side
        and l.meta ->> 'day' = p_day and l.meta ->> 'place' = p_place and l.meta ->> 'item' = p_item;
    if v_used + p_qty > p_daily_limit then
      return query select false, 'limit'::text, s.cash, v_energy, v_anchor;
      return;
    end if;
  end if;

  -- Goods: sell needs enough in the gudang.
  select * into v_inv from public.juragan_inventory i
    where i.player_id = p_player and i.season_id = p_season and i.item = p_item
    for update;
  if p_side = 'sell' and (not found or v_inv.qty < p_qty) then
    return query select false, 'no_stock'::text, s.cash, v_energy, v_anchor;
    return;
  end if;

  if p_side = 'buy' then
    insert into public.juragan_inventory as i (player_id, season_id, item, qty, cost_total, updated_at)
      values (p_player, p_season, p_item, p_qty, v_total, v_now)
      on conflict (player_id, season_id, item)
      do update set qty = i.qty + excluded.qty, cost_total = i.cost_total + excluded.cost_total, updated_at = v_now;
  else
    update public.juragan_inventory i
      set qty = v_inv.qty - p_qty,
          cost_total = case when v_inv.qty - p_qty = 0 then 0
                            else v_inv.cost_total - round(v_inv.cost_total::numeric * p_qty / v_inv.qty)::bigint end,
          updated_at = v_now
      where i.player_id = p_player and i.season_id = p_season and i.item = p_item;
  end if;

  update public.juragan_player_state ps
    set cash = s.cash + v_cash_delta,
        energy = v_energy - p_energy_cost,
        energy_updated_at = v_anchor,
        goal_reached_at = case when p_side = 'buy' and p_item = p_goal_item then coalesce(s.goal_reached_at, v_now)
                               else s.goal_reached_at end
    where ps.player_id = p_player and ps.season_id = p_season;

  insert into public.juragan_ledger (player_id, season_id, idempotency_key, cash_delta, energy_cost, reason, meta, cash_after)
    values (
      p_player, p_season, p_key, v_cash_delta, p_energy_cost, p_side,
      jsonb_build_object('item', p_item, 'qty', p_qty, 'place', p_place, 'day', p_day, 'unit_price', p_unit_price),
      s.cash + v_cash_delta
    );

  return query select true, null::text, s.cash + v_cash_delta, v_energy - p_energy_cost, v_anchor;
end;
$$;

revoke all on function public.juragan_trade(uuid, text, text, text, text, integer, bigint, text, text, integer, integer, integer, integer, text)
  from public, anon, authenticated;
grant execute on function public.juragan_trade(uuid, text, text, text, text, integer, bigint, text, text, integer, integer, integer, integer, text)
  to service_role;
