-- SportsaalBid: what the big screen and the teams link show.
--   'live'     → the current player and bid (default)
--   'balances' → every team's balance, max bid and squad size
--   'results'  → every team's squad (players bought and prices)
alter table public.auc_live add column if not exists screen text not null default 'live';
alter table public.auc_live drop constraint if exists auc_live_screen_check;
alter table public.auc_live add constraint auc_live_screen_check check (screen in ('live', 'balances', 'results'));

create or replace function public.auc_set_screen(p_league uuid, p_key uuid, p_screen text)
returns auc_live language plpgsql volatile security definer set search_path = public as $$
declare lv auc_live;
begin
  perform _auc_require(p_league, p_key, 'admin');
  if p_screen not in ('live', 'balances', 'results') then raise exception 'Unknown screen.'; end if;
  update auc_live set screen = p_screen, updated_at = now() where league_id = p_league returning * into lv;
  return lv;
end $$;
