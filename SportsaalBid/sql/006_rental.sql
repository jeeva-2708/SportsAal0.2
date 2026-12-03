-- SportsaalBid 006: rental accounts.
--  • Only the owner (you) can create leagues, from owner.html (protected by your owner password).
--  • A customer league gets its own username + password. Customers log in on the home page.
--  • Access timer (customer leagues only — your own leagues never expire):
--      - nothing counts while they set up teams/players;
--      - "▶ Start auction" starts a 12-hour limit;
--      - the FIRST "End auction" closes access 5 hours later (Reopen still works inside those 5 hours;
--        ending again does not move the time).
--    When access closes, every link stops: writes are refused and the league can no longer be read.
-- After running this file, set your owner password once (run this line on its own, with your password):
--      select public.auc_owner_setup('type-your-owner-password-here');

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists public.auc_owner (
  id int primary key default 1 check (id = 1),
  pass_hash text not null
);
create table if not exists public.auc_owner_sessions (
  token uuid primary key default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create table if not exists public.auc_accounts (
  league_id uuid primary key references public.auc_leagues(id) on delete cascade,
  username text not null unique,
  pass_hash text not null,
  customer text,
  phone text,
  blocked boolean not null default false,
  started_at timestamptz,
  first_ended_at timestamptz,
  extra_minutes int not null default 0,
  fails int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.auc_owner enable row level security;
alter table public.auc_owner_sessions enable row level security;
alter table public.auc_accounts enable row level security;
revoke all on public.auc_owner, public.auc_owner_sessions, public.auc_accounts from anon, authenticated;

-- ---------- access window ----------
-- When access closes (null = never / not started yet).
create or replace function public._auc_access_end(p_league uuid)
returns timestamptz language plpgsql stable security definer set search_path = public as $$
declare a auc_accounts;
begin
  select * into a from auc_accounts where league_id = p_league;
  if a.league_id is null then return null; end if;               -- owner's own league: no timer
  if a.blocked then return '-infinity'::timestamptz; end if;
  if a.first_ended_at is not null then
    return a.first_ended_at + interval '5 hours' + make_interval(mins => a.extra_minutes);
  end if;
  if a.started_at is not null then
    return a.started_at + interval '12 hours' + make_interval(mins => a.extra_minutes);
  end if;
  return null;
end $$;
revoke execute on function public._auc_access_end(uuid) from public, anon, authenticated;

create or replace function public.auc_league_open(p_league uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(now() < public._auc_access_end(p_league), true)
$$;
grant execute on function public.auc_league_open(uuid) to anon, authenticated;

-- Timer info for the pages (banner, countdown, closed screen).
create or replace function public.auc_access(p_league uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'customer', a.league_id is not null,
    'blocked', coalesce(a.blocked, false),
    'started_at', a.started_at,
    'first_ended_at', a.first_ended_at,
    'ends_at', case when coalesce(a.blocked, false) then null else public._auc_access_end(p_league) end,
    'open', public.auc_league_open(p_league),
    'now', now())
  from (select 1) x left join auc_accounts a on a.league_id = p_league
$$;
grant execute on function public.auc_access(uuid) to anon, authenticated;

-- ---------- reading: closed leagues disappear for everyone ----------
drop policy if exists "auc read leagues" on public.auc_leagues;
create policy "auc read leagues" on public.auc_leagues for select to anon, authenticated using (public.auc_league_open(id));
drop policy if exists "auc read teams" on public.auc_teams;
create policy "auc read teams" on public.auc_teams for select to anon, authenticated using (public.auc_league_open(league_id));
drop policy if exists "auc read players" on public.auc_players;
create policy "auc read players" on public.auc_players for select to anon, authenticated using (public.auc_league_open(league_id));
drop policy if exists "auc read live" on public.auc_live;
create policy "auc read live" on public.auc_live for select to anon, authenticated using (public.auc_league_open(league_id));

-- ---------- writing: every organizer/auctioneer action checks the window ----------
create or replace function public._auc_require(p_league uuid, p_key uuid, p_need text)
returns text language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  select case when k.admin_key = p_key then 'admin' when k.org_key = p_key then 'org' end
    into r from auc_league_keys k where k.league_id = p_league;
  if r is null or (p_need = 'admin' and r <> 'admin') then
    raise exception 'This link does not have permission for that. Use the correct organizer or auctioneer link.' using errcode = '42501';
  end if;
  if not public.auc_league_open(p_league) then
    raise exception 'Access to this auction has ended. Contact SportsaalBid to extend it.' using errcode = '42501';
  end if;
  return r;
end $$;
revoke execute on function public._auc_require(uuid, uuid, text) from public, anon, authenticated;

-- Saving settings with ended = true records the FIRST end time (never moved afterwards).
create or replace function public.auc_save_settings(p_league uuid, p_key uuid, p_name text, p_settings jsonb)
returns auc_leagues language plpgsql volatile security definer set search_path = public as $$
declare l auc_leagues;
begin
  perform _auc_require(p_league, p_key, 'org');
  update auc_leagues set name = coalesce(nullif(trim(p_name), ''), name), settings = coalesce(p_settings, settings)
    where id = p_league returning * into l;
  if coalesce((p_settings->>'ended')::boolean, false) then
    update auc_accounts set first_ended_at = coalesce(first_ended_at, now()), started_at = coalesce(started_at, now())
      where league_id = p_league;
  end if;
  return l;
end $$;

-- "▶ Start auction" (auctioneer link). Starts the 12-hour limit once.
create or replace function public.auc_start_auction(p_league uuid, p_key uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  perform _auc_require(p_league, p_key, 'admin');
  update auc_accounts set started_at = coalesce(started_at, now()) where league_id = p_league;
  return public.auc_access(p_league);
end $$;
grant execute on function public.auc_start_auction(uuid, uuid) to anon, authenticated;

-- Customers must press Start auction before the first player can be loaded.
create or replace function public.auc_load_player(p_league uuid, p_key uuid, p_player uuid)
returns auc_live language plpgsql volatile security definer set search_path = public as $$
declare lv auc_live; p auc_players;
begin
  perform _auc_require(p_league, p_key, 'admin');
  if exists (select 1 from auc_accounts where league_id = p_league and started_at is null) then
    raise exception 'Click "▶ Start auction" first.';
  end if;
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

-- Nobody can create a league from the website any more except the owner (below).
revoke execute on function public.auc_create_league(text, jsonb) from public, anon, authenticated;

-- ---------- customer login ----------
create or replace function public.auc_login(p_username text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare a auc_accounts; k auc_league_keys; l auc_leagues;
begin
  select * into a from auc_accounts where username = lower(trim(p_username));
  if a.league_id is null then perform pg_sleep(1); raise exception 'Wrong username or password.'; end if;
  if a.locked_until is not null and a.locked_until > now() then
    raise exception 'Too many wrong tries. Try again in 15 minutes.';
  end if;
  if a.pass_hash <> crypt(coalesce(p_password, ''), a.pass_hash) then
    -- Return (not raise) so the wrong-try counter is saved: 8 wrong tries lock the account for 15 minutes.
    update auc_accounts set fails = fails + 1,
      locked_until = case when fails + 1 >= 8 then now() + interval '15 minutes' else locked_until end
      where league_id = a.league_id;
    perform pg_sleep(1);
    return jsonb_build_object('error', 'Wrong username or password.');
  end if;
  update auc_accounts set fails = 0, locked_until = null where league_id = a.league_id;
  if a.blocked then raise exception 'This account is blocked. Contact SportsaalBid.'; end if;
  if not public.auc_league_open(a.league_id) then raise exception 'Access to this auction has ended. Contact SportsaalBid to extend it.'; end if;
  select * into k from auc_league_keys where league_id = a.league_id;
  select * into l from auc_leagues where id = a.league_id;
  return jsonb_build_object('id', l.id, 'name', l.name, 'admin_key', k.admin_key, 'org_key', k.org_key, 'created', l.created_at);
end $$;
grant execute on function public.auc_login(text, text) to anon, authenticated;

-- ---------- owner (you) ----------
-- Run once in the SQL editor (not callable from the website).
create or replace function public.auc_owner_setup(p_pass text)
returns text language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  if char_length(coalesce(p_pass, '')) < 8 then raise exception 'Use at least 8 characters.'; end if;
  insert into auc_owner (id, pass_hash) values (1, crypt(p_pass, gen_salt('bf')))
    on conflict (id) do update set pass_hash = excluded.pass_hash;
  delete from auc_owner_sessions;   -- log out every old owner session
  return 'Owner password saved.';
end $$;
revoke execute on function public.auc_owner_setup(text) from public, anon, authenticated;

create or replace function public.auc_owner_login(p_pass text)
returns uuid language plpgsql volatile security definer set search_path = public, extensions as $$
declare h text; t uuid;
begin
  select pass_hash into h from auc_owner where id = 1;
  if h is null then raise exception 'Owner password is not set yet. Run auc_owner_setup in Supabase first.'; end if;
  if h <> crypt(coalesce(p_pass, ''), h) then perform pg_sleep(2); raise exception 'Wrong owner password.'; end if;
  delete from auc_owner_sessions where expires_at < now();
  insert into auc_owner_sessions default values returning token into t;
  return t;
end $$;
grant execute on function public.auc_owner_login(text) to anon, authenticated;

create or replace function public._auc_owner(p_token uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from auc_owner_sessions where token = p_token and expires_at > now()) then
    raise exception 'OWNER_LOGIN: Please log in to the owner panel again.' using errcode = '42501';
  end if;
end $$;
revoke execute on function public._auc_owner(uuid) from public, anon, authenticated;

create or replace function public.auc_owner_logout(p_token uuid)
returns void language sql volatile security definer set search_path = public as $$
  delete from auc_owner_sessions where token = p_token
$$;
grant execute on function public.auc_owner_logout(uuid) to anon, authenticated;

create or replace function public._auc_new_password()
returns text language plpgsql volatile security definer set search_path = public, extensions as $$
declare chars text := 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(10); s text := ''; i int;
begin
  for i in 0..9 loop s := s || substr(chars, 1 + (get_byte(b, i) % length(chars)), 1); end loop;
  return s;
end $$;
revoke execute on function public._auc_new_password() from public, anon, authenticated;

-- Every league with its links and rental status.
create or replace function public.auc_owner_list(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform _auc_owner(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'name', l.name, 'created_at', l.created_at, 'ended', coalesce((l.settings->>'ended')::boolean, false),
      'admin_key', k.admin_key, 'org_key', k.org_key,
      'customer', a.league_id is not null, 'username', a.username, 'customer_name', a.customer, 'phone', a.phone,
      'blocked', coalesce(a.blocked, false), 'started_at', a.started_at, 'first_ended_at', a.first_ended_at,
      'extra_minutes', coalesce(a.extra_minutes, 0),
      'ends_at', case when coalesce(a.blocked, false) then null else public._auc_access_end(l.id) end,
      'open', public.auc_league_open(l.id),
      'teams', (select count(*) from auc_teams t where t.league_id = l.id),
      'players', (select count(*) from auc_players p where p.league_id = l.id),
      'sold', (select count(*) from auc_players p where p.league_id = l.id and p.status = 'sold')
    ) order by l.created_at desc)
    from auc_leagues l join auc_league_keys k on k.league_id = l.id left join auc_accounts a on a.league_id = l.id
  ), '[]'::jsonb);
end $$;
grant execute on function public.auc_owner_list(uuid) to anon, authenticated;

-- New league. p_customer = true → rental account with a fresh username + password (shown only now).
create or replace function public.auc_owner_create(p_token uuid, p_name text, p_settings jsonb, p_customer boolean, p_customer_name text, p_phone text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare r jsonb; v_user text; v_pass text; v_prefix text;
begin
  perform _auc_owner(p_token);
  r := public.auc_create_league(p_name, p_settings);
  if not coalesce(p_customer, false) then return r; end if;
  v_prefix := left(coalesce(nullif(regexp_replace(lower(
    (select string_agg(left(w, 1), '') from regexp_split_to_table(trim(p_name), '\s+') w)), '[^a-z]', '', 'g'), ''), 'sb'), 5);
  loop
    v_user := v_prefix || lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from auc_accounts where username = v_user);
  end loop;
  v_pass := public._auc_new_password();
  insert into auc_accounts (league_id, username, pass_hash, customer, phone)
    values ((r->>'id')::uuid, v_user, crypt(v_pass, gen_salt('bf')), nullif(trim(p_customer_name), ''), nullif(trim(p_phone), ''));
  return r || jsonb_build_object('username', v_user, 'password', v_pass);
end $$;
grant execute on function public.auc_owner_create(uuid, text, jsonb, boolean, text, text) to anon, authenticated;

-- Owner actions on one league: extend (p_value = minutes), block, unblock, reset_password, reset_timer, delete.
create or replace function public.auc_owner_action(p_token uuid, p_league uuid, p_action text, p_value int)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_pass text;
begin
  perform _auc_owner(p_token);
  if p_action = 'delete' then
    delete from auc_leagues where id = p_league;
    return jsonb_build_object('ok', true);
  end if;
  if not exists (select 1 from auc_accounts where league_id = p_league) then raise exception 'This is your own league — it has no customer account.'; end if;
  if p_action = 'extend' then
    update auc_accounts set extra_minutes = greatest(0, extra_minutes + coalesce(p_value, 0)) where league_id = p_league;
  elsif p_action = 'block' then
    update auc_accounts set blocked = true where league_id = p_league;
  elsif p_action = 'unblock' then
    update auc_accounts set blocked = false where league_id = p_league;
  elsif p_action = 'reset_timer' then
    update auc_accounts set started_at = null, first_ended_at = null, extra_minutes = 0 where league_id = p_league;
  elsif p_action = 'reset_password' then
    v_pass := public._auc_new_password();
    update auc_accounts set pass_hash = crypt(v_pass, gen_salt('bf')), fails = 0, locked_until = null where league_id = p_league;
    return jsonb_build_object('password', v_pass, 'username', (select username from auc_accounts where league_id = p_league));
  else
    raise exception 'Unknown action.';
  end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.auc_owner_action(uuid, uuid, text, int) to anon, authenticated;
