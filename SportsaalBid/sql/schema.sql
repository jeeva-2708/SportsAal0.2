-- SportsaalBid live cricket auction — Supabase schema.
-- Everyone can READ league data (teams, players, live bidding) so the team view, big screen and
-- stream overlay work without logging in. All WRITES go through the functions below, which check a
-- secret key from the organizer link or the auctioneer link. Player phone numbers live in a separate
-- table that only those keys can read.

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists public.auc_leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.auc_league_keys (
  league_id uuid primary key references public.auc_leagues(id) on delete cascade,
  admin_key uuid not null default gen_random_uuid(),
  org_key uuid not null default gen_random_uuid()
);

create table if not exists public.auc_teams (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.auc_leagues(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  short text not null check (char_length(short) between 1 and 4),
  color text not null default '#c6f36b',
  key text check (key is null or key ~ '^[A-Z]$'),
  created_at timestamptz not null default now()
);
create unique index if not exists auc_teams_key_uq on public.auc_teams (league_id, key) where key is not null;
create index if not exists auc_teams_league_idx on public.auc_teams (league_id);

create table if not exists public.auc_players (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.auc_leagues(id) on delete cascade,
  no int not null,
  name text not null check (char_length(name) between 1 and 60),
  role text not null default 'Batsman',
  bat text,
  bowl text,
  base int not null default 0 check (base >= 0),
  photo text,
  stats jsonb not null default '{}'::jsonb,
  history jsonb not null default '[]'::jsonb,
  status text not null default 'available' check (status in ('available', 'live', 'sold', 'unsold')),
  price int not null default 0,
  team_id uuid references public.auc_teams(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (league_id, no)
);
create index if not exists auc_players_league_idx on public.auc_players (league_id);
create index if not exists auc_players_team_idx on public.auc_players (team_id);

create table if not exists public.auc_player_private (
  player_id uuid primary key references public.auc_players(id) on delete cascade,
  league_id uuid not null references public.auc_leagues(id) on delete cascade,
  phone text,
  cricheroes text
);
create unique index if not exists auc_private_phone_uq on public.auc_player_private (league_id, phone) where phone is not null and phone <> '';

create table if not exists public.auc_live (
  league_id uuid primary key references public.auc_leagues(id) on delete cascade,
  player_id uuid references public.auc_players(id) on delete set null,
  bid int not null default 0,
  log jsonb not null default '[]'::jsonb,
  phase text not null default 'idle' check (phase in ('idle', 'bidding', 'hammer', 'sold', 'unsold')),
  ends_at timestamptz,
  paused boolean not null default false,
  remaining_ms int not null default 0,
  result jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- row level security: public read, no direct writes ----------
alter table public.auc_leagues enable row level security;
alter table public.auc_league_keys enable row level security;
alter table public.auc_teams enable row level security;
alter table public.auc_players enable row level security;
alter table public.auc_player_private enable row level security;
alter table public.auc_live enable row level security;

drop policy if exists "auc read leagues" on public.auc_leagues;
create policy "auc read leagues" on public.auc_leagues for select to anon, authenticated using (true);
drop policy if exists "auc read teams" on public.auc_teams;
create policy "auc read teams" on public.auc_teams for select to anon, authenticated using (true);
drop policy if exists "auc read players" on public.auc_players;
create policy "auc read players" on public.auc_players for select to anon, authenticated using (true);
drop policy if exists "auc read live" on public.auc_live;
create policy "auc read live" on public.auc_live for select to anon, authenticated using (true);
-- auc_league_keys and auc_player_private have no policies: unreadable except through the functions.

revoke insert, update, delete on public.auc_leagues, public.auc_teams, public.auc_players, public.auc_live from anon, authenticated;
revoke all on public.auc_league_keys, public.auc_player_private from anon, authenticated;

-- ---------- helpers ----------
create or replace function public._auc_require(p_league uuid, p_key uuid, p_need text)
returns text language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  select case when k.admin_key = p_key then 'admin' when k.org_key = p_key then 'org' end
    into r from auc_league_keys k where k.league_id = p_league;
  if r is null or (p_need = 'admin' and r <> 'admin') then
    raise exception 'This link does not have permission for that. Use the correct organizer or auctioneer link.' using errcode = '42501';
  end if;
  return r;
end $$;
revoke execute on function public._auc_require(uuid, uuid, text) from public, anon, authenticated;

create or replace function public._auc_timer(p_league uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(5, least(300, coalesce((settings->>'timer')::int, 30))) from auc_leagues where id = p_league
$$;
revoke execute on function public._auc_timer(uuid) from public, anon, authenticated;

-- ---------- league ----------
create or replace function public.auc_create_league(p_name text, p_settings jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare l auc_leagues; k auc_league_keys;
begin
  insert into auc_leagues (name, settings) values (trim(p_name), coalesce(p_settings, '{}'::jsonb)) returning * into l;
  insert into auc_league_keys (league_id) values (l.id) returning * into k;
  insert into auc_live (league_id) values (l.id);
  return jsonb_build_object('id', l.id, 'admin_key', k.admin_key, 'org_key', k.org_key);
end $$;

create or replace function public.auc_whoami(p_league uuid, p_key uuid)
returns text language sql stable security definer set search_path = public as $$
  select case when k.admin_key = p_key then 'admin' when k.org_key = p_key then 'org' end
  from auc_league_keys k where k.league_id = p_league
$$;

-- The auctioneer link can fetch the organizer key (to share the organizer link again).
create or replace function public.auc_links(p_league uuid, p_key uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k auc_league_keys;
begin
  perform _auc_require(p_league, p_key, 'admin');
  select * into k from auc_league_keys where league_id = p_league;
  return jsonb_build_object('org_key', k.org_key, 'admin_key', k.admin_key);
end $$;

create or replace function public.auc_save_settings(p_league uuid, p_key uuid, p_name text, p_settings jsonb)
returns auc_leagues language plpgsql volatile security definer set search_path = public as $$
declare l auc_leagues;
begin
  perform _auc_require(p_league, p_key, 'org');
  update auc_leagues set name = coalesce(nullif(trim(p_name), ''), name), settings = coalesce(p_settings, settings)
    where id = p_league returning * into l;
  return l;
end $$;

-- ---------- teams ----------
create or replace function public.auc_save_team(p_league uuid, p_key uuid, p_team jsonb)
returns auc_teams language plpgsql volatile security definer set search_path = public as $$
declare t auc_teams; v_key text := nullif(upper(trim(coalesce(p_team->>'key', ''))), '');
begin
  perform _auc_require(p_league, p_key, 'org');
  if v_key is not null and exists (select 1 from auc_teams where league_id = p_league and key = v_key and id::text <> coalesce(p_team->>'id', '')) then
    raise exception 'Shortcut key % is already used by another team.', v_key;
  end if;
  if coalesce(p_team->>'id', '') <> '' then
    update auc_teams set name = trim(p_team->>'name'), short = upper(trim(p_team->>'short')),
      color = coalesce(p_team->>'color', color), key = v_key
      where id = (p_team->>'id')::uuid and league_id = p_league returning * into t;
    if t.id is null then raise exception 'Team not found.'; end if;
  else
    insert into auc_teams (league_id, name, short, color, key)
      values (p_league, trim(p_team->>'name'), upper(trim(p_team->>'short')), coalesce(p_team->>'color', '#c6f36b'), v_key)
      returning * into t;
  end if;
  return t;
end $$;

create or replace function public.auc_delete_team(p_league uuid, p_key uuid, p_team uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform _auc_require(p_league, p_key, 'org');
  if exists (select 1 from auc_players where team_id = p_team) then
    raise exception 'This team has already bought players, so it cannot be removed.';
  end if;
  delete from auc_teams where id = p_team and league_id = p_league;
end $$;

-- ---------- players ----------
create or replace function public.auc_save_player(p_league uuid, p_key uuid, p_player jsonb, p_phone text, p_cricheroes text)
returns auc_players language plpgsql volatile security definer set search_path = public as $$
declare p auc_players; v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), ''); dup record;
begin
  perform _auc_require(p_league, p_key, 'org');
  perform pg_advisory_xact_lock(hashtext(p_league::text));
  if v_phone is not null and length(v_phone) <> 10 then raise exception 'CricHeroes mobile number must be 10 digits.'; end if;
  if v_phone is not null then
    select pl.no, pl.name into dup from auc_player_private pp join auc_players pl on pl.id = pp.player_id
      where pp.league_id = p_league and pp.phone = v_phone and pp.player_id::text <> coalesce(p_player->>'id', '');
    if found then raise exception 'That number is already registered to #% %.', dup.no, dup.name; end if;
  end if;

  if coalesce(p_player->>'id', '') <> '' then
    update auc_players set
      name = trim(p_player->>'name'), role = coalesce(p_player->>'role', role), bat = p_player->>'bat', bowl = p_player->>'bowl',
      base = greatest(0, coalesce((p_player->>'base')::int, base)), photo = p_player->>'photo',
      stats = coalesce(p_player->'stats', stats), history = coalesce(p_player->'history', history)
      where id = (p_player->>'id')::uuid and league_id = p_league returning * into p;
    if p.id is null then raise exception 'Player not found.'; end if;
  else
    insert into auc_players (league_id, no, name, role, bat, bowl, base, photo, stats, history)
      values (p_league, coalesce((select max(no) from auc_players where league_id = p_league), 0) + 1,
        trim(p_player->>'name'), coalesce(p_player->>'role', 'Batsman'), p_player->>'bat', p_player->>'bowl',
        greatest(0, coalesce((p_player->>'base')::int, 0)), p_player->>'photo',
        coalesce(p_player->'stats', '{}'::jsonb), coalesce(p_player->'history', '[]'::jsonb))
      returning * into p;
  end if;

  insert into auc_player_private (player_id, league_id, phone, cricheroes)
    values (p.id, p_league, v_phone, nullif(trim(coalesce(p_cricheroes, '')), ''))
    on conflict (player_id) do update set phone = excluded.phone, cricheroes = excluded.cricheroes;
  return p;
end $$;

create or replace function public.auc_delete_player(p_league uuid, p_key uuid, p_player uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform _auc_require(p_league, p_key, 'org');
  if exists (select 1 from auc_players where id = p_player and status in ('sold', 'live')) then
    raise exception 'Sold or on-the-block players cannot be removed.';
  end if;
  delete from auc_players where id = p_player and league_id = p_league;
end $$;

create or replace function public.auc_private(p_league uuid, p_key uuid)
returns table (player_id uuid, phone text, cricheroes text) language plpgsql stable security definer set search_path = public as $$
begin
  perform _auc_require(p_league, p_key, 'org');
  return query select pp.player_id, pp.phone, pp.cricheroes from auc_player_private pp where pp.league_id = p_league;
end $$;

-- ---------- live auction (auctioneer link only) ----------
create or replace function public.auc_load_player(p_league uuid, p_key uuid, p_player uuid)
returns auc_live language plpgsql volatile security definer set search_path = public as $$
declare lv auc_live; p auc_players;
begin
  perform _auc_require(p_league, p_key, 'admin');
  select * into lv from auc_live where league_id = p_league for update;
  if lv.phase in ('bidding', 'hammer') then raise exception 'Finish the current player first (Sold or Unsold).'; end if;
  select * into p from auc_players where id = p_player and league_id = p_league for update;
  if p.id is null then raise exception 'Player not found.'; end if;
  if p.status = 'sold' then raise exception '#% % is already sold.', p.no, p.name; end if;
  update auc_players set status = 'live' where id = p.id;
  update auc_live set player_id = p.id, bid = p.base, log = '[]'::jsonb, phase = 'bidding',
    ends_at = now() + make_interval(secs => _auc_timer(p_league)), paused = false, remaining_ms = 0,
    result = null, updated_at = now()
    where league_id = p_league returning * into lv;
  return lv;
end $$;

-- Set the bid amount (raise/lower). A raise restarts the countdown.
create or replace function public.auc_set_bid(p_league uuid, p_key uuid, p_bid int, p_log jsonb, p_restart boolean)
returns auc_live language plpgsql volatile security definer set search_path = public as $$
declare lv auc_live; v_base int;
begin
  perform _auc_require(p_league, p_key, 'admin');
  select * into lv from auc_live where league_id = p_league for update;
  if lv.phase not in ('bidding', 'hammer') or lv.player_id is null then raise exception 'No player is being auctioned.'; end if;
  select base into v_base from auc_players where id = lv.player_id;
  update auc_live set bid = greatest(v_base, p_bid), log = coalesce(p_log, '[]'::jsonb), phase = 'bidding',
    ends_at = case when p_restart then now() + make_interval(secs => _auc_timer(p_league)) else ends_at end,
    paused = case when p_restart then false else paused end,
    remaining_ms = case when p_restart then 0 else remaining_ms end,
    updated_at = now()
    where league_id = p_league returning * into lv;
  return lv;
end $$;

-- Pause/resume the countdown, or open/close the hammer (sale box): p_phase = 'bidding' | 'hammer'.
create or replace function public.auc_set_timer(p_league uuid, p_key uuid, p_paused boolean, p_phase text)
returns auc_live language plpgsql volatile security definer set search_path = public as $$
declare lv auc_live; v_left int;
begin
  perform _auc_require(p_league, p_key, 'admin');
  select * into lv from auc_live where league_id = p_league for update;
  if lv.phase not in ('bidding', 'hammer') then raise exception 'No player is being auctioned.'; end if;
  if p_phase not in ('bidding', 'hammer') then raise exception 'Bad phase.'; end if;
  if p_paused and not lv.paused then
    v_left := greatest(0, (extract(epoch from (lv.ends_at - now())) * 1000)::int);
    update auc_live set paused = true, remaining_ms = v_left, phase = p_phase, updated_at = now() where league_id = p_league returning * into lv;
  elsif not p_paused and lv.paused then
    v_left := case when lv.remaining_ms > 0 then lv.remaining_ms else _auc_timer(p_league) * 1000 end;
    update auc_live set paused = false, remaining_ms = 0, ends_at = now() + make_interval(secs => v_left / 1000.0),
      phase = p_phase, updated_at = now() where league_id = p_league returning * into lv;
  else
    update auc_live set phase = p_phase, updated_at = now() where league_id = p_league returning * into lv;
  end if;
  return lv;
end $$;

-- Most a team can pay now while still affording base price for the rest of its minimum squad.
create or replace function public.auc_team_max(p_league uuid, p_team uuid, p_exclude uuid)
returns int language plpgsql stable security definer set search_path = public as $$
declare s jsonb; v_spent int; v_cnt int; v_need int; v_minbase int;
begin
  select settings into s from auc_leagues where id = p_league;
  select coalesce(sum(price), 0), count(*) into v_spent, v_cnt from auc_players where team_id = p_team and status = 'sold';
  if v_cnt >= coalesce((s->>'maxSquad')::int, 15) then return -1; end if;
  v_need := greatest(0, coalesce((s->>'minSquad')::int, 11) - v_cnt - 1);
  select min(base) into v_minbase from auc_players where league_id = p_league and status in ('available', 'unsold') and id <> coalesce(p_exclude, '00000000-0000-0000-0000-000000000000'::uuid);
  return greatest(0, coalesce((s->>'purse')::int, 0) - v_spent - v_need * coalesce(v_minbase, 0));
end $$;

create or replace function public.auc_sell(p_league uuid, p_key uuid, p_team uuid)
returns auc_live language plpgsql volatile security definer set search_path = public as $$
declare lv auc_live; t auc_teams; v_max int;
begin
  perform _auc_require(p_league, p_key, 'admin');
  select * into lv from auc_live where league_id = p_league for update;
  if lv.phase not in ('bidding', 'hammer') or lv.player_id is null then raise exception 'No player is being auctioned.'; end if;
  select * into t from auc_teams where id = p_team and league_id = p_league;
  if t.id is null then raise exception 'Team not found.'; end if;
  v_max := auc_team_max(p_league, p_team, lv.player_id);
  if v_max < 0 then raise exception '%''s squad is full.', t.name; end if;
  if lv.bid > v_max then raise exception '% can pay at most ₹%.', t.name, v_max; end if;
  update auc_players set status = 'sold', price = lv.bid, team_id = t.id where id = lv.player_id;
  update auc_live set phase = 'sold', paused = true, remaining_ms = 0,
    result = jsonb_build_object('player_id', lv.player_id, 'team_id', t.id, 'amount', lv.bid, 'at', now()),
    updated_at = now() where league_id = p_league returning * into lv;
  return lv;
end $$;

create or replace function public.auc_unsold(p_league uuid, p_key uuid)
returns auc_live language plpgsql volatile security definer set search_path = public as $$
declare lv auc_live;
begin
  perform _auc_require(p_league, p_key, 'admin');
  select * into lv from auc_live where league_id = p_league for update;
  if lv.phase not in ('bidding', 'hammer') or lv.player_id is null then raise exception 'No player is being auctioned.'; end if;
  update auc_players set status = 'unsold', price = 0, team_id = null where id = lv.player_id;
  update auc_live set phase = 'unsold', paused = true, remaining_ms = 0,
    result = jsonb_build_object('player_id', lv.player_id, 'team_id', null, 'amount', 0, 'at', now()),
    updated_at = now() where league_id = p_league returning * into lv;
  return lv;
end $$;

-- Undo the last Sold/Unsold and put the player back on the block (paused).
create or replace function public.auc_undo_result(p_league uuid, p_key uuid)
returns auc_live language plpgsql volatile security definer set search_path = public as $$
declare lv auc_live;
begin
  perform _auc_require(p_league, p_key, 'admin');
  select * into lv from auc_live where league_id = p_league for update;
  if lv.phase not in ('sold', 'unsold') or lv.player_id is null then raise exception 'Nothing to undo.'; end if;
  update auc_players set status = 'live', price = 0, team_id = null where id = lv.player_id;
  update auc_live set phase = 'bidding', paused = true, remaining_ms = _auc_timer(p_league) * 1000, result = null, updated_at = now()
    where league_id = p_league returning * into lv;
  return lv;
end $$;

create or replace function public.auc_reset(p_league uuid, p_key uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform _auc_require(p_league, p_key, 'admin');
  update auc_players set status = 'available', price = 0, team_id = null where league_id = p_league;
  update auc_live set player_id = null, bid = 0, log = '[]'::jsonb, phase = 'idle', ends_at = null, paused = false,
    remaining_ms = 0, result = null, updated_at = now() where league_id = p_league;
end $$;

-- ---------- realtime ----------
do $$
declare t text;
begin
  foreach t in array array['auc_leagues', 'auc_teams', 'auc_players', 'auc_live'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
