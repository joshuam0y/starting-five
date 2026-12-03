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
-- quests: weekly (resets Monday), lifetime counters and milestone claims, the one timed 24 hour quest, bot challenges, who you played this week
create table if not exists public.vault_weekly (user_id uuid not null, week date not null, counts jsonb not null default '{}'::jsonb, claimed text[] not null default '{}', primary key (user_id, week));
create table if not exists public.vault_life (user_id uuid primary key, counts jsonb not null default '{}'::jsonb, claimed text[] not null default '{}');
create table if not exists public.vault_timed (user_id uuid primary key, offers text[] not null, picked text, base jsonb, expires timestamptz);
create table if not exists public.vault_chal (user_id uuid not null, tier int not null, idx int not null, wins int not null default 0, claimed boolean not null default false, primary key (user_id, tier, idx));
create table if not exists public.vault_opps (user_id uuid not null, opp uuid not null, week date not null, primary key (user_id, opp, week));
alter table public.vault_matches add column if not exists chal_tier int;
alter table public.vault_matches add column if not exists chal_idx int;
create table if not exists public.vault_ladder (user_id uuid primary key, rating int not null default 1000, games int not null default 0, wins int not null default 0, losses int not null default 0, updated_at timestamptz not null default now());
create table if not exists public.vault_weeks (week date not null, user_id uuid not null, points int not null default 0, wins int not null default 0, games int not null default 0, claimed boolean not null default false, primary key (week, user_id));
alter table public.vault_wallet add column if not exists chase text;   -- the set a player is chasing: packs lean toward its missing cards
create table if not exists public.vault_sets (id text primary key, name text not null, kind text not null, cards text[] not null, coins int not null, reward text not null, pack int not null);
create table if not exists public.vault_set_claims (user_id uuid not null, set_id text not null, claimed_at timestamptz not null default now(), primary key (user_id, set_id));   -- also the badges
create table if not exists public.vault_daily (user_id uuid not null, day int not null, counts jsonb not null default '{}'::jsonb, claimed text[] not null default '{}', primary key (user_id, day));

do $$ declare t text; begin
  foreach t in array array['vault_testers','vault_catalog','vault_cards','vault_wallet','vault_boards','vault_lineups','vault_fives','vault_matches','vault_ladder','vault_weeks','vault_daily','vault_sets','vault_set_claims','vault_weekly','vault_life','vault_timed','vault_chal','vault_opps'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- rules (mirrors js/vault-rules.js) ----------
drop function if exists public.vault_pow(int, int, int, int, int);
create or replace function public.vault_pow(raw int, tier int, lvl int, pro int, stars int, pres int default 0) returns int language sql immutable as $$
  select ((5 + raw) * (array[100,132,174,230,303,400,528,697,920,1214])[tier + 1] * (100 + 2 * (lvl - 1) + pro + 4 * stars)) / 10000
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
create or replace function public.vault_rank_at(t int) returns int language sql immutable as $$ select (array[88, 115, 158, 219, 301, 450, 650, 920, 1300, 1850, 2600])[t + 1] $$;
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
-- who may play: every signed-in account (launched 2026-12-01). To go back to testers only: select me is not null and exists (select 1 from vault_testers where user_id = me)
create or replace function public.vault_can(me uuid) returns boolean language sql stable security definer set search_path = public as $$
  select me is not null
$$;
create or replace function public.vault_uid() returns uuid language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not vault_can(me) then raise exception 'Not available'; end if;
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
-- the pinned set (vault_wallet.chase): about a third of the cards a pack rolls become a card that set is missing, nearest to the rolled tier and never above one tier over it,
-- so the tier odds (and pack value) stay the same and a set's top cards only drop once your board can roll that tier. A current roster set takes any version of a player.
create or replace function public.vault_chase_card(me uuid, t int, skip text[]) returns text language plpgsql volatile security definer set search_path = public as $$
declare ch text; pick text;
begin
  select chase into ch from vault_wallet where user_id = me;
  if ch is null or random() >= 0.35 then return null; end if;   -- 35%: a small set takes about three days of coins
  select x.id into pick from vault_sets s cross join lateral unnest(s.cards) x(id) join vault_catalog c on c.id = x.id
   where s.id = ch and c.tier <= t + 1
     and not exists (select 1 from vault_cards o where o.user_id = me and (o.card_id = x.id or (s.kind = 'current' and regexp_replace(o.card_id, 't[0-9]+$', '') = x.id)))
     and not (split_part(x.id, '@', 1) = any (skip))
   order by abs(c.tier - t), random() limit 1;
  return pick;
end $$;
create or replace function public.vault_rand_card_me(me uuid, t int) returns text language plpgsql volatile security definer set search_path = public as $$
begin
  return coalesce(vault_chase_card(me, t, '{}'), vault_rand_card(t));
end $$;
create or replace function public.vault_set_chase(p_set text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid();
begin
  perform vault_wallet_lock(me);
  if p_set is not null and not exists (select 1 from vault_sets where id = p_set) then raise exception 'No such set.'; end if;
  update vault_wallet set chase = p_set where user_id = me;
  return jsonb_build_object('chase', p_set);
end $$;
grant execute on function public.vault_set_chase(text) to authenticated;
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
    insert into vault_cards (user_id, card_id) values (me, vault_rand_card_me(me, coalesce(t, 0))) returning id into nid;
    res := res || jsonb_build_array(vault_snap(nid));
  end loop;
  return res;
end $$;
drop function if exists public.vault_bump(uuid, text, int);
create or replace function public.vault_bump(me uuid, k text, n int) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into vault_daily (user_id, day, counts) values (me, vault_day(), jsonb_build_object(k, n))
  on conflict (user_id, day) do update set counts = vault_daily.counts || jsonb_build_object(k, coalesce((vault_daily.counts->>k)::int, 0) + n);
  insert into vault_weekly (user_id, week, counts) values (me, vault_week(), jsonb_build_object(k, n))
  on conflict (user_id, week) do update set counts = vault_weekly.counts || jsonb_build_object(k, coalesce((vault_weekly.counts->>k)::int, 0) + n);
  insert into vault_life (user_id, counts) values (me, jsonb_build_object(k, n))
  on conflict (user_id) do update set counts = vault_life.counts || jsonb_build_object(k, coalesce((vault_life.counts->>k)::int, 0) + n);
end $$;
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
    then vault_cat_snap(vault_rand_card(bt + 1), 1, 0, 0)
    else vault_cat_snap(vault_rand_card(9), 1, 0, 0) end));
  for k in 0..20 loop
    if k < 2 then t := least(base + 1, bt);
    else x := random(); t := greatest(0, case when x < 0.5 then base when x < 0.85 then base - 1 else base - 2 end); end if;
    tiles := tiles || jsonb_build_array(jsonb_build_object('k', 'card', 'card', vault_cat_snap(vault_rand_card_me(me, t), 1, 0, 0)));
  end loop;
  -- two coin piles (150 + 75 per tier) and one boost (R.boardCoins)
  tiles := tiles || jsonb_build_array(jsonb_build_object('k', 'coins', 'coins', 150 + 75 * bt), jsonb_build_object('k', 'coins', 'coins', 150 + 75 * bt),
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
create table if not exists public.vault_start (team text not null, card_id text not null, primary key (team, card_id));   -- the five each team starts with (real catalog cards)
drop function if exists public.vault_init(uuid);
-- the first visit (vault_start): coins, energy, one of each boost, the picked team's real top five as the lineup (1 Gold, 2 Silver, 2 Bronze) plus 3 random Bronze players on the bench, a Bronze 1 board
create or replace function public.vault_init(me uuid, p_team text) returns void language plpgsql security definer set search_path = public as $$
declare ids bigint[];
begin
  if (select count(*) from vault_start where team = p_team) <> 5 then raise exception 'Pick a team.'; end if;
  insert into vault_wallet (user_id, coins, energy, energy_at, boosts, fav_team) values (me, 0, 10, now(), '{"hot":1,"clamp":1,"pass":1,"clutch":1}'::jsonb, p_team) on conflict do nothing;
  if not found then raise exception 'You already have your starter five.'; end if;
  with x as (insert into vault_cards (user_id, card_id) select me, c.id from vault_start s join vault_catalog c on c.id = s.card_id where s.team = p_team order by c.tier desc, c.ovr desc, c.id returning id)
  select array_agg(id order by id) into ids from x;
  -- three random Bronze players from today's rosters sit on the bench
  insert into vault_cards (user_id, card_id)
    select me, id from (select distinct on (split_part(id, '@', 1)) id from vault_catalog
      where tier = 0 and season = 2027 and starter is null and reward_of is null
        and split_part(id, '@', 1) not in (select split_part(card_id, '@', 1) from vault_start where team = p_team)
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
  for lvl in 1..(10 + t) loop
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
  if m.kind = 'chal' and won and not forfeit then
    insert into vault_chal (user_id, tier, idx, wins) values (me, m.chal_tier, m.chal_idx, 1) on conflict (user_id, tier, idx) do update set wins = vault_chal.wins + 1;
  end if;
  if m.kind = 'ranked' and m.opp_user is not null then
    select rating into r from vault_ladder where user_id = me;
    d := round(32 * ((case when won then 1 else 0 end) - 1 / (1 + power(10, (coalesce(m.opp_rating, r) - r) / 400.0))));
    update vault_ladder set rating = greatest(0, rating + d), games = games + 1, wins = wins + (case when won then 1 else 0 end), losses = losses + (case when won then 0 else 1 end), updated_at = now() where user_id = me;
    insert into vault_weeks (week, user_id, points, wins, games) values (wk, me, case when won then 3 else 1 end, case when won then 1 else 0 end, 1)
    on conflict (week, user_id) do update set points = vault_weeks.points + excluded.points, wins = vault_weeks.wins + excluded.wins, games = vault_weeks.games + 1;
    perform vault_bump(me, 'ranked', 1);
  elsif m.kind = 'ranked' then
    perform vault_bump(me, 'ranked', 1);
  end if;
  perform vault_bump(me, 'games', 1);
  if won then perform vault_bump(me, 'wins', 1); end if;
  if won and m.my_wins = 4 then perform vault_bump(me, 'sweeps', 1); end if;
  update vault_matches set status = case when won then 'won' else 'lost' end, reward = jsonb_build_object('coins', c_add, 'picks', p_add, 'rating', d, 'forfeit', forfeit) where id = p_id;
end $$;


-- ---------- quests and challenges (mirrors R.WEEKLY, R.LIFE, R.TIMED in js/vault-rules.js) ----------
create or replace function public.vault_weekly_defs() returns jsonb language sql immutable as $$ select '[
  {"id":"w_win10","key":"wins","goal":10,"coins":800},
  {"id":"w_play20","key":"games","goal":20,"coins":700},
  {"id":"w_pick25","key":"picks","goal":25,"coins":600},
  {"id":"w_feed20","key":"fed","goal":20,"coins":600},
  {"id":"w_pack3","key":"packs","goal":3,"coins":600},
  {"id":"w_sweep2","key":"sweeps","goal":2,"coins":900},
  {"id":"w_rank5","key":"ranked","goal":5,"coins":700}]'::jsonb $$;
create or replace function public.vault_life_defs() returns jsonb language sql immutable as $$ select '[
  {"id":"l_win5","key":"wins","goal":5,"coins":300},
  {"id":"l_win10","key":"wins","goal":10,"coins":500},
  {"id":"l_win25","key":"wins","goal":25,"coins":700},
  {"id":"l_win50","key":"wins","goal":50,"coins":1000},
  {"id":"l_win100","key":"wins","goal":100,"coins":2000},
  {"id":"l_win250","key":"wins","goal":250,"coins":4000},
  {"id":"l_win500","key":"wins","goal":500,"coins":8000},
  {"id":"l_win1000","key":"wins","goal":1000,"coins":10000},
  {"id":"l_game10","key":"games","goal":10,"coins":300},
  {"id":"l_game25","key":"games","goal":25,"coins":500},
  {"id":"l_game50","key":"games","goal":50,"coins":700},
  {"id":"l_game100","key":"games","goal":100,"coins":1000},
  {"id":"l_game250","key":"games","goal":250,"coins":2000},
  {"id":"l_game500","key":"games","goal":500,"coins":4000},
  {"id":"l_game1000","key":"games","goal":1000,"coins":8000},
  {"id":"l_pick25","key":"picks","goal":25,"coins":300},
  {"id":"l_pick100","key":"picks","goal":100,"coins":500},
  {"id":"l_pick250","key":"picks","goal":250,"coins":800},
  {"id":"l_pick500","key":"picks","goal":500,"coins":1500},
  {"id":"l_pick1000","key":"picks","goal":1000,"coins":2500},
  {"id":"l_pick2000","key":"picks","goal":2000,"coins":4000},
  {"id":"l_pack3","key":"packs","goal":3,"coins":300},
  {"id":"l_pack10","key":"packs","goal":10,"coins":500},
  {"id":"l_pack25","key":"packs","goal":25,"coins":1000},
  {"id":"l_pack50","key":"packs","goal":50,"coins":2000},
  {"id":"l_pack100","key":"packs","goal":100,"coins":4000},
  {"id":"l_feed10","key":"fed","goal":10,"coins":300},
  {"id":"l_feed25","key":"fed","goal":25,"coins":500},
  {"id":"l_feed50","key":"fed","goal":50,"coins":700},
  {"id":"l_feed100","key":"fed","goal":100,"coins":1200},
  {"id":"l_feed250","key":"fed","goal":250,"coins":2500},
  {"id":"l_sweep1","key":"sweeps","goal":1,"coins":300},
  {"id":"l_sweep3","key":"sweeps","goal":3,"coins":600},
  {"id":"l_sweep5","key":"sweeps","goal":5,"coins":1000},
  {"id":"l_sweep10","key":"sweeps","goal":10,"coins":2000},
  {"id":"l_sweep25","key":"sweeps","goal":25,"coins":4000},
  {"id":"l_card25","key":"cards","goal":25,"coins":300},
  {"id":"l_card50","key":"cards","goal":50,"coins":500},
  {"id":"l_card100","key":"cards","goal":100,"coins":1000},
  {"id":"l_card150","key":"cards","goal":150,"coins":2000},
  {"id":"l_card250","key":"cards","goal":250,"coins":3500},
  {"id":"l_pro1","key":"pros","goal":1,"coins":500},
  {"id":"l_pro3","key":"pros","goal":3,"coins":1000},
  {"id":"l_pro10","key":"pros","goal":10,"coins":2500},
  {"id":"l_pro25","key":"pros","goal":25,"coins":5000},
  {"id":"l_set1","key":"sets","goal":1,"coins":500},
  {"id":"l_set3","key":"sets","goal":3,"coins":1000},
  {"id":"l_set5","key":"sets","goal":5,"coins":1500},
  {"id":"l_set10","key":"sets","goal":10,"coins":3000},
  {"id":"l_set25","key":"sets","goal":25,"coins":6000},
  {"id":"l_rank1","key":"rank","goal":1,"coins":1000},
  {"id":"l_rank2","key":"rank","goal":2,"coins":2000},
  {"id":"l_rank3","key":"rank","goal":3,"coins":3000},
  {"id":"l_rank4","key":"rank","goal":4,"coins":5000},
  {"id":"l_rank5","key":"rank","goal":5,"coins":7000},
  {"id":"l_rank6","key":"rank","goal":6,"coins":9000},
  {"id":"l_rank7","key":"rank","goal":7,"coins":10000}]'::jsonb $$;
create or replace function public.vault_timed_defs() returns jsonb language sql immutable as $$ select '[
  {"id":"t_win3","key":"wins","goal":3,"coins":500},{"id":"t_play5","key":"games","goal":5,"coins":400},{"id":"t_pick8","key":"picks","goal":8,"coins":400},
  {"id":"t_feed10","key":"fed","goal":10,"coins":450},{"id":"t_pack1","key":"packs","goal":1,"coins":350},{"id":"t_sweep1","key":"sweeps","goal":1,"coins":600}]'::jsonb $$;
create or replace function public.vault_def(defs jsonb, p_id text) returns jsonb language sql immutable as $$
  select d from jsonb_array_elements(defs) d where d->>'id' = p_id limit 1
$$;
-- this week's three (like the daily three): week number counts Mondays since 1970-01-05
create or replace function public.vault_week_num() returns int language sql stable as $$ select ((vault_week() - date '1970-01-05') / 7)::int $$;
-- a lifetime number: counters, or live counts for cards, rank, pros and sets
create or replace function public.vault_life_val(me uuid, k text) returns int language sql stable security definer set search_path = public as $$
  select case k
    when 'cards' then (select count(*)::int from vault_cards where user_id = me)
    when 'rank' then coalesce((select step / 3 from vault_boards where user_id = me), 0)
    when 'pros' then (select count(*)::int from vault_cards where user_id = me and pro)
    when 'sets' then (select count(*)::int from vault_set_claims where user_id = me)
    else coalesce((select (counts->>k)::int from vault_life where user_id = me), 0) end
$$;
-- cards for a quest or challenge pack: n cards around a base tier (the store's odds), capped at a tier
create or replace function public.vault_roll_base(me uuid, base int, n int, cap int) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare res jsonb := '[]'::jsonb; i int; r int; t int; nid bigint;
begin
  if vault_room(me) < n then raise exception 'Make room for % cards first (250 max).', n; end if;
  for i in 1..n loop
    r := floor(random() * 100);
    t := case when r < 8 then base + 1 when r < 54 then base when r < 86 then base - 1 else base - 2 end;
    t := greatest(0, least(t, cap, 9));
    insert into vault_cards (user_id, card_id) values (me, vault_rand_card_me(me, t)) returning id into nid;
    res := res || jsonb_build_array(vault_snap(nid));
  end loop;
  return res;
end $$;
-- the five of a bot challenge (R.CHAL_RULES): 0 all Pros, 1 one team, 2 all guards, 3 all bigs, 4 all legends; its level aims at your power
create or replace function public.vault_chal_five(rule int, t int, my_avg int) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare ids text[]; extra text[]; lvl int; best int := 1; gap int := null; cs jsonb; g int; pro int := case when rule = 0 then 15 else 0 end; tm text;
begin
  if rule = 1 then
    select team into tm from vault_catalog where tier = t and starter is null and reward_of is null group by team having count(distinct split_part(id, '@', 1)) >= 5 order by random() limit 1;
  end if;
  select array_agg(id) into ids from (select distinct on (split_part(id, '@', 1)) id from vault_catalog
    where tier = t and starter is null and reward_of is null
      and (rule = 0 or (rule = 1 and team = tm) or (rule = 2 and (pos like 'PG%' or pos like 'SG%')) or (rule = 3 and (pos like 'C%' or pos like 'PF%')) or (rule = 4 and season < 2024))
    order by split_part(id, '@', 1), random()) y;
  ids := coalesce(ids, '{}');
  if array_length(ids, 1) is null or array_length(ids, 1) < 5 then
    select array_agg(id) into extra from (select distinct on (split_part(id, '@', 1)) id from vault_catalog where tier = t and starter is null and reward_of is null
      and id <> all (ids) order by split_part(id, '@', 1), random()) z;
    ids := ids || coalesce(extra, '{}');
  end if;
  ids := (select array_agg(x order by random()) from unnest(ids) x);
  ids := ids[1:5];
  for lvl in 1..10 loop
    select vault_avg(jsonb_agg(vault_cat_snap(x, lvl, pro, 0))) into g from unnest(ids) x;
    if gap is null or abs(g - my_avg) < gap then gap := abs(g - my_avg); best := lvl; end if;
  end loop;
  select jsonb_agg(vault_cat_snap(x, best, pro, 0) || jsonb_build_object('uid', o - 1) order by o) into cs from unnest(ids) with ordinality u(x, o);
  return vault_with_chem(cs);
end $$;
-- a timed quest: the three offered, with progress since you picked
create or replace function public.vault_timed_view(me uuid) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare tr vault_timed; d jsonb; prog int := 0;
begin
  select * into tr from vault_timed where user_id = me;
  if found and tr.picked is not null and now() > tr.expires then delete from vault_timed where user_id = me; tr := null; end if;
  if tr.user_id is null then
    insert into vault_timed (user_id, offers) values (me, (select array_agg(x->>'id') from (select x from jsonb_array_elements(vault_timed_defs()) x order by random() limit 3) z))
    on conflict (user_id) do update set offers = excluded.offers, picked = null, base = null, expires = null returning * into tr;
  end if;
  if tr.picked is not null then
    d := vault_def(vault_timed_defs(), tr.picked);
    prog := greatest(0, vault_life_val(me, d->>'key') - coalesce((tr.base->>(d->>'key'))::int, 0));
  end if;
  return jsonb_build_object('offers', to_jsonb(tr.offers), 'picked', tr.picked, 'prog', prog, 'left', case when tr.picked is null then null else greatest(0, floor(extract(epoch from tr.expires - now()))::int) end);
end $$;

-- ---------- what the app calls: quests ----------
create or replace function public.vault_claim_wq(p_id text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); wk int := vault_week_num(); wr vault_weekly; d jsonb; ok boolean := false; k int;
begin
  perform vault_wallet_lock(me);
  for k in 0..2 loop d := vault_weekly_defs()->((3 * wk + k) % 7); if d->>'id' = p_id then ok := true; exit; end if; end loop;
  if not ok then raise exception 'Not one of this week''s quests.'; end if;
  select * into wr from vault_weekly where user_id = me and week = vault_week() for update;
  if not found or coalesce((wr.counts->>(d->>'key'))::int, 0) < (d->>'goal')::int then raise exception 'Not done yet.'; end if;
  if p_id = any (wr.claimed) then raise exception 'Already claimed.'; end if;
  update vault_weekly set claimed = claimed || p_id where user_id = me and week = vault_week();
  update vault_wallet set coins = coins + (d->>'coins')::int * vault_income_mult(me) / 100 where user_id = me;
  return jsonb_build_object('coins', (d->>'coins')::int * vault_income_mult(me) / 100);
end $$;
-- all three weekly quests claimed: a 5 card pack at your store tier (the same tier as your board's cards)
create or replace function public.vault_claim_wpack() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); wr vault_weekly; wk int := vault_week_num(); k int; bt int; base int; cards jsonb;
begin
  perform vault_wallet_lock(me);
  select * into wr from vault_weekly where user_id = me and week = vault_week() for update;
  if not found then raise exception 'Finish the three quests first.'; end if;
  if 'pack' = any (wr.claimed) then raise exception 'Already claimed.'; end if;
  for k in 0..2 loop
    if not ((vault_weekly_defs()->((3 * wk + k) % 7))->>'id' = any (wr.claimed)) then raise exception 'Claim all three quests first.'; end if;
  end loop;
  select step / 3 into bt from vault_boards where user_id = me;
  base := least(vault_ladder_tier(vault_avg(vault_lineup_cards(me))), coalesce(bt, 0));
  cards := vault_roll_base(me, base, 5, coalesce(bt, 0));
  update vault_weekly set claimed = claimed || 'pack' where user_id = me and week = vault_week();
  return jsonb_build_object('cards', cards, 'pack', vault_packs()->base->>'name');
end $$;
create or replace function public.vault_claim_life(p_id text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); d jsonb := vault_def(vault_life_defs(), p_id); lf vault_life;
begin
  perform vault_wallet_lock(me);
  if d is null then raise exception 'No such milestone.'; end if;
  insert into vault_life (user_id) values (me) on conflict do nothing;
  select * into lf from vault_life where user_id = me for update;
  if p_id = any (lf.claimed) then raise exception 'Already claimed.'; end if;
  if vault_life_val(me, d->>'key') < (d->>'goal')::int then raise exception 'Not done yet.'; end if;
  update vault_life set claimed = claimed || p_id where user_id = me;
  update vault_wallet set coins = coins + (d->>'coins')::int where user_id = me;
  return jsonb_build_object('coins', (d->>'coins')::int);
end $$;
create or replace function public.vault_timed_pick(p_id text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); tr vault_timed; v jsonb;
begin
  perform vault_wallet_lock(me);
  v := vault_timed_view(me);
  select * into tr from vault_timed where user_id = me for update;
  if tr.picked is not null then raise exception 'You already picked one.'; end if;
  if not (p_id = any (tr.offers)) then raise exception 'Not one of the three.'; end if;
  insert into vault_life (user_id) values (me) on conflict do nothing;
  update vault_timed set picked = p_id, expires = now() + interval '24 hours', base = (select counts from vault_life where user_id = me) where user_id = me;
  return vault_timed_view(me);
end $$;
create or replace function public.vault_claim_timed() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); tr vault_timed; d jsonb; v jsonb;
begin
  perform vault_wallet_lock(me);
  v := vault_timed_view(me);
  select * into tr from vault_timed where user_id = me for update;
  if tr.picked is null then raise exception 'Pick a quest first.'; end if;
  d := vault_def(vault_timed_defs(), tr.picked);
  if (v->>'prog')::int < (d->>'goal')::int then raise exception 'Not done yet.'; end if;
  delete from vault_timed where user_id = me;
  update vault_wallet set coins = coins + (d->>'coins')::int * vault_income_mult(me) / 100 where user_id = me;
  return jsonb_build_object('coins', (d->>'coins')::int * vault_income_mult(me) / 100);
end $$;
-- a bot challenge: win 3 for a 5 card pack one tier above the challenge's tier
create or replace function public.vault_claim_chal(p_tier int, p_idx int) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); c vault_chal; cards jsonb;
begin
  perform vault_wallet_lock(me);
  select * into c from vault_chal where user_id = me and tier = p_tier and idx = p_idx for update;
  if not found or c.wins < 3 then raise exception 'Win 3 first.'; end if;
  if c.claimed then raise exception 'Already claimed.'; end if;
  cards := vault_roll_base(me, least(9, p_tier + 1), 5, 9);
  update vault_chal set claimed = true where user_id = me and tier = p_tier and idx = p_idx;
  return jsonb_build_object('cards', cards, 'pack', vault_packs()->least(7, least(9, p_tier + 1))->>'name');
end $$;
-- start over (testers only): wipes your own Vault progress so you can pick a team again
create or replace function public.vault_reset_me() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from vault_testers where user_id = me) then raise exception 'Not available'; end if;
  delete from vault_cards where user_id = me; delete from vault_wallet where user_id = me; delete from vault_boards where user_id = me;
  delete from vault_lineups where user_id = me; delete from vault_fives where user_id = me; delete from vault_matches where user_id = me;
  delete from vault_ladder where user_id = me; delete from vault_weeks where user_id = me; delete from vault_set_claims where user_id = me;
  delete from vault_daily where user_id = me; delete from vault_weekly where user_id = me; delete from vault_life where user_id = me;
  delete from vault_timed where user_id = me; delete from vault_chal where user_id = me; delete from vault_opps where user_id = me;
  return jsonb_build_object('ok', true);
end $$;
-- a profile: the saved five, board rank, cards, sets and badges (anyone signed in can look at anyone who plays)
drop function if exists public.vault_profile(uuid);
create or replace function public.vault_profile(p_name text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare f vault_fives; w vault_wallet; l vault_ladder; p_user uuid;
begin
  if auth.uid() is null then return null; end if;
  select id into p_user from profiles where lower(username) = lower(p_name) limit 1;
  if p_user is null then return null; end if;
  select * into w from vault_wallet where user_id = p_user;
  if not found then return null; end if;
  select * into l from vault_ladder where user_id = p_user;
  return jsonb_build_object('five', coalesce((select to_jsonb(cards) from vault_fives where user_id = p_user), '[]'::jsonb), 'strength', coalesce((select strength from vault_fives where user_id = p_user), 0), 'step', coalesce((select step from vault_boards where user_id = p_user), 0),
    'cards', (select count(*) from vault_cards where user_id = p_user), 'rating', coalesce(l.rating, 1000), 'wins', coalesce(l.wins, 0), 'losses', coalesce(l.losses, 0),
    'sets', coalesce((select jsonb_agg(set_id order by claimed_at) from vault_set_claims where user_id = p_user), '[]'::jsonb),
    'badges', coalesce((select to_jsonb(claimed) from vault_life where user_id = p_user), '[]'::jsonb));
end $$;

-- ---------- what the app calls ----------
create or replace function public.vault_state() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w vault_wallet; dn int := vault_day(); dd vault_daily; wr vault_weekly; lf vault_life; mid bigint; lad vault_ladder; wk vault_weeks; prize jsonb := null; rk int;
begin
  if not vault_can(me) then return jsonb_build_object('allowed', false); end if;
  if not exists (select 1 from vault_wallet where user_id = me) then return jsonb_build_object('allowed', true, 'needs_team', true); end if;
  w := vault_wallet_lock(me);
  perform vault_sync_board(me);
  select * into dd from vault_daily where user_id = me and vault_daily.day = dn;
  select * into wr from vault_weekly where user_id = me and vault_weekly.week = vault_week();
  select * into lf from vault_life where user_id = me;
  select * into lad from vault_ladder where user_id = me;
  select id into mid from vault_matches where user_id = me and status = 'live' order by id desc limit 1;
  select * into wk from vault_weeks where user_id = me and week = vault_week() - 7 and not claimed;
  if found then
    select count(*) + 1 into rk from vault_weeks x where x.week = wk.week and (x.points > wk.points or (x.points = wk.points and x.wins > wk.wins));
    prize := jsonb_build_object('rank', rk, 'coins', case when rk <= 1 then 5000 when rk <= 3 then 3000 when rk <= 10 then 1500 when rk <= 50 then 700 when rk <= 100 then 300 else 0 end);
  end if;
  return jsonb_build_object('allowed', true, 'day', dn, 'tester', exists (select 1 from vault_testers where user_id = me),
    'wallet', jsonb_build_object('coins', w.coins, 'energy', w.energy, 'next_in', case when w.energy >= 10 then 0 else greatest(0, 1800 - floor(extract(epoch from now() - w.energy_at))::int) end,
      'boosts', w.boosts, 'picks', w.board_picks, 'streak', w.streak, 'login_ready', w.last_login is distinct from dn,
      'fav_team', w.fav_team, 'chase', w.chase, 'ads_left', case when w.ads_day = dn then greatest(0, 3 - w.ads_used) else 3 end),
    'cards', (select coalesce(jsonb_agg(vault_snap(id) order by id), '[]'::jsonb) from vault_cards where user_id = me),
    'lineup', (select to_jsonb(cards) from vault_lineups where user_id = me),
    'board', vault_board_view(me),
    'missions', (select jsonb_agg(m || jsonb_build_object('prog', coalesce((dd.counts->>(m->>'key'))::int, 0), 'claimed', coalesce(m->>'id' = any (dd.claimed), false)) order by k)
      from generate_series(0, 2) k, lateral (select vault_missions()->((3 * dn + k) % 7) m) z),
    'ladder', jsonb_build_object('rating', lad.rating, 'games', lad.games, 'wins', lad.wins, 'losses', lad.losses,
      'week_points', coalesce((select points from vault_weeks where user_id = me and week = vault_week()), 0)),
    'sets_claimed', (select coalesce(jsonb_agg(set_id order by claimed_at), '[]'::jsonb) from vault_set_claims where user_id = me),
    'weekly', (select jsonb_build_object('week', vault_week_num(), 'quests', jsonb_agg(m || jsonb_build_object('prog', coalesce((wr.counts->>(m->>'key'))::int, 0), 'claimed', coalesce(m->>'id' = any (wr.claimed), false)) order by k),
        'pack', coalesce('pack' = any (wr.claimed), false))
      from generate_series(0, 2) k, lateral (select vault_weekly_defs()->((3 * vault_week_num() + k) % 7) m) z),
    'life', (select coalesce(jsonb_agg(d || jsonb_build_object('val', vault_life_val(me, d->>'key'), 'claimed', coalesce(d->>'id' = any (lf.claimed), false)) order by ord), '[]'::jsonb) from jsonb_array_elements(vault_life_defs()) with ordinality a(d, ord)),
    'timed', vault_timed_view(me),
    'chal', (select coalesce(jsonb_agg(jsonb_build_object('tier', tier, 'idx', idx, 'wins', wins, 'claimed', claimed)), '[]'::jsonb) from vault_chal where user_id = me),
    'limit', 250,
    'prize', prize,
    'special', jsonb_build_object('team_used', coalesce((select n from vault_special where user_id = me and kind = 'team' and period = vault_week()::text), 0), 'pos_used', coalesce((select sum(n) from vault_special where user_id = me and kind = 'pos' and period = vault_week()::text), 0), 'holiday_used', coalesce((select n from vault_special where user_id = me and kind = 'holiday' and period = (select start_day::text from vault_holidays where (now() at time zone 'America/Los_Angeles')::date between start_day and end_day order by start_day desc limit 1)), 0)),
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
    insert into vault_cards (user_id, card_id) values (me, vault_rand_card_me(me, t)) returning id into nid;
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

drop function if exists public.vault_start_match(text);
-- PLAY ('ranked'): another player's saved five near your power, one you have not met this week; none left, a bot of equal power
-- (a bot pays picks only, no rating or weekly points). 'chal': a bot challenge (p_tier, p_idx), a bot at your power with a rule.
create or replace function public.vault_start_match(p_kind text, p_tier int default null, p_idx int default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); w vault_wallet; mine jsonb; av int; t int; f vault_fives; myr int; oppc jsonb; oname text; ouser uuid := null; orat int := null; mid bigint; bt int;
begin
  if p_kind not in ('ranked', 'chal') then raise exception 'No such game.'; end if;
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
    select fv.* into f from vault_fives fv
      where fv.user_id <> me and not exists (select 1 from vault_opps o where o.user_id = me and o.opp = fv.user_id and o.week = vault_week())
      order by abs(fv.strength - av) + random() * greatest(5, av * 8 / 100) limit 1;
    if found then
      oppc := f.cards; oname := f.name; ouser := f.user_id;
      select rating into orat from vault_ladder where user_id = f.user_id; orat := coalesce(orat, 1000);
      insert into vault_opps (user_id, opp, week) values (me, f.user_id, vault_week()) on conflict do nothing;
    else oname := (array['Night Shift','Glass Cleaners','Bench Mob','Iron Five','Fast Break Club','Paint Patrol','Corner Three','Full Court','Pick and Roll','Backdoor Bunch','Shot Clock','The Rim Rattlers'])[floor(random() * 12)::int + 1]; orat := myr;
      oppc := vault_bot_five(t, case when vault_life_val(me, 'games') = 0 then av * 80 / 96 else av * 100 / 96 end); end if;   -- the first game is easier
    -- a saved five is played with its own slot numbers
    select jsonb_agg(c || jsonb_build_object('uid', o - 1) order by o) into oppc from jsonb_array_elements(oppc) with ordinality a(c, o);
  else
    select step / 3 into bt from vault_boards where user_id = me;
    if p_tier is null or p_idx is null or p_tier < 0 or p_tier > coalesce(bt, 0) or p_idx < 0 or p_idx > 4 then raise exception 'That challenge is locked.'; end if;
    oppc := vault_chal_five(p_idx, p_tier, av);
    oname := (array['ALL PROS','ONE TEAM','ALL GUARDS','ALL BIGS','ALL LEGENDS'])[p_idx + 1];
  end if;
  update vault_wallet set energy = energy - 1, energy_at = case when energy >= 10 then now() else energy_at end where user_id = me;
  insert into vault_matches (user_id, kind, opp_name, opp_user, opp_rating, tier, my_cards, opp_cards, quarters, ot_q, chal_tier, chal_idx)
    values (me, p_kind, oname, ouser, orat, t, mine, oppc, vault_gen_quarters(), jsonb_build_object('stats', jsonb_build_array((array['off','def','reb','pm'])[floor(random() * 4)::int + 1]), 'rule', 'null'::jsonb, 'n', 1), p_tier, p_idx)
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
    leveled := true; bonus := 0;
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
  if tg.level >= 10 + tg.tier then raise exception 'Already max level.'; end if;
  if n < 1 or (select count(distinct x) from unnest(p_food) x) <> n or p_target = any (p_food) then raise exception 'Pick cards to feed.'; end if;
  if (select count(*) from vault_cards where user_id = me and id = any (p_food)) <> n then raise exception 'Those cards are not yours.'; end if;
  if exists (select 1 from vault_lineups where user_id = me and cards && p_food) then raise exception 'Take them out of the lineup first.'; end if;
  fee := n * (10 + 10 * tg.tier);
  if w.coins < fee then raise exception 'Not enough coins.'; end if;
  for f in select o.level, o.card_id, o.pro, o.stars, c.tier from vault_cards o join vault_catalog c on c.id = o.card_id where o.id = any (p_food) loop
    gain := gain + vault_feed_xp(f.tier, f.level, f.pro, f.stars) * (case when split_part(f.card_id, '@', 1) = split_part(tg.card_id, '@', 1) then 2 else 1 end);
  end loop;
  lvl := tg.level; nxp := tg.xp + gain;
  while lvl < 10 + tg.tier and nxp >= vault_xp_need(lvl, tg.tier) loop nxp := nxp - vault_xp_need(lvl, tg.tier); lvl := lvl + 1; end loop;
  if lvl >= 10 + tg.tier then nxp := 0; end if;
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
    update vault_cards set pro = true, pro_pct = 4 + (a.level + b.level) / 2, level = greatest(a.level, b.level), xp = 0, games = a.games + b.games where id = keep;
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
  c := (100 + 50 * least(s - 1, 6)) * vault_income_mult(me) / 100;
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
  update vault_wallet set coins = coins + (m->>'coins')::int * vault_income_mult(me) / 100,
    boosts = case when m ? 'boost' then boosts || jsonb_build_object(m->>'boost', coalesce((boosts->>(m->>'boost'))::int, 0) + 1) else boosts end where user_id = me;
  return jsonb_build_object('coins', (m->>'coins')::int * vault_income_mult(me) / 100, 'boost', m->>'boost');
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
    raise exception 'Ad rewards are not on yet.';   -- remove this line when real ads run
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
  -- a current roster set takes any version of each player
  if exists (select 1 from unnest(st.cards) x where not exists (select 1 from vault_cards o where o.user_id = me and (o.card_id = x or (st.kind = 'current' and regexp_replace(o.card_id, 't[0-9]+$', '') = x)))) then raise exception 'The set is not complete.'; end if;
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
grant execute on function public.vault_start_match(text, int, int) to authenticated;
grant execute on function public.vault_claim_wq(text) to authenticated;
grant execute on function public.vault_claim_wpack() to authenticated;
grant execute on function public.vault_claim_life(text) to authenticated;
grant execute on function public.vault_timed_pick(text) to authenticated;
grant execute on function public.vault_claim_timed() to authenticated;
grant execute on function public.vault_claim_chal(int, int) to authenticated;
grant execute on function public.vault_profile(text) to authenticated;
grant execute on function public.vault_reset_me() to authenticated;
grant execute on function public.vault_buy_boost(text) to authenticated;
grant execute on function public.vault_play_quarter(bigint, bigint[], text) to authenticated;
grant execute on function public.vault_forfeit(bigint) to authenticated;
grant execute on function public.vault_pick_board(int) to authenticated;
grant execute on function public.vault_set_chase(text) to authenticated;
grant execute on function public.vault_feed(bigint, bigint[]) to authenticated;
grant execute on function public.vault_combine(bigint, bigint) to authenticated;
grant execute on function public.vault_quick_sell(bigint[]) to authenticated;
-- trade-in (R.TRADE_UP in js/vault-rules.js): 7 Bronze, 8 Silver, 10 Gold or 10 Emerald cards for one random card a tier higher (Sapphire at most)
create or replace function public.vault_trade_up(p_cards bigint[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); n int := coalesce(array_length(p_cards, 1), 0); t int; need int; nid bigint; cid text;
begin
  perform vault_wallet_lock(me);
  if n < 1 or (select count(*) from vault_cards where user_id = me and id = any (p_cards)) <> n or (select count(distinct x) from unnest(p_cards) x) <> n then raise exception 'Those cards are not yours.'; end if;
  if exists (select 1 from vault_lineups where user_id = me and cards && p_cards) then raise exception 'Take them out of the lineup first.'; end if;
  select min(c.tier), case when min(c.tier) = max(c.tier) then 1 else 0 end into t, need from vault_cards o join vault_catalog c on c.id = o.card_id where o.id = any (p_cards);
  if need = 0 then raise exception 'Use cards of one tier.'; end if;
  if t > 3 then raise exception 'Sapphire is the top.'; end if;
  if n <> (array[7, 8, 10, 10])[t + 1] then raise exception 'Trade up takes % cards.', (array[7, 8, 10, 10])[t + 1]; end if;
  delete from vault_cards where user_id = me and id = any (p_cards);
  cid := vault_rand_card_me(me, t + 1);
  insert into vault_cards (user_id, card_id) values (me, cid) returning id into nid;
  return jsonb_build_object('card', vault_snap(nid), 'gave', n);
end $$;
grant execute on function public.vault_trade_up(bigint[]) to authenticated;

grant execute on function public.vault_claim_login() to authenticated;
grant execute on function public.vault_claim_mission(text) to authenticated;
grant execute on function public.vault_refill_energy(text) to authenticated;
grant execute on function public.vault_claim_set(text) to authenticated;
grant execute on function public.vault_ladder_top() to authenticated;
grant execute on function public.vault_claim_weekly() to authenticated;

-- ---------- special packs: team pack 1 a week, position packs 2 a week (5 cards, 40% over the normal per card price) ----------
create table if not exists public.vault_special (user_id uuid not null, kind text not null, period text not null, n int not null default 0, primary key (user_id, kind, period));
-- a random card of a tier from one team's 2026-27 roster and/or one position group; the nearest tier below, then above, if none
create or replace function public.vault_rand_card_f(t int, tm text, pg text, skip text[]) returns text language plpgsql volatile security definer set search_path = public as $$
declare pick text; k int; tt int;
begin
  for k in 0..9 loop
    foreach tt in array array[t - k, t + k] loop
      continue when tt < 0 or tt > 9;
      select id into pick from vault_catalog where tier = tt and starter is null and reward_of is null and (tm is null or (season = 2027 and (tm = '*' or team = tm))) and (pg is null or vault_pos_group(pos) = pg)
        and not (split_part(id, '@', 1) = any (skip)) order by random() limit 1;
      if pick is not null then return pick; end if;
    end loop;
  end loop;
  return null;
end $$;
create or replace function public.vault_buy_special(p_kind text, p_pos text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := vault_uid(); w vault_wallet; bt int; lad int; base int; price int; res jsonb := '[]'::jsonb; i int; r int; t int; nid bigint; cid text; per text; used int; skip text[] := '{}';
begin
  if p_kind not in ('team', 'pos', 'holiday', 'elite') then raise exception 'No such pack.'; end if;
  if p_kind = 'pos' and coalesce(p_pos, '') not in ('G', 'F', 'C') then raise exception 'Pick a position.'; end if;
  w := vault_wallet_lock(me);
  per := case when p_kind = 'elite' then 'x' when p_kind = 'holiday' then (select start_day::text from vault_holidays where (now() at time zone 'America/Los_Angeles')::date between start_day and end_day order by start_day desc limit 1) else vault_week()::text end;
  if per is null then raise exception 'No holiday pack right now.'; end if;
  select coalesce(sum(n), 0) into used from vault_special where user_id = me and kind = p_kind and period = per;
  if p_kind <> 'elite' and used >= (case when p_kind = 'pos' then 2 else 1 end) then raise exception 'You bought all of these for now.'; end if;
  if p_kind = 'team' and w.fav_team is null then raise exception 'Pick a team first.'; end if;
  select step / 3 into bt from vault_boards where user_id = me;
  bt := coalesce(bt, 0);
  lad := vault_ladder_tier(vault_avg(vault_lineup_cards(me)));
  base := least(lad, bt);
  price := case when p_kind = 'elite' then (array[80, 160, 320, 640, 1100, 1900, 3200, 5200, 8000, 12000])[least(base + 1, 9) + 1] * 12 else (array[80, 160, 320, 640, 1100, 1900, 3200, 5200, 8000, 12000])[base + 1] * 700 / 100 end;
  if p_kind = 'elite' and base < 2 then raise exception 'Elite packs open at Emerald.'; end if;
  if vault_room(me) < 5 then raise exception 'Make room for 5 cards first (250 max).'; end if;
  if w.coins < price then raise exception 'Not enough coins.'; end if;
  update vault_wallet set coins = coins - price where user_id = me;
  if p_kind <> 'elite' then insert into vault_special (user_id, kind, period, n) values (me, p_kind, per, 1) on conflict (user_id, kind, period) do update set n = vault_special.n + 1; end if;
  for i in 1..5 loop
    r := floor(random() * 100);
    t := case when i = 1 or r < 8 then base + 1 when r < 54 then base when r < 86 then base - 1 else base - 2 end;
    if p_kind = 'elite' then t := greatest(0, least(case when r < 10 then base + 2 when r < 45 then base + 1 when r < 80 then base else base - 1 end, 9)); else t := greatest(0, least(t, case when i = 1 then base + 1 else bt end, 9)); end if;
    cid := case when p_kind = 'team' then vault_chase_card(me, t, skip) end;
    if cid is null then cid := vault_rand_card_f(t, case when p_kind = 'team' then '*' end, case when p_kind = 'pos' then p_pos end, skip); end if;
    if cid is null then cid := vault_rand_card_f(t, case when p_kind = 'team' then '*' end, case when p_kind = 'pos' then p_pos end, '{}'); end if;
    skip := skip || split_part(cid, '@', 1);
    insert into vault_cards (user_id, card_id) values (me, cid) returning id into nid;
    res := res || jsonb_build_array(vault_snap(nid));
  end loop;
  return jsonb_build_object('cards', res, 'price', price);
end $$;
alter table public.vault_special enable row level security;
grant execute on function public.vault_buy_special(text, text) to authenticated;

-- daily, mission, weekly and timed quest coins grow with your board tier: x1 at Bronze, +50% per tier (R.incomeMult)
-- holiday windows (Pacific dates) match HOLIDAYS in js/holidays.js: +25% on those same coins
create table if not exists public.vault_holidays (id text not null, start_day date not null, end_day date not null, primary key (id, start_day));
alter table public.vault_holidays enable row level security;
insert into public.vault_holidays (id, start_day, end_day) values
  ('xmas', '2026-12-18', '2026-12-26'), ('newyear', '2026-12-30', '2027-01-02'), ('mlk', '2027-01-16', '2027-01-18'),
  ('valentine', '2027-02-12', '2027-02-14'), ('stpat', '2027-03-15', '2027-03-17'), ('easter', '2027-03-26', '2027-03-28'),
  ('july4', '2027-07-02', '2027-07-04'), ('halloween', '2027-10-28', '2027-10-31'), ('thanks', '2027-11-23', '2027-11-25'),
  ('xmas', '2027-12-18', '2027-12-26'), ('hanukkah', '2026-12-04', '2026-12-12'), ('lunar', '2027-02-05', '2027-02-07'),
  ('presidents', '2027-02-13', '2027-02-15'), ('earth', '2027-04-21', '2027-04-22'), ('cinco', '2027-05-03', '2027-05-05'),
  ('mothers', '2027-05-08', '2027-05-09'), ('memorial', '2027-05-29', '2027-05-31'), ('juneteenth', '2027-06-17', '2027-06-19'),
  ('fathers', '2027-06-20', '2027-06-20'), ('labor', '2027-09-04', '2027-09-06'), ('veterans', '2027-11-10', '2027-11-11')
on conflict (id, start_day) do update set end_day = excluded.end_day;
create or replace function public.vault_holiday_pct() returns int language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from vault_holidays where (now() at time zone 'America/Los_Angeles')::date between start_day and end_day) then 125 else 100 end
$$;
create or replace function public.vault_income_mult(me uuid) returns int language sql stable security definer set search_path = public as $$
  select (100 + 50 * coalesce((select step / 3 from vault_boards where user_id = me), 0)) * vault_holiday_pct() / 100
$$;
