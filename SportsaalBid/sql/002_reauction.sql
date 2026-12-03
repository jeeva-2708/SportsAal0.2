-- SportsaalBid: re-auction. Puts players back in the pool (status 'available').
--   p_all_unsold = true  → every UNSOLD player in the league.
--   p_players = array    → those specific players; SOLD ones are released from their team (price refunded).
-- Players currently on the block are never touched. Returns how many players were moved.
create or replace function public.auc_reauction(p_league uuid, p_key uuid, p_players uuid[], p_all_unsold boolean)
returns int language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  perform _auc_require(p_league, p_key, 'admin');
  if p_all_unsold then
    update auc_players set status = 'available', price = 0, team_id = null
      where league_id = p_league and status = 'unsold';
  else
    update auc_players set status = 'available', price = 0, team_id = null
      where league_id = p_league and id = any(coalesce(p_players, '{}')) and status in ('sold', 'unsold');
  end if;
  get diagnostics n = row_count;

  -- If the big screen is still showing the result for a player we just pulled back, clear it.
  update auc_live lv set phase = 'idle', player_id = null, result = null, bid = 0, log = '[]'::jsonb, updated_at = now()
    where lv.league_id = p_league and lv.phase in ('sold', 'unsold')
      and exists (select 1 from auc_players p where p.id = lv.player_id and p.status = 'available');
  return n;
end $$;
