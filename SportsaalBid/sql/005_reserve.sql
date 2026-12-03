-- SportsaalBid 005: "Minimum amount to keep per remaining player" (settings.reserve).
-- Max bid = balance − (players still needed after this one × reserve).
-- If reserve is blank/0, the cheapest base price left in the pool is used (same as before).
create or replace function public.auc_team_max(p_league uuid, p_team uuid, p_exclude uuid)
returns int language plpgsql stable security definer set search_path = public as $$
declare s jsonb; v_spent int; v_cnt int; v_need int; v_res int;
begin
  select settings into s from auc_leagues where id = p_league;
  select coalesce(sum(price), 0), count(*) into v_spent, v_cnt from auc_players where team_id = p_team and status = 'sold';
  if v_cnt >= coalesce((s->>'maxSquad')::int, 15) then return -1; end if;
  v_need := greatest(0, coalesce((s->>'minSquad')::int, 11) - v_cnt - 1);
  v_res := coalesce(nullif(s->>'reserve', '')::numeric, 0)::int;
  if v_res <= 0 then
    select min(base) into v_res from auc_players where league_id = p_league and status in ('available', 'unsold')
      and id <> coalesce(p_exclude, '00000000-0000-0000-0000-000000000000'::uuid);
  end if;
  return greatest(0, coalesce((s->>'purse')::int, 0) - v_spent - v_need * coalesce(v_res, 0));
end $$;
