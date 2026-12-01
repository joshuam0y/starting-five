-- Starting Five: The Vault, the card-collecting mode (#/vault). Private: only accounts in vault_testers can use it.
-- Paste this whole file into the Supabase SQL editor and press Run, then paste supabase/vault-cards.sql (the card catalog). Both are safe to run twice.
-- Add a tester:  insert into public.vault_testers (user_id, note) select id, 'owner' from public.profiles where username = 'NAME' on conflict do nothing;
-- Everything of value happens in the functions below (security definer). The tables have row level security on and no policies,
-- and anon and authenticated have no rights on them, so a phone can never read or write them directly.
-- Game numbers and formulas mirror js/vault-rules.js. Change one, change the other.

-- ---------- tables ----------
create table if not exists public.vault_testers (user_id uuid primary key, note text, added_at timestamptz not null default now());
create table if not exists public.vault_catalog (
  id text primary key,                     -- 'jamesle01@2013': a player-season
  name text not null, season int not null, team text not null, pos text not null,
  tier int not null, kind text not null, num text not null default '',
  r_off int not null, r_def int not null, r_reb int not null, r_pm int not null,   -- raw 30 to 99
  c1 text, c2 text, ovr int
);
alter table public.vault_catalog add column if not exists starter text;   -- a team abbreviation on the 30 starter fives (kind STARTER)
alter table public.vault_catalog add column if not exists reward_of text; -- a set id on each COLLECTOR card, only from claiming that set
create index if not exists vault_catalog_tier on public.vault_catalog (tier);
create table if not exists public.vault_cards (
  id bigserial primary key, user_id uuid not null, card_id text not null references public.vault_catalog (id),
  level int not null default 1, xp int not null default 0, pro boolean not null default false, pro_pct int not null default 0, stars int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.vault_cards add column if not exists games int not null default 0;   -- games played with this card, for prestige
create index if not exists vault_cards_user on public.vault_cards (user_id);
create table if not exists public.vault_wallet (
  user_id uuid primary key, coins int not null default 0,
  energy int not null default 10, energy_at timestamptz not null default now(),
  boosts jsonb not null default '{}'::jsonb,
  board_picks int not null default 0,
  streak int not null default 0, last_login int,                        -- Pacific day numbers
  ads_day int, ads_used int not null default 0,
  fav_team text,                                                        -- the team picked on the first visit
  created_at timestamptz not null default now()
);
create table if not exists public.vault_boards (user_id uuid primary key, step int not null default 0, tiles jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.vault_lineups (user_id uuid primary key, cards bigint[] not null, updated_at timestamptz not null default now());
create table if not exists public.vault_fives (user_id uuid primary key, name text not null, cards jsonb not null, strength int not null, updated_at timestamptz not null default now());
create table if not exists public.vault_matches (
  id bigserial primary key, user_id uuid not null, kind text not null,            -- 'bot' or 'ranked'
  opp_name text not null, opp_user uuid, opp_rating int, tier int not null,
  my_cards jsonb not null, opp_cards jsonb not null,
  quarters jsonb not null, ot_q jsonb not null,                                  -- made at the start, shown one at a time
  q int not null default 0,                                                      -- 0 to 3 a quarter, 4 overtime
  log jsonb not null default '[]'::jsonb,
  my_used bigint[] not null default '{}', opp_used int[] not null default '{}',
  my_wins int not null default 0, opp_wins int not null default 0,
  status text not null default 'live', reward jsonb,
  created_at timestamptz not null default now()
);
create index if not exists vault_matches_user on public.vault_matches (user_id, status);
-- the pick clock: when the current quarter opened. 4 s for the last quarter's replay, then 15 s to pick, then 6 s for a slow phone.
alter table public.vault_matches add column if not exists q_at timestamptz not null default now();
create table if not exists public.vault_ladder (user_id uuid primary key, rating int not null default 1000, games int not null default 0, wins int not null default 0, losses int not null default 0, updated_at timestamptz not null default now());
create table if not exists public.vault_weeks (week date not null, user_id uuid not null, points int not null default 0, wins int not null default 0, games int not null default 0, claimed boolean not null default false, primary key (week, user_id));
create table if not exists public.vault_sets (id text primary key, name text not null, kind text not null, cards text[] not null, coins int not null, reward text not null, pack int not null);
create table if not exists public.vault_set_claims (user_id uuid not null, set_id text not null, claimed_at timestamptz not null default now(), primary key (user_id, set_id));   -- also the badges
create table if not exists public.vault_daily (user_id uuid not null, day int not null, counts jsonb not null default '{}'::jsonb, claimed text[] not null default '{}', primary key (user_id, day));

do $$ declare t text; begin
  foreach t in array array['vault_testers','vault_catalog','vault_cards','vault_wallet','vault_boards','vault_lineups','vault_fives','vault_matches','vault_ladder','vault_weeks','vault_daily','vault_sets','vault_set_claims'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- rules (mirrors js/vault-rules.js) ----------
drop function if exists public.vault_pow(int, int, int, int, int);
create or replace function public.vault_pow(raw int, tier int, lvl int, pro int, stars int, pres int default 0) returns int language sql immutable as $$
  select ((400 + 12 * raw) * (array[100,108,116,125,135,146,158,171,185,200])[tier + 1] * (100 + 3 * (lvl - 1) + pro + 6 * stars + 2 * pres)) / 10000
$$;
-- prestige tier from games played (R.prestige): Silver and Gold 3 tiers, Emerald and up 5, Bronze none
create or replace function public.vault_prestige(tier int, games int) returns int language sql immutable as $$
  select count(*)::int from unnest((array[25,75,200,400,750])[1:(case when tier < 1 then 0 when tier < 3 then 3 else 5 end)]) g where games >= g
$$;
create or replace function public.vault_xp_need(lvl int, tier int) returns int language sql immutable as $$ select lvl * (80 + 20 * tier) $$;
drop function if exists public.vault_feed_xp(int);
-- a fed card's XP (R.feedXp without the same-player double): its tier's XP, +25% per level above 1, x3 for a Pro and +1 per star
create or replace function public.vault_feed_xp(tier int, lvl int, pro boolean, stars int) returns int language sql immutable as $$
  select (((array[40,60,90,130,180,250,340,460,620,850])[tier + 1] * (100 + 25 * (lvl - 1))) / 100) * (case when pro then 3 + stars else 1 end)
$$;
create or replace function public.vault_sell(tier int, pro boolean, stars int, lvl int) returns int language sql immutable as $$
  select (array[15,25,40,65,100,160,250,400,650,1000])[tier + 1] * (case when pro then 2 else 1 end) * (1 + stars) + 5 * (lvl - 1)
$$;
create or replace function public.vault_packs() returns jsonb language sql immutable as $$ select '[
  {"name":"BRONZE","price":250,"odds":[[0,88],[1,11],[2,1]]},
  {"name":"SILVER","price":500,"odds":[[0,30],[1,58],[2,11],[3,1]]},
  {"name":"GOLD","price":1000,"odds":[[1,30],[2,58],[3,11],[4,1]]},
  {"name":"EMERALD","price":2000,"odds":[[2,30],[3,58],[4,11],[5,1]]},
  {"name":"SAPPHIRE","price":3500,"odds":[[3,30],[4,58],[5,11],[6,1]]},
  {"name":"RUBY","price":6000,"odds":[[4,30],[5,58],[6,11],[7,1]]},
  {"name":"AMETHYST","price":10000,"odds":[[5,30],[6,58],[7,11],[8,1]]},
  {"name":"DIAMOND","price":16000,"odds":[[6,35],[7,55],[8,9],[9,1]]}]'::jsonb $$;
create or replace function public.vault_missions() returns jsonb language sql immutable as $$ select '[
  {"id":"play3","key":"games","goal":3,"coins":150},
  {"id":"win2","key":"wins","goal":2,"coins":200},
  {"id":"pick3","key":"picks","goal":3,"coins":120},
  {"id":"feed5","key":"fed","goal":5,"coins":150},
  {"id":"pack1","key":"packs","goal":1,"coins":100},
  {"id":"ranked1","key":"ranked","goal":1,"coins":150},
  {"id":"sweep","key":"sweeps","goal":1,"coins":250,"boost":"hot"}]'::jsonb $$;
create or replace function public.vault_day() returns int language sql stable as $$ select ((now() at time zone 'America/Los_Angeles')::date - date '1970-01-01') $$;
create or replace function public.vault_week() returns date language sql stable as $$ select date_trunc('week', now() at time zone 'America/Los_Angeles')::date $$;
create or replace function public.vault_pos_group(p text) returns text language sql immutable as $$
  select case split_part(coalesce(p, ''), '-', 1) when 'C' then 'C' when 'PG' then 'G' when 'SG' then 'G' else 'F' end
$$;
create or replace function public.vault_strength(c jsonb) returns int language sql immutable as $$
  select ((c->>'off')::int + (c->>'def')::int + (c->>'reb')::int + (c->>'pm')::int) / 4
$$;
create or replace function public.vault_avg(cards jsonb) returns int language sql immutable as $$
  select coalesce(sum(public.vault_strength(c))::int / greatest(count(*), 1), 0)::int from jsonb_array_elements(cards) c
$$;
-- rank cutoffs (R.RANK_AT): well above each tier's level 1 median, so a fresh five stays Bronze 2; Galaxy's band ends at 3,900
create or replace function public.vault_rank_at(t int) returns int language sql immutable as $$ select (array[1100, 1700, 1850, 2030, 2230, 2450, 2700, 2960, 3250, 3580, 3900])[t + 1] $$;
create or replace function public.vault_ladder_tier(avg int) returns int language sql immutable as $$
  select coalesce(max(t), 0) from generate_series(1, 9) t where avg >= public.vault_rank_at(t)
$$;
-- one card's points in a quarter
create or replace function public.vault_card_q(c jsonb, q jsonb, pass boolean) returns int language plpgsql immutable as $$
declare v int := 0; m int; s text; hit boolean;
begin
  for s in select jsonb_array_elements_text(q->'stats') loop v := v + (c->>s)::int; end loop;
  m := 100 + coalesce((c->>'chem')::int, 0);
  if jsonb_typeof(q->'rule') = 'object' and not pass then
    hit := public.vault_pos_group(c->>'pos') = q->'rule'->>'pos';
    if q->'rule'->>'t' = 'bonus' and hit then m := m + 15; end if;
    if q->'rule'->>'t' = 'lock' and not hit then m := m - 40; end if;
  end if;
  return (v * m) / 100;
end $$;
create or replace function public.vault_side_q(cards jsonb, q jsonb, boost text, clamped boolean) returns int language plpgsql immutable as $$
declare t int := 0; c jsonb;
begin
  for c in select jsonb_array_elements(cards) loop t := t + public.vault_card_q(c, q, boost = 'pass'); end loop;
  if boost = 'hot' then t := (t * 120) / 100; end if;
  if boost = 'clutch' then t := (t * 130) / 100; end if;
  if clamped then t := (t * 85) / 100; end if;
  return t;
end $$;
-- the server's pick: best suited to this quarter compared with what the card is good at (see R.botPick)
create or replace function public.vault_bot_pick(cards jsonb, used int[], q jsonb) returns int[] language sql immutable as $$
  select coalesce(array_agg(i order by ord), '{}') from (
    select (k - 1)::int i, row_number() over (order by
      public.vault_card_q(c, q, false) - (((c->>'off')::int + (c->>'def')::int + (c->>'reb')::int + (c->>'pm')::int) * jsonb_array_length(q->'stats')) / 4 desc,
      public.vault_card_q(c, q, false) desc, k asc) ord
    from jsonb_array_elements(cards) with ordinality a(c, k) where (k - 1)::int <> all (coalesce(used, '{}'))
  ) x where ord <= (q->>'n')::int
$$;
create or replace function public.vault_bot_ot_pick(cards jsonb, q jsonb) returns int[] language sql immutable as $$
  select array[(k - 1)::int] from jsonb_array_elements(cards) with ordinality a(c, k) order by public.vault_card_q(c, q, false) desc, k asc limit 1
$$;
create or replace function public.vault_gen_quarters() returns jsonb language plpgsql volatile as $$
declare dbl int := floor(random() * 4); qs jsonb := '[]'::jsonb; i int; a int; st jsonb; x float8; pos text; rule jsonb;
  s text[] := array['off','def','reb','pm'];
begin
  for i in 0..3 loop
    a := floor(random() * 4);
    st := jsonb_build_array(s[a + 1]);
    if random() < 0.3 then st := st || jsonb_build_array(s[((a + 1 + floor(random() * 3)::int) % 4) + 1]); end if;
    x := random(); pos := (array['G','F','C'])[floor(random() * 3)::int + 1];
    rule := case when x < 0.35 then jsonb_build_object('t', 'bonus', 'pos', pos) when x < 0.5 then jsonb_build_object('t', 'lock', 'pos', pos) else 'null'::jsonb end;
    qs := qs || jsonb_build_array(jsonb_build_object('stats', st, 'rule', rule, 'n', case when i = dbl then 2 else 1 end));
  end loop;
  return qs;
end $$;

-- ---------- helpers (not callable from the app) ----------
create or replace function public.vault_uid() returns uuid language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from vault_testers where user_id = me) then raise exception 'Not available'; end if;
  return me;
end $$;
-- a catalog card at a level, with its power numbers
drop function if exists public.vault_cat_snap(text, int, int, int);
create or replace function public.vault_cat_snap(p_card text, lvl int, pro int, stars int, games int default 0) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('card_id', c.id, 'base', split_part(c.id, '@', 1), 'name', c.name, 'season', c.season, 'team', c.team, 'pos', c.pos, 'tier', c.tier,
    'kind', c.kind, 'num', c.num, 'c1', c.c1, 'c2', c.c2, 'ovr', c.ovr, 'level', lvl, 'pro_pct', pro, 'stars', stars, 'games', games, 'prestige', vault_prestige(c.tier, games),
    'off', vault_pow(c.r_off, c.tier, lvl, pro, stars, vault_prestige(c.tier, games)), 'def', vault_pow(c.r_def, c.tier, lvl, pro, stars, vault_prestige(c.tier, games)),
    'reb', vault_pow(c.r_reb, c.tier, lvl, pro, stars, vault_prestige(c.tier, games)), 'pm', vault_pow(c.r_pm, c.tier, lvl, pro, stars, vault_prestige(c.tier, games)))
  from vault_catalog c where c.id = p_card
$$;
create or replace function public.vault_snap(p_id bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select vault_cat_snap(o.card_id, o.level, o.pro_pct, o.stars, o.games) || jsonb_build_object('uid', o.id, 'xp', o.xp, 'pro', o.pro)
  from vault_cards o where o.id = p_id
$$;
-- team chemistry for a five (see R.chemPct): +3% per other card from his team, at most 12
create or replace function public.vault_with_chem(cards jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(c || jsonb_build_object('chem', least(12,
    3 * (select count(*) from jsonb_array_elements(cards) with ordinality b(d, j) where j <> i and d->>'team' = c->>'team'))) order by i), '[]'::jsonb)
  from jsonb_array_elements(cards) with ordinality a(c, i)
$$;
-- a random card of a tier: a recent one (2023-24 on) this often, by tier (R.RECENT_SHARE), a legend otherwise
create or replace function public.vault_recent_share(t int) returns int language sql immutable as $$ select (array[100, 95, 85, 70, 60, 50, 40, 40, 40, 40])[greatest(0, least(9, t)) + 1] $$;
drop function if exists public.vault_rand_card(int);
create or replace function public.vault_rand_card(t int) returns text language plpgsql volatile security definer set search_path = public as $$
declare tt int := greatest(0, least(9, t)); recent boolean := random() * 100 < vault_recent_share(t); pick text;
begin
  select id into pick from vault_catalog where tier = tt and starter is null and reward_of is null and (season >= 2024) = recent order by random() limit 1;
  if pick is null then select id into pick from vault_catalog where tier = tt and starter is null and reward_of is null order by random() limit 1; end if;
  return pick;
end $$;
-- the card limit (R.CARD_LIMIT): 250 cards at once
create or replace function public.vault_room(me uuid) returns int language sql stable security definer set search_path = public as $$
  select 250 - (select count(*)::int from vault_cards where user_id = me)
$$;
-- three cards rolled with a pack's odds, added to the collection
create or replace function public.vault_roll_pack(me uuid, p_pack int) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare pk jsonb := vault_packs()->p_pack; res jsonb := '[]'::jsonb; i int; r int; acc int; t int; o jsonb; nid bigint;
begin
  for i in 1..3 loop
    r := floor(random() * 100); acc := 0; t := null;
    for o in select jsonb_array_elements(pk->'odds') loop
      acc := acc + (o->>1)::int;
      if t is null and r < acc then t := (o->>0)::int; end if;
    end loop;
    insert into vault_cards (user_id, card_id) values (me, vault_rand_card(coalesce(t, 0))) returning id into nid;
    res := res || jsonb_build_array(vault_snap(nid));
  end loop;
  return res;
end $$;
create or replace function public.vault_bump(me uuid, k text, n int) returns void language sql security definer set search_path = public as $$
  insert into vault_daily (user_id, day, counts) values (me, vault_day(), jsonb_build_object(k, n))
  on conflict (user_id, day) do update set counts = vault_daily.counts || jsonb_build_object(k, coalesce((vault_daily.counts->>k)::int, 0) + n)
$$;
create or replace function public.vault_lineup_cards(me uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(vault_with_chem(jsonb_agg(vault_snap(x) order by o)), '[]'::jsonb)
  from vault_lineups l, unnest(l.cards) with ordinality u(x, o)
  where l.user_id = me and exists (select 1 from vault_cards c where c.id = x and c.user_id = me)
$$;
create or replace function public.vault_save_five(me uuid) returns void language plpgsql security definer set search_path = public as $$
declare cs jsonb := vault_lineup_cards(me); nm text;
begin
  if jsonb_array_length(cs) <> 5 then return; end if;
  select username into nm from profiles where id = me;
  insert into vault_fives (user_id, name, cards, strength, updated_at) values (me, coalesce(nm, 'Player'), cs, vault_avg(cs), now())
  on conflict (user_id) do update set name = excluded.name, cards = excluded.cards, strength = excluded.strength, updated_at = now();
end $$;
-- board rank from your five (R.rankStep): its tier, and a third of the way to the next tier per step
create or replace function public.vault_rank_step(avg int) returns int language plpgsql immutable as $$
declare t int := public.vault_ladder_tier(avg); f int; n int;
begin
  f := public.vault_rank_at(t); n := public.vault_rank_at(t + 1);
  return t * 3 + greatest(0, least(2, floor(3.0 * (avg - f) / (n - f))::int));
end $$;
create or replace function public.vault_new_board(me uuid, p_step int) returns void language plpgsql security definer set search_path = public as $$
declare bt int := p_step / 3; lad int; base int; tiles jsonb := '[]'::jsonb; k int; t int; x float8;
begin
  lad := vault_ladder_tier(vault_avg(vault_lineup_cards(me)));
  base := least(lad, bt);
  -- the top card: a player one tier above the rank (at the top rank, Galaxy at a higher level)
  tiles := tiles || jsonb_build_array(jsonb_build_object('k', 'top', 'card', case when bt < 9
    then vault_cat_snap(vault_rand_card(bt + 1), (array[1,3,5])[p_step % 3 + 1], 0, 0)
    else vault_cat_snap(vault_rand_card(9), (array[4,7,10])[p_step % 3 + 1], 0, 0) end));
  for k in 0..20 loop
    if k < 2 then t := least(base + 1, bt);
    else x := random(); t := greatest(0, case when x < 0.5 then base when x < 0.85 then base - 1 else base - 2 end); end if;
    tiles := tiles || jsonb_build_array(jsonb_build_object('k', 'card', 'card', vault_cat_snap(vault_rand_card(t), 1, 0, 0)));
  end loop;
  -- two coin piles (150 + 25 per tier) and one boost (R.boardCoins)
  tiles := tiles || jsonb_build_array(jsonb_build_object('k', 'coins', 'coins', 150 + 25 * bt), jsonb_build_object('k', 'coins', 'coins', 150 + 25 * bt),
    jsonb_build_object('k', 'boost', 'boost', (array['hot','clamp','pass','clutch'])[floor(random() * 4)::int + 1]));
  select jsonb_agg(e || '{"open":false}'::jsonb order by random()) into tiles from jsonb_array_elements(tiles) e;
  insert into vault_boards (user_id, step, tiles, updated_at) values (me, p_step, tiles, now())
  on conflict (user_id) do update set step = excluded.step, tiles = excluded.tiles, updated_at = now();
end $$;
-- the board follows your five: a better five gets a new board at its rank right away
create or replace function public.vault_sync_board(me uuid) returns void language plpgsql security definer set search_path = public as $$
declare r int := vault_rank_step(vault_avg(vault_lineup_cards(me))); cur int;
begin
  select step into cur from vault_boards where user_id = me;
  if cur is null or r > cur then perform vault_new_board(me, r); end if;
end $$;
drop function if exists public.vault_init(uuid);
-- the first visit (vault_start): coins, energy, one of each boost, the picked team's real top five as the lineup (1 Gold, 2 Silver, 2 Bronze) plus 3 random Bronze players on the bench, a Bronze 1 board
create or replace function public.vault_init(me uuid, p_team text) returns void language plpgsql security definer set search_path = public as $$
declare ids bigint[];
begin
  if (select count(*) from vault_catalog where starter = p_team) <> 5 then raise exception 'Pick a team.'; end if;
  insert into vault_wallet (user_id, coins, energy, energy_at, boosts, fav_team) values (me, 2000, 10, now(), '{"hot":1,"clamp":1,"pass":1,"clutch":1}'::jsonb, p_team) on conflict do nothing;
  if not found then raise exception 'You already have your starter five.'; end if;
  with x as (insert into vault_cards (user_id, card_id) select me, id from vault_catalog where starter = p_team order by tier desc, ovr desc, id returning id)
  select array_agg(id order by id) into ids from x;
  -- three random Bronze players from today's rosters sit on the bench
  insert into vault_cards (user_id, card_id)
    select me, id from (select distinct on (split_part(id, '@', 1)) id from vault_catalog
      where tier = 0 and season = 2027 and starter is null and reward_of is null
        and split_part(id, '@', 1) not in (select split_part(id, '@', 1) from vault_catalog where starter = p_team)
      order by split_part(id, '@', 1), random()) z order by random() limit 3;
  insert into vault_lineups (user_id, cards) values (me, ids) on conflict (user_id) do update set cards = excluded.cards;
  insert into vault_ladder (user_id) values (me) on conflict do nothing;
  perform vault_save_five(me);
  perform vault_sync_board(me);
end $$;
-- the wallet, locked for this call, with energy brought up to date (1 every 30 minutes up to 10)
create or replace function public.vault_wallet_lock(me uuid) returns public.vault_wallet language plpgsql security definer set search_path = public as $$
declare w vault_wallet; n int;
begin
  select * into w from vault_wallet where user_id = me for update;
  if not found then raise exception 'Pick your team first.'; end if;
  if w.energy >= 10 then w.energy_at := now();
  else
    n := floor(extract(epoch from now() - w.energy_at) / 1800);
    if n > 0 then
      w.energy := least(10, w.energy + n);
      w.energy_at := case when w.energy >= 10 then now() else w.energy_at + n * interval '1800 seconds' end;
    end if;
  end if;
  update vault_wallet set energy = w.energy, energy_at = w.energy_at where user_id = me;
  return w;
end $$;
create or replace function public.vault_board_view(me uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('step', b.step, 'tiles', (select jsonb_agg(case when (e->>'open')::boolean then e || jsonb_build_object('i', i - 1) else jsonb_build_object('i', i - 1, 'open', false) end order by i)
    from jsonb_array_elements(b.tiles) with ordinality a(e, i)))
  from vault_boards b where b.user_id = me
$$;
create or replace function public.vault_match_view(p_id bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'kind', m.kind, 'opp_name', m.opp_name, 'opp_rating', m.opp_rating, 'tier', m.tier,
    'mine', m.my_cards, 'opp', m.opp_cards, 'my_used', to_jsonb(m.my_used), 'opp_used', to_jsonb(m.opp_used),
    'quarters', (select jsonb_agg(e order by i) from jsonb_array_elements(m.quarters) with ordinality a(e, i) where m.status <> 'live' or i <= m.q + 1),
    'ot', case when (m.status = 'live' and m.q = 4) or jsonb_array_length(m.log) = 5 then m.ot_q else null end,
    'q', m.q, 'log', m.log, 'my_wins', m.my_wins, 'opp_wins', m.opp_wins, 'status', m.status, 'reward', m.reward,
    'q_left', greatest(0, least(15, ceil(19 - extract(epoch from now() - m.q_at))))::int)
  from vault_matches m where m.id = p_id
$$;
-- a bot five: five different players from the ladder tier, all at the level that brings their average closest to 96% of yours
create or replace function public.vault_bot_five(t int, my_avg int) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare ids text[]; lvl int; best int := 1; gap int := null; cs jsonb; g int;
begin
  select array_agg(id) into ids from (select distinct on (split_part(id, '@', 1)) id from (select id from vault_catalog where tier = t and starter is null and reward_of is null order by (case when season >= 2024 then 0 else 100 end) - vault_recent_share(t) + random() * 100 limit 40) r order by split_part(id, '@', 1), random()) y;
  ids := (select array_agg(x order by random()) from unnest(ids) x);
  ids := ids[1:5];
  for lvl in 1..10 loop
    select vault_avg(jsonb_agg(vault_cat_snap(x, lvl, 0, 0))) into g from unnest(ids) x;
    if gap is null or abs(g - my_avg * 96 / 100) < gap then gap := abs(g - my_avg * 96 / 100); best := lvl; end if;
  end loop;
  select jsonb_agg(vault_cat_snap(x, best, 0, 0) || jsonb_build_object('uid', o - 1) order by o) into cs from unnest(ids) with ordinality u(x, o);
  return vault_with_chem(cs);
end $$;
create or replace function public.vault_finish(me uuid, p_id bigint, won boolean, forfeit boolean) returns void language plpgsql security definer set search_path = public as $$
declare m vault_matches; c_add int; p_add int; d int := null; r int; wk date := vault_week();
begin
  select * into m from vault_matches where id = p_id;
  c_add := 0;   -- a game pays board picks only; coins come from quests, sets, selling and board coin piles
  p_add := case when won then 2 else 1 end;
  if forfeit then c_add := 0; p_add := 0; end if;
  update vault_wallet set coins = vault_wallet.coins + c_add, board_picks = vault_wallet.board_picks + p_add where user_id = me;
  if not forfeit then update vault_cards set games = games + 1 where user_id = me and id in (select (c->>'uid')::bigint from jsonb_array_elements(m.my_cards) c); end if;
  if m.kind = 'ranked' then
    select rating into r from vault_ladder where user_id = me;
    d := round(32 * ((case when won then 1 else 0 end) - 1 / (1 + power(10, (coalesce(m.opp_rating, r) - r) / 400.0))));
    update vault_ladder set rating = greatest(0, rating + d), games = games + 1, wins = wins + (case when won then 1 else 0 end), losses = losses + (case when won then 0 else 1 end), updated_at = now() where user_id = me;
    insert into vault_weeks (week, user_id, points, wins, games) values (wk, me, case when won then 3 else 1 end, case when won then 1 else 0 end, 1)
    on conflict (week, user_id) do update set points = vault_weeks.points + excluded.points, wins = vault_weeks.wins + excluded.wins, games = vault_weeks.games + 1;
    perform vault_bump(me, 'ranked', 1);
  end if;
  perform vault_bump(me, 'games', 1);
  if won then perform vault_bump(me, 'wins', 1); end if;
  if won and m.my_wins = 4 then perform vault_bump(me, 'sweeps', 1); end if;
  update vault_matches set status = case when won then 'won' else 'lost' end, reward = jsonb_build_object('coins', c_add, 'picks', p_add, 'rating', d, 'forfeit', forfeit) where id = p_id;
end $$;

-- ---------- what the app calls ----------
create or replace function public.vault_state() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w vault_wallet; dn int := vault_day(); dd vault_daily; mid bigint; lad vault_ladder; wk vault_weeks; prize jsonb := null; rk int;
begin
  if me is null or not exists (select 1 from vault_testers where user_id = me) then return jsonb_build_object('allowed', false); end if;
  if not exists (select 1 from vault_wallet where user_id = me) then return jsonb_build_object('allowed', true, 'needs_team', true); end if;
  w := vault_wallet_lock(me);
  perform vault_sync_board(me);
  select * into dd from vault_daily where user_id = me and vault_daily.day = dn;
  select * into lad from vault_ladder where user_id = me;
  select id into mid from vault_matches where user_id = me and status = 'live' order by id desc limit 1;
  select * into wk from vault_weeks where user_id = me and week = vault_week() - 7 and not claimed;
  if found then
    select count(*) + 1 into rk from vault_weeks x where x.week = wk.week and (x.points > wk.points or (x.points = wk.points and x.wins > wk.wins));
    prize := jsonb_build_object('rank', rk, 'coins', case when rk <= 1 then 5000 when rk <= 3 then 3000 when rk <= 10 then 1500 when rk <= 50 then 700 when rk <= 100 then 300 else 0 end);
  end if;
  return jsonb_build_object('allowed', true, 'day', dn,
    'wallet', jsonb_build_object('coins', w.coins, 'energy', w.energy, 'next_in', case when w.energy >= 10 then 0 else greatest(0, 1800 - floor(extract(epoch from now() - w.energy_at))::int) end,
      'boosts', w.boosts, 'picks', w.board_picks, 'streak', w.streak, 'login_ready', w.last_login is distinct from dn,
      'fav_team', w.fav_team, 'ads_left', case when w.ads_day = dn then greatest(0, 3 - w.ads_used) else 3 end),
    'cards', (select coalesce(jsonb_agg(vault_snap(id) order by id), '[]'::jsonb) from vault_cards where user_id = me),
    'lineup', (select to_jsonb(cards) from vault_lineups where user_id = me),
    'board', vault_board_view(me),
    'missions', (select jsonb_agg(m || jsonb_build_object('prog', coalesce((dd.counts->>(m->>'key'))::int, 0), 'claimed', coalesce(m->>'id' = any (dd.claimed), false)) order by k)
      from generate_series(0, 2) k, lateral (select vault_missions()->((3 * dn + k) % 7) m) z),
    'ladder', jsonb_build_object('rating', lad.rating, 'games', lad.games, 'wins', lad.wins, 'losses', lad.losses,
      'week_points', coalesce((select points from vault_weeks where user_id = me and week = vault_week()), 0)),
    'sets_claimed', (select coalesce(jsonb_agg(set_id order by claimed_at), '[]'::jsonb) from vault_set_claims where user_id = me),
    'limit', 250,
    'prize', prize,
    'match', case when mid is null then null else vault_match_view(mid) end);
end $$;

-- once per account: the favorite team's starter five (four Bronze role players and a Silver star)
create or replace function public.vault_start(p_team text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid();
begin
  perform vault_init(me, upper(p_team));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.vault_set_lineup(p_cards bigint[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid();
begin
  perform vault_wallet_lock(me);
  if coalesce(array_length(p_cards, 1), 0) <> 5 or (select count(distinct x) from unnest(p_cards) x) <> 5 then raise exception 'Pick five cards.'; end if;
  if (select count(*) from vault_cards where user_id = me and id = any (p_cards)) <> 5 then raise exception 'Those are not your cards.'; end if;
  if (select count(distinct split_part(card_id, '@', 1)) from vault_cards where id = any (p_cards)) <> 5 then raise exception 'Five different players.'; end if;
  insert into vault_lineups (user_id, cards, updated_at) values (me, p_cards, now()) on conflict (user_id) do update set cards = excluded.cards, updated_at = now();
  perform vault_save_five(me);
  return jsonb_build_object('ok', true);
end $$;

-- the store: one pack that follows your board. Its tier is your ladder tier capped by the board's tier, the same as the
-- board's cards, so coins never buy past your level. 3 cards (pay 3), 10 (pay 9), 25 (pay 20). Same numbers as js/vault-rules.js.
drop function if exists public.vault_open_pack(int);
create or replace function public.vault_buy_cards(p_bundle int) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); w vault_wallet; bt int; lad int; base int; n int; pay int; price int; res jsonb := '[]'::jsonb; i int; r int; t int; nid bigint;
begin
  if p_bundle not in (0, 1, 2) then raise exception 'No such pack.'; end if;
  n := (array[3, 10, 25])[p_bundle + 1]; pay := (array[3, 9, 20])[p_bundle + 1];
  w := vault_wallet_lock(me);
  select step / 3 into bt from vault_boards where user_id = me;
  lad := vault_ladder_tier(vault_avg(vault_lineup_cards(me)));
  base := least(lad, coalesce(bt, 0));
  price := (array[80, 160, 320, 640, 1100, 1900, 3200, 5200, 8000, 12000])[base + 1] * pay;
  if vault_room(me) < n then raise exception 'Not enough room in your collection (250). Sell or feed cards.'; end if;
  if w.coins < price then raise exception 'Not enough coins.'; end if;
  update vault_wallet set coins = coins - price where user_id = me;
  for i in 1..n loop
    r := floor(random() * 100);
    t := case when r < 8 then base + 1 when r < 54 then base when r < 86 then base - 1 else base - 2 end;
    t := greatest(0, least(t, bt, 9));
    insert into vault_cards (user_id, card_id) values (me, vault_rand_card(t)) returning id into nid;
    res := res || jsonb_build_array(vault_snap(nid));
  end loop;
  perform vault_bump(me, 'packs', 1);
  return jsonb_build_object('cards', res, 'price', price);
end $$;

-- a boost for 300 coins, one use (R.BOOST_PRICE)
create or replace function public.vault_buy_boost(p_boost text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); w vault_wallet;
begin
  if p_boost not in ('hot', 'clamp', 'pass', 'clutch') then raise exception 'No such boost.'; end if;
  w := vault_wallet_lock(me);
  if w.coins < 300 then raise exception 'Not enough coins.'; end if;
  update vault_wallet set coins = coins - 300, boosts = boosts || jsonb_build_object(p_boost, coalesce((w.boosts->>p_boost)::int, 0) + 1) where user_id = me;
  return jsonb_build_object('boost', p_boost);
end $$;

create or replace function public.vault_start_match(p_kind text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); w vault_wallet; mine jsonb; av int; t int; f vault_fives; myr int; oppc jsonb; oname text; ouser uuid := null; orat int := null; mid bigint;
begin
  if p_kind not in ('bot', 'ranked') then raise exception 'No such game.'; end if;
  w := vault_wallet_lock(me);
  select id into mid from vault_matches where user_id = me and status = 'live' order by id desc limit 1;
  if mid is not null then return vault_match_view(mid); end if;
  if w.energy < 1 then raise exception 'No energy left.'; end if;
  mine := vault_lineup_cards(me);
  if jsonb_array_length(mine) <> 5 then raise exception 'Set a lineup of five first.'; end if;
  av := vault_avg(mine); t := vault_ladder_tier(av);
  if p_kind = 'ranked' then
    insert into vault_ladder (user_id) values (me) on conflict do nothing;
    select rating into myr from vault_ladder where user_id = me;
    select fv.* into f from vault_fives fv left join vault_ladder l on l.user_id = fv.user_id
      where fv.user_id <> me order by abs(coalesce(l.rating, 1000) - myr) + random() * 150 limit 1;
    if found then oppc := f.cards; oname := f.name; ouser := f.user_id; select rating into orat from vault_ladder where user_id = f.user_id; orat := coalesce(orat, 1000);
    else oppc := vault_bot_five(t, av); oname := 'Ghost Five'; orat := myr; end if;
    -- a saved five is played with its own slot numbers
    select jsonb_agg(c || jsonb_build_object('uid', o - 1) order by o) into oppc from jsonb_array_elements(oppc) with ordinality a(c, o);
  else
    oppc := vault_bot_five(t, av);
    oname := (array['Night Shift','Glass Cleaners','Bench Mob','Iron Five','Fast Break Club','Paint Patrol','Corner Three','Full Court','Pick and Roll','Backdoor Bunch','Shot Clock','The Rim Rattlers'])[floor(random() * 12)::int + 1];
  end if;
  update vault_wallet set energy = energy - 1, energy_at = case when energy >= 10 then now() else energy_at end where user_id = me;
  insert into vault_matches (user_id, kind, opp_name, opp_user, opp_rating, tier, my_cards, opp_cards, quarters, ot_q)
    values (me, p_kind, oname, ouser, orat, t, mine, oppc, vault_gen_quarters(), jsonb_build_object('stats', jsonb_build_array((array['off','def','reb','pm'])[floor(random() * 4)::int + 1]), 'rule', 'null'::jsonb, 'n', 1))
    returning id into mid;
  return vault_match_view(mid);
end $$;

create or replace function public.vault_play_quarter(p_match bigint, p_cards bigint[], p_boost text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); m vault_matches; w vault_wallet; q jsonb; n int; mine jsonb; oppi int[]; oppc jsonb; ms int; os int; win text; bo text := nullif(p_boost, ''); ot boolean; late boolean; usedi int[]; autoi int[];
begin
  select * into m from vault_matches where id = p_match and user_id = me for update;
  if not found or m.status <> 'live' then raise exception 'That game is over.'; end if;
  ot := m.q >= 4;
  q := case when ot then m.ot_q else m.quarters->m.q end;
  n := (q->>'n')::int;
  -- past the pick clock: the server picks your best fit, no boost
  late := now() > m.q_at + interval '25 seconds';
  if late then
    bo := null;
    select coalesce(array_agg((o - 1)::int), '{}') into usedi from jsonb_array_elements(m.my_cards) with ordinality a(c, o) where (c->>'uid')::bigint = any (m.my_used);
    autoi := case when ot then vault_bot_ot_pick(m.my_cards, q) else vault_bot_pick(m.my_cards, usedi, q) end;
    p_cards := array(select (m.my_cards->x->>'uid')::bigint from unnest(autoi) with ordinality u(x, o) order by o);
  end if;
  if coalesce(array_length(p_cards, 1), 0) <> n or (select count(distinct x) from unnest(p_cards) x) <> n then raise exception 'Pick % card(s).', n; end if;
  if (select count(*) from jsonb_array_elements(m.my_cards) c where (c->>'uid')::bigint = any (p_cards)) <> n then raise exception 'Those cards are not in this game.'; end if;
  if not ot and p_cards && m.my_used then raise exception 'A card plays one quarter.'; end if;
  if bo is not null then
    if bo not in ('hot', 'clamp', 'pass', 'clutch') or (ot and bo = 'pass') or (not ot and bo = 'clutch') then raise exception 'That boost does not fit here.'; end if;
    w := vault_wallet_lock(me);
    if coalesce((w.boosts->>bo)::int, 0) < 1 then raise exception 'You have none of that boost.'; end if;
    update vault_wallet set boosts = boosts || jsonb_build_object(bo, (w.boosts->>bo)::int - 1) where user_id = me;
  end if;
  select jsonb_agg(c order by array_position(p_cards, (c->>'uid')::bigint)) into mine from jsonb_array_elements(m.my_cards) c where (c->>'uid')::bigint = any (p_cards);
  oppi := case when ot then vault_bot_ot_pick(m.opp_cards, q) else vault_bot_pick(m.opp_cards, m.opp_used, q) end;
  select jsonb_agg(m.opp_cards->x order by o) into oppc from unnest(oppi) with ordinality u(x, o);
  ms := vault_side_q(mine, q, bo, false);
  os := vault_side_q(oppc, q, null, bo = 'clamp');
  win := case when ms > os then 'me' when os > ms then 'opp' else 'tie' end;
  m.log := m.log || jsonb_build_array(jsonb_build_object('q', m.q, 'my', to_jsonb(p_cards), 'opp', to_jsonb(oppi), 'ms', ms, 'os', os, 'boost', bo, 'w', win, 'auto', late));
  if not ot then
    m.my_used := m.my_used || p_cards; m.opp_used := m.opp_used || oppi;
    if win = 'me' then m.my_wins := m.my_wins + 1; elsif win = 'opp' then m.opp_wins := m.opp_wins + 1; end if;
    m.q := m.q + 1;
  end if;
  update vault_matches set log = m.log, my_used = m.my_used, opp_used = m.opp_used, my_wins = m.my_wins, opp_wins = m.opp_wins, q = m.q, q_at = now() where id = m.id;
  if ot then
    -- an overtime tie goes to the five with more total strength, then to you
    perform vault_finish(me, m.id, win = 'me' or (win = 'tie' and vault_avg(m.my_cards) >= vault_avg(m.opp_cards)), false);
  elsif m.q = 4 and m.my_wins <> m.opp_wins then
    perform vault_finish(me, m.id, m.my_wins > m.opp_wins, false);
  end if;
  return vault_match_view(m.id);
end $$;

create or replace function public.vault_forfeit(p_match bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid();
begin
  if not exists (select 1 from vault_matches where id = p_match and user_id = me and status = 'live') then raise exception 'That game is over.'; end if;
  perform vault_finish(me, p_match, false, true);
  return vault_match_view(p_match);
end $$;

create or replace function public.vault_pick_board(p_idx int) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); w vault_wallet; b vault_boards; tile jsonb; nid bigint := null; leveled boolean := false; got jsonb; sold int := null; bonus int := 0;
begin
  w := vault_wallet_lock(me);
  perform vault_sync_board(me);
  if w.board_picks < 1 then raise exception 'No picks left. Play a game.'; end if;
  select * into b from vault_boards where user_id = me for update;
  if p_idx < 0 or p_idx > 24 then raise exception 'No such tile.'; end if;
  tile := b.tiles->p_idx;
  if (tile->>'open')::boolean then raise exception 'Already flipped.'; end if;
  if tile->>'k' in ('card', 'top') and vault_room(me) < 1 then
    -- a full collection: the card is quick-sold on the spot
    sold := vault_sell((tile->'card'->>'tier')::int, false, 0, (tile->'card'->>'level')::int);
    update vault_wallet set coins = coins + sold where user_id = me;
  elsif tile->>'k' in ('card', 'top') then
    insert into vault_cards (user_id, card_id, level) values (me, tile->'card'->>'card_id', (tile->'card'->>'level')::int) returning id into nid;
    got := vault_snap(nid);
  elsif tile->>'k' = 'coins' then update vault_wallet set coins = coins + (tile->>'coins')::int where user_id = me;
  elsif tile->>'k' = 'energy' then update vault_wallet set energy = greatest(energy, 10), energy_at = now() where user_id = me;
  elsif tile->>'k' = 'boost' then update vault_wallet set boosts = boosts || jsonb_build_object(tile->>'boost', coalesce((boosts->>(tile->>'boost'))::int, 0) + 1) where user_id = me;
  end if;
  update vault_wallet set board_picks = board_picks - 1 where user_id = me;
  update vault_boards set tiles = jsonb_set(tiles, array[p_idx::text, 'open'], 'true'::jsonb), updated_at = now() where user_id = me;
  perform vault_bump(me, 'picks', 1);
  if tile->>'k' = 'top' then
    -- the top card resets the board at your five's rank, with coins
    leveled := true; bonus := 100 * (b.step / 3 + 1);
    update vault_wallet set coins = coins + bonus where user_id = me;
    perform vault_new_board(me, vault_rank_step(vault_avg(vault_lineup_cards(me))));
  end if;
  return jsonb_build_object('tile', tile || jsonb_build_object('i', p_idx, 'open', true), 'card', got, 'sold', sold, 'leveled', leveled, 'bonus', bonus);
end $$;

create or replace function public.vault_feed(p_target bigint, p_food bigint[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); w vault_wallet; tg record; f record; gain int := 0; fee int; lvl int; nxp int; n int := coalesce(array_length(p_food, 1), 0);
begin
  w := vault_wallet_lock(me);
  select o.*, c.tier from vault_cards o join vault_catalog c on c.id = o.card_id where o.id = p_target and o.user_id = me into tg;
  if not found then raise exception 'That card is not yours.'; end if;
  if tg.level >= 10 then raise exception 'Already level 10.'; end if;
  if n < 1 or (select count(distinct x) from unnest(p_food) x) <> n or p_target = any (p_food) then raise exception 'Pick cards to feed.'; end if;
  if (select count(*) from vault_cards where user_id = me and id = any (p_food)) <> n then raise exception 'Those cards are not yours.'; end if;
  if exists (select 1 from vault_lineups where user_id = me and cards && p_food) then raise exception 'Take them out of the lineup first.'; end if;
  fee := n * (10 + 10 * tg.tier);
  if w.coins < fee then raise exception 'Not enough coins.'; end if;
  for f in select o.level, o.card_id, o.pro, o.stars, c.tier from vault_cards o join vault_catalog c on c.id = o.card_id where o.id = any (p_food) loop
    gain := gain + vault_feed_xp(f.tier, f.level, f.pro, f.stars) * (case when split_part(f.card_id, '@', 1) = split_part(tg.card_id, '@', 1) then 2 else 1 end);
  end loop;
  lvl := tg.level; nxp := tg.xp + gain;
  while lvl < 10 and nxp >= vault_xp_need(lvl, tg.tier) loop nxp := nxp - vault_xp_need(lvl, tg.tier); lvl := lvl + 1; end loop;
  if lvl >= 10 then nxp := 0; end if;
  delete from vault_cards where user_id = me and id = any (p_food);
  update vault_cards set level = lvl, xp = nxp where id = p_target;
  update vault_wallet set coins = coins - fee where user_id = me;
  perform vault_bump(me, 'fed', n);
  return jsonb_build_object('card', vault_snap(p_target), 'fee', fee, 'xp', gain);
end $$;

create or replace function public.vault_combine(p_a bigint, p_b bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); a vault_cards; b vault_cards; keep bigint; gone bigint; lu bigint[];
begin
  perform vault_wallet_lock(me);
  select * into a from vault_cards where id = p_a and user_id = me for update;
  select * into b from vault_cards where id = p_b and user_id = me for update;
  if a.id is null or b.id is null or a.id = b.id then raise exception 'Pick two of your cards.'; end if;
  if a.card_id <> b.card_id then raise exception 'Same player, same season and tier.'; end if;
  if a.pro <> b.pro or a.stars <> b.stars then raise exception 'Both must be the same: two cards, or two Pros with the same stars.'; end if;
  if a.pro and a.stars >= 3 then raise exception 'Already 3 stars.'; end if;
  select cards into lu from vault_lineups where user_id = me;
  keep := case when b.id = any (coalesce(lu, '{}')) then b.id else a.id end;
  gone := case when keep = a.id then b.id else a.id end;
  if not a.pro then
    update vault_cards set pro = true, pro_pct = 10 + (a.level + b.level) / 2, level = greatest(a.level, b.level), xp = 0, games = a.games + b.games where id = keep;
  else
    update vault_cards set stars = a.stars + 1, pro_pct = greatest(a.pro_pct, b.pro_pct), level = greatest(a.level, b.level), xp = 0, games = a.games + b.games where id = keep;
  end if;
  delete from vault_cards where id = gone;
  if keep = any (coalesce(lu, '{}')) then perform vault_save_five(me); end if;
  return jsonb_build_object('card', vault_snap(keep));
end $$;

create or replace function public.vault_quick_sell(p_cards bigint[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); total int; n int := coalesce(array_length(p_cards, 1), 0);
begin
  perform vault_wallet_lock(me);
  if n < 1 or (select count(*) from vault_cards where user_id = me and id = any (p_cards)) <> n then raise exception 'Those cards are not yours.'; end if;
  if exists (select 1 from vault_lineups where user_id = me and cards && p_cards) then raise exception 'Take them out of the lineup first.'; end if;
  select sum(vault_sell(c.tier, o.pro, o.stars, o.level)) into total from vault_cards o join vault_catalog c on c.id = o.card_id where o.id = any (p_cards);
  delete from vault_cards where user_id = me and id = any (p_cards);
  update vault_wallet set coins = coins + total where user_id = me;
  return jsonb_build_object('coins', total, 'sold', n);
end $$;

create or replace function public.vault_claim_login() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); w vault_wallet; d int := vault_day(); s int; c int;
begin
  w := vault_wallet_lock(me);
  if w.last_login = d then raise exception 'Come back tomorrow.'; end if;
  s := case when w.last_login = d - 1 then w.streak + 1 else 1 end;
  c := 100 + 50 * least(s - 1, 6);
  update vault_wallet set coins = coins + c, streak = s, last_login = d where user_id = me;
  return jsonb_build_object('coins', c, 'streak', s);
end $$;

create or replace function public.vault_claim_mission(p_id text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); d int := vault_day(); m jsonb; dd vault_daily;
begin
  perform vault_wallet_lock(me);
  select x into m from generate_series(0, 2) k, lateral (select vault_missions()->((3 * d + k) % 7) x) z where x->>'id' = p_id;
  if m is null then raise exception 'Not one of today''s missions.'; end if;
  select * into dd from vault_daily where user_id = me and day = d for update;
  if not found or coalesce((dd.counts->>(m->>'key'))::int, 0) < (m->>'goal')::int then raise exception 'Not done yet.'; end if;
  if p_id = any (dd.claimed) then raise exception 'Already claimed.'; end if;
  update vault_daily set claimed = claimed || p_id where user_id = me and day = d;
  update vault_wallet set coins = coins + (m->>'coins')::int,
    boosts = case when m ? 'boost' then boosts || jsonb_build_object(m->>'boost', coalesce((boosts->>(m->>'boost'))::int, 0) + 1) else boosts end where user_id = me;
  return jsonb_build_object('coins', (m->>'coins')::int, 'boost', m->>'boost');
end $$;

-- p_how: 'coins' (150) or 'ad' (3 a day). The ad is a stub: wire it to the ad network's reward callback before going live.
create or replace function public.vault_refill_energy(p_how text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); w vault_wallet; d int := vault_day();
begin
  w := vault_wallet_lock(me);
  if w.energy >= 10 then raise exception 'Energy is full.'; end if;
  if p_how = 'coins' then
    if w.coins < 150 then raise exception 'Not enough coins.'; end if;
    update vault_wallet set coins = coins - 150, energy = 10, energy_at = now() where user_id = me;
  elsif p_how = 'ad' then
    if w.ads_day = d and w.ads_used >= 3 then raise exception 'No more ads today.'; end if;
    update vault_wallet set energy = 10, energy_at = now(), ads_day = d, ads_used = case when w.ads_day = d then w.ads_used + 1 else 1 end where user_id = me;
  else raise exception 'No such refill.'; end if;
  return jsonb_build_object('energy', 10);
end $$;

-- a completed set, once per account: coins, its COLLECTOR card, a free pack one tier up, and the badge (the claim row)
create or replace function public.vault_claim_set(p_set text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); st vault_sets; nid bigint; pack jsonb;
begin
  perform vault_wallet_lock(me);
  select * into st from vault_sets where id = p_set;
  if not found then raise exception 'No such set.'; end if;
  if exists (select 1 from vault_set_claims where user_id = me and set_id = p_set) then raise exception 'Already claimed.'; end if;
  if exists (select x from unnest(st.cards) x except select card_id from vault_cards where user_id = me) then raise exception 'The set is not complete.'; end if;
  if vault_room(me) < 4 then raise exception 'Make room for 4 cards first (250 max).'; end if;
  insert into vault_set_claims (user_id, set_id) values (me, p_set);
  update vault_wallet set coins = coins + st.coins where user_id = me;
  insert into vault_cards (user_id, card_id) values (me, st.reward) returning id into nid;
  pack := vault_roll_pack(me, st.pack);
  return jsonb_build_object('coins', st.coins, 'card', vault_snap(nid), 'pack', pack, 'pack_name', vault_packs()->st.pack->>'name');
end $$;

create or replace function public.vault_ladder_top() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid();
begin
  return coalesce((select jsonb_agg(r order by (r->>'rank')::int) from (
    select jsonb_build_object('rank', row_number() over (order by w.points desc, w.wins desc, w.user_id), 'name', coalesce(p.username, 'Player'), 'points', w.points, 'wins', w.wins,
      'games', w.games, 'rating', coalesce(l.rating, 1000), 'me', w.user_id = me) r
    from vault_weeks w left join profiles p on p.id = w.user_id left join vault_ladder l on l.user_id = w.user_id
    where w.week = vault_week() order by w.points desc, w.wins desc, w.user_id limit 100) x), '[]'::jsonb);
end $$;

create or replace function public.vault_claim_weekly() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); wk vault_weeks; rk int; c int;
begin
  perform vault_wallet_lock(me);
  select * into wk from vault_weeks where user_id = me and week = vault_week() - 7 and not claimed for update;
  if not found then raise exception 'Nothing to claim.'; end if;
  select count(*) + 1 into rk from vault_weeks x where x.week = wk.week and (x.points > wk.points or (x.points = wk.points and x.wins > wk.wins));
  c := case when rk <= 1 then 5000 when rk <= 3 then 3000 when rk <= 10 then 1500 when rk <= 50 then 700 when rk <= 100 then 300 else 0 end;
  update vault_weeks set claimed = true where week = wk.week and user_id = me;
  update vault_wallet set coins = coins + c where user_id = me;
  return jsonb_build_object('rank', rk, 'coins', c);
end $$;

-- ---------- who can call what ----------
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'vault\_%' loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function public.vault_state() to authenticated;
grant execute on function public.vault_start(text) to authenticated;
grant execute on function public.vault_set_lineup(bigint[]) to authenticated;
grant execute on function public.vault_buy_cards(int) to authenticated;
grant execute on function public.vault_start_match(text) to authenticated;
grant execute on function public.vault_buy_boost(text) to authenticated;
grant execute on function public.vault_play_quarter(bigint, bigint[], text) to authenticated;
grant execute on function public.vault_forfeit(bigint) to authenticated;
grant execute on function public.vault_pick_board(int) to authenticated;
grant execute on function public.vault_feed(bigint, bigint[]) to authenticated;
grant execute on function public.vault_combine(bigint, bigint) to authenticated;
grant execute on function public.vault_quick_sell(bigint[]) to authenticated;
grant execute on function public.vault_claim_login() to authenticated;
grant execute on function public.vault_claim_mission(text) to authenticated;
grant execute on function public.vault_refill_energy(text) to authenticated;
grant execute on function public.vault_claim_set(text) to authenticated;
grant execute on function public.vault_ladder_top() to authenticated;
grant execute on function public.vault_claim_weekly() to authenticated;
