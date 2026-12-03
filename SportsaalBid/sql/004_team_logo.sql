-- SportsaalBid: team logos. Stored as a small image (data URL) with the team.
alter table public.auc_teams add column if not exists logo text;

create or replace function public.auc_save_team(p_league uuid, p_key uuid, p_team jsonb)
returns auc_teams language plpgsql volatile security definer set search_path = public as $$
declare t auc_teams; v_key text := nullif(upper(trim(coalesce(p_team->>'key', ''))), '');
begin
  perform _auc_require(p_league, p_key, 'org');
  if v_key is not null and exists (select 1 from auc_teams where league_id = p_league and key = v_key and id::text <> coalesce(p_team->>'id', '')) then
    raise exception 'Shortcut key % is already used by another team.', v_key;
  end if;
  if length(coalesce(p_team->>'logo', '')) > 400000 then raise exception 'That logo is too large — use a smaller image.'; end if;
  if coalesce(p_team->>'id', '') <> '' then
    update auc_teams set name = trim(p_team->>'name'), short = upper(trim(p_team->>'short')),
      color = coalesce(p_team->>'color', color), key = v_key,
      logo = case when p_team ? 'logo' then nullif(p_team->>'logo', '') else logo end
      where id = (p_team->>'id')::uuid and league_id = p_league returning * into t;
    if t.id is null then raise exception 'Team not found.'; end if;
  else
    insert into auc_teams (league_id, name, short, color, key, logo)
      values (p_league, trim(p_team->>'name'), upper(trim(p_team->>'short')), coalesce(p_team->>'color', '#c6f36b'), v_key, nullif(p_team->>'logo', ''))
      returning * into t;
  end if;
  return t;
end $$;
