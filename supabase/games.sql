-- Mantle and Budget Ball on the Starting Five account. Safe to run twice.
-- No read policies on any table: only the functions below touch them.

-- ---------- one save per game and account, so it follows you to every device ----------
create table if not exists public.game_saves (
  uid uuid not null references auth.users (id) on delete cascade, game text not null, data jsonb not null,
  updated_at timestamptz not null default now(), primary key (uid, game)
);
alter table public.game_saves enable row level security;
create or replace function public.save_game(p_game text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or p_game is null or p_data is null or p_game !~ '^(mantle|bb-[a-z0-9_-]{1,40})$' or length(p_data::text) > 2000000 then return false; end if;
  if (select count(*) from public.game_saves where uid = me and game <> p_game) >= 12 then return false; end if;
  insert into public.game_saves (uid, game, data) values (me, p_game, p_data)
  on conflict (uid, game) do update set data = excluded.data, updated_at = now();
  return true;
end $$;
-- p_game is a full name ('mantle') or the start of one ('bb-')
create or replace function public.load_games(p_game text) returns table (game text, data jsonb, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.game, s.data, s.updated_at from public.game_saves s where s.uid = auth.uid() and starts_with(s.game, p_game)
$$;
create or replace function public.delete_game(p_game text) returns void
language sql security definer set search_path = public as $$
  delete from public.game_saves where uid = auth.uid() and game = p_game
$$;
revoke execute on function public.save_game(text, jsonb), public.load_games(text), public.delete_game(text) from public, anon;
grant execute on function public.save_game(text, jsonb), public.load_games(text), public.delete_game(text) to authenticated;

-- ---------- Mantle: one finished game per player and day (a guest is a device id) ----------
create table if not exists public.mantle_plays (
  day date not null, pid text not null, uid uuid references auth.users (id) on delete cascade,
  won boolean not null, guesses int not null, hints int not null default 0, created_at timestamptz not null default now(),
  primary key (day, pid)
);
alter table public.mantle_plays enable row level security;
create index if not exists mantle_plays_uid on public.mantle_plays (uid, day);
create or replace function public.submit_mantle(p_day date, p_gid text, p_won boolean, p_guesses int, p_hints int default 0) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if p_day is null or p_won is null or p_guesses is null or p_guesses < 0 or p_guesses > 500 or (p_won and p_guesses < 1) then return false; end if;
  if abs(p_day - (now() at time zone 'America/Los_Angeles')::date) > 1 then return false; end if;
  if me is null and (p_gid is null or length(p_gid) < 8 or length(p_gid) > 64) then return false; end if;
  -- a guest who signs in keeps one row, under the account
  if me is not null and p_gid is not null then delete from public.mantle_plays where day = p_day and pid = 'g:' || p_gid; end if;
  insert into public.mantle_plays (day, pid, uid, won, guesses, hints)
  values (p_day, coalesce(me::text, 'g:' || p_gid), me, p_won, p_guesses, least(greatest(coalesce(p_hints, 0), 0), 4)) on conflict do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;
-- the day in numbers, and how many you beat (won in fewer guesses, or they gave up)
create or replace function public.mantle_stats(p_day date, p_gid text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select * from public.mantle_plays where day = p_day),
  m as (select * from t where pid = coalesce(auth.uid()::text, 'g:' || p_gid))
  select jsonb_build_object('played', (select count(*) from t), 'won', (select count(*) from t where won),
    'avg', (select round(avg(guesses), 1) from t where won),
    'beat', (select count(*) from t, m where t.pid <> m.pid and m.won and (not t.won or t.guesses > m.guesses)))
$$;
-- #1 opened on the site the evening before its day, so those results were filed under December 30: they belong to #1
update public.mantle_plays a set day = '2026-12-31' where a.day < '2026-12-31' and not exists (select 1 from public.mantle_plays b where b.day = '2026-12-31' and b.pid = a.pid);
-- the players each person guessed (their places in data/mantle.js), for the most guessed list
alter table public.mantle_plays add column if not exists picks int[];
-- only fills in the guesses of a game that is already counted, once
create or replace function public.add_mantle_picks(p_day date, p_gid text, p_picks int[]) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if p_day is null or p_picks is null or coalesce(array_length(p_picks, 1), 0) not between 1 and 500 or array_ndims(p_picks) <> 1 then return false; end if;
  if abs(p_day - (now() at time zone 'America/Los_Angeles')::date) > 1 then return false; end if;
  if exists (select 1 from unnest(p_picks) x where x is null or x not between 0 and 20000) or (select count(distinct x) from unnest(p_picks) x) <> array_length(p_picks, 1) then return false; end if;
  update public.mantle_plays set picks = p_picks where day = p_day and pid = coalesce(me::text, 'g:' || p_gid) and picks is null and guesses = array_length(p_picks, 1);
  get diagnostics n = row_count;
  return n > 0;
end $$;
-- how the day's guesses spread out. dist: got him in 1 to 3, 4 to 6, 7 to 10, 11 to 15, 16 to 25, 26 or more, and gave up
-- each: [guesses, how many people needed that many]. top: [player, how many people guessed him], most first. shared: how many people's guesses are in it
create or replace function public.mantle_crowd(p_day date) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select * from public.mantle_plays where day = p_day),
  c as (select x as i, count(*) as n from t, unnest(t.picks) x group by x order by n desc, x limit 600)
  select jsonb_build_object('played', (select count(*) from t), 'won', (select count(*) from t where won), 'shared', (select count(*) from t where picks is not null),
    'dist', (select jsonb_build_array(count(*) filter (where won and guesses <= 3), count(*) filter (where won and guesses between 4 and 6), count(*) filter (where won and guesses between 7 and 10),
      count(*) filter (where won and guesses between 11 and 15), count(*) filter (where won and guesses between 16 and 25), count(*) filter (where won and guesses > 25), count(*) filter (where not won)) from t),
    'each', (select coalesce(jsonb_agg(jsonb_build_array(v, n) order by v), '[]'::jsonb) from (select least(guesses, 60) as v, count(*) as n from t where won group by 1) e),
    'top', (select coalesce(jsonb_agg(jsonb_build_array(i, n) order by n desc, i), '[]'::jsonb) from c))
$$;
revoke execute on function public.add_mantle_picks(date, text, int[]), public.mantle_crowd(date) from public;
grant execute on function public.add_mantle_picks(date, text, int[]), public.mantle_crowd(date) to anon, authenticated;
-- the Mantle numbers on a player's profile
create or replace function public.mantle_profile(p_name text) returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (select x.day, x.won, x.guesses from public.mantle_plays x join public.profiles p on p.id = x.uid where lower(p.username) = lower(p_name)),
  g as (select day, day - (row_number() over (order by day))::int as grp from r where won),
  s as (select count(*) as c, max(day) as last from g group by grp)
  select jsonb_build_object('played', (select count(*) from r), 'won', (select count(*) from r where won),
    'avg', (select round(avg(guesses), 1) from r where won), 'best', (select min(guesses) from r where won),
    'best_streak', coalesce((select max(c) from s), 0),
    'streak', coalesce((select max(c) from s where last >= (now() at time zone 'America/Los_Angeles')::date - 1), 0))
$$;
revoke execute on function public.submit_mantle(date, text, boolean, int, int), public.mantle_stats(date, text), public.mantle_profile(text) from public;
grant execute on function public.submit_mantle(date, text, boolean, int, int), public.mantle_stats(date, text), public.mantle_profile(text) to anon, authenticated;

-- ---------- Budget Ball: the most drafted players ----------
create table if not exists public.budget_picks (name text primary key, n bigint not null default 0);
alter table public.budget_picks enable row level security;
create or replace function public.add_budget_picks(p_names text[]) returns void
language plpgsql security definer set search_path = public as $$
declare x text;
begin
  if p_names is null or coalesce(array_length(p_names, 1), 0) > 5 then return; end if;
  for x in select distinct btrim(u) from unnest(p_names) u where u is not null order by 1 loop
    if length(x) not between 3 and 40 or x ~ '[^[:alpha:] .''-]' then continue; end if;
    if not exists (select 1 from public.budget_picks where name = x) and (select count(*) from public.budget_picks) >= 6000 then continue; end if;
    insert into public.budget_picks (name, n) values (x, 1) on conflict (name) do update set n = budget_picks.n + 1;
  end loop;
end $$;
create or replace function public.top_budget_picks(p_limit int default 10) returns table (player_name text, picks bigint)
language sql stable security definer set search_path = public as $$
  select name, n from public.budget_picks order by n desc, name limit least(greatest(coalesce(p_limit, 10), 1), 50)
$$;
revoke execute on function public.add_budget_picks(text[]), public.top_budget_picks(int) from public;
grant execute on function public.add_budget_picks(text[]), public.top_budget_picks(int) to anon, authenticated;
notify pgrst, 'reload schema';
