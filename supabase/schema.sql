-- Forecast Leaderboard: full schema, run once in the Supabase SQL editor.
-- Safe to re-run: tables use IF NOT EXISTS, policies are dropped and recreated.
-- If your test `cities` table already exists with different columns, drop it
-- first (or adjust it to match below).

-- ---------- Tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  avatar_url text,
  current_streak int4 not null default 0,
  best_streak int4 not null default 0
);

create table if not exists public.cities (
  id int8 generated always as identity primary key,
  name text not null,
  region text,
  country_code char(2) not null,
  lat float8 not null,
  lon float8 not null
);
create unique index if not exists cities_name_region_country_key
  on public.cities (name, coalesce(region, ''), country_code);

create table if not exists public.user_cities (
  user_id uuid not null references public.profiles(id) on delete cascade,
  city_id int8 not null references public.cities(id) on delete cascade,
  primary key (user_id, city_id)
);

create table if not exists public.forecast_days (
  id int8 generated always as identity primary key,
  city_id int8 not null references public.cities(id) on delete cascade,
  date date not null,
  deadline timestamptz not null,
  forecast_high_f float4,
  forecast_low_f float4,
  forecast_rain_chance int4,
  forecast_wind_mph float4,
  actual_high_f float4,
  actual_low_f float4,
  actual_precip_in float4,
  actual_wind_mph float4,
  forecaster_points int4,
  unique (city_id, date)
);

create table if not exists public.predictions (
  id int8 generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  forecast_day_id int8 not null references public.forecast_days(id) on delete cascade,
  high_f float4 not null,
  low_f float4 not null,
  rain_chance int4 not null check (rain_chance between 0 and 100),
  wind_mph float4 not null check (wind_mph >= 0),
  points int4,
  created_at timestamptz not null default now(),
  unique (user_id, forecast_day_id)
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists public.badges (
  id int8 generated always as identity primary key,
  name text not null unique,
  description text not null,
  icon_url text
);

create table if not exists public.user_badges (
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_id int8 not null references public.badges(id) on delete cascade,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

create index if not exists predictions_forecast_day_idx on public.predictions (forecast_day_id);
create index if not exists forecast_days_date_idx on public.forecast_days (date);

-- ---------- Profile auto-creation on signup ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text;
begin
  base := regexp_replace(
    coalesce(new.raw_user_meta_data->>'username',
             split_part(new.email, '@', 1), 'player'),
    '[^A-Za-z0-9_]', '', 'g');
  if length(base) < 3 then base := 'player'; end if;
  base := left(base, 14);
  insert into public.profiles (id, username)
  values (new.id, base || '_' || substr(replace(new.id::text, '-', ''), 1, 5));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Leaderboard ----------
-- One row per scored (player, forecast day), plus one row per forecast day for
-- the official forecast ("The Pros", user_id null). Runs with owner rights so
-- it can expose points without exposing other players' raw predictions.
create or replace view public.leaderboard as
  select p.user_id, pr.username, pr.avatar_url, fd.city_id, fd.date,
         p.points::numeric as points
  from public.predictions p
  join public.forecast_days fd on fd.id = p.forecast_day_id
  join public.profiles pr on pr.id = p.user_id
  where p.points is not null
  union all
  select null::uuid, 'The Pros'::text, null::text, fd.city_id, fd.date,
         fd.forecaster_points::numeric
  from public.forecast_days fd
  where fd.forecaster_points is not null;

-- Aggregates the view. period: day (latest scored date), week (last 7 days
-- ending at the latest scored date) or all. p_user_ids restricts players
-- (The Pros are always kept).
create or replace function public.get_leaderboard(
  p_period text default 'week',
  p_city_id int8 default null,
  p_user_ids uuid[] default null
)
returns table (rank int8, user_id uuid, username text, avatar_url text,
               avg_points numeric, forecasts int8)
language sql stable as $$
  with bounds as (select max(date) as latest from public.leaderboard),
  agg as (
    select l.user_id as uid, max(l.username) as uname, max(l.avatar_url) as avatar,
           round(avg(l.points), 1) as avg_pts, count(*) as n
    from public.leaderboard l, bounds b
    where (p_city_id is null or l.city_id = p_city_id)
      and (p_user_ids is null or l.user_id is null or l.user_id = any(p_user_ids))
      and case p_period
            when 'day' then l.date = b.latest
            when 'week' then l.date > b.latest - 7
            else true end
    group by l.user_id
  )
  select rank() over (order by avg_pts desc, n desc)::int8,
         uid, uname, avatar, avg_pts, n
  from agg
  where n >= case p_period when 'day' then 1 when 'week' then 3 else 10 end
  order by 1, uname;
$$;

-- Total points and times a player beat The Pros (public, no raw predictions).
create or replace function public.profile_stats(p_user_id uuid)
returns table (total_points int8, beat_forecaster_count int8)
language sql stable security definer set search_path = public as $$
  select coalesce(sum(p.points), 0)::int8,
         count(*) filter (where p.points > fd.forecaster_points)::int8
  from public.predictions p
  join public.forecast_days fd on fd.id = p.forecast_day_id
  where p.user_id = p_user_id and p.points is not null;
$$;

-- ---------- Row level security ----------
alter table public.profiles enable row level security;
alter table public.cities enable row level security;
alter table public.user_cities enable row level security;
alter table public.forecast_days enable row level security;
alter table public.predictions enable row level security;
alter table public.follows enable row level security;
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;

drop policy if exists "profiles public read" on public.profiles;
create policy "profiles public read" on public.profiles for select using (true);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "cities public read" on public.cities;
create policy "cities public read" on public.cities for select using (true);

drop policy if exists "user_cities read own" on public.user_cities;
create policy "user_cities read own" on public.user_cities for select using (user_id = auth.uid());
drop policy if exists "user_cities insert own" on public.user_cities;
create policy "user_cities insert own" on public.user_cities for insert with check (user_id = auth.uid());
drop policy if exists "user_cities delete own" on public.user_cities;
create policy "user_cities delete own" on public.user_cities for delete using (user_id = auth.uid());

drop policy if exists "forecast_days public read" on public.forecast_days;
create policy "forecast_days public read" on public.forecast_days for select using (true);

-- Predictions: own rows only; writes only before the deadline.
drop policy if exists "predictions read own" on public.predictions;
create policy "predictions read own" on public.predictions for select using (user_id = auth.uid());
drop policy if exists "predictions insert own" on public.predictions;
create policy "predictions insert own" on public.predictions for insert with check (
  user_id = auth.uid()
  and exists (select 1 from public.forecast_days fd
              where fd.id = forecast_day_id and fd.deadline > now()));
drop policy if exists "predictions update own" on public.predictions;
create policy "predictions update own" on public.predictions for update
  using (user_id = auth.uid()
         and exists (select 1 from public.forecast_days fd
                     where fd.id = forecast_day_id and fd.deadline > now()))
  with check (user_id = auth.uid());

drop policy if exists "follows read own" on public.follows;
create policy "follows read own" on public.follows for select using (follower_id = auth.uid());
drop policy if exists "follows insert own" on public.follows;
create policy "follows insert own" on public.follows for insert with check (follower_id = auth.uid());
drop policy if exists "follows delete own" on public.follows;
create policy "follows delete own" on public.follows for delete using (follower_id = auth.uid());

drop policy if exists "badges public read" on public.badges;
create policy "badges public read" on public.badges for select using (true);
drop policy if exists "user_badges public read" on public.user_badges;
create policy "user_badges public read" on public.user_badges for select using (true);

-- Column-level locks so players cannot write their own points or streaks.
revoke update on public.profiles from anon, authenticated;
grant update (username, avatar_url) on public.profiles to authenticated;
revoke insert, update on public.predictions from anon, authenticated;
grant insert (user_id, forecast_day_id, high_f, low_f, rain_chance, wind_mph)
  on public.predictions to authenticated;
grant update (user_id, forecast_day_id, high_f, low_f, rain_chance, wind_mph)
  on public.predictions to authenticated;

-- ---------- Avatar storage ----------
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true) on conflict (id) do nothing;

drop policy if exists "avatars public read" on storage.objects;
create policy "avatars public read" on storage.objects for select
  using (bucket_id = 'avatars');
drop policy if exists "avatars upload own folder" on storage.objects;
create policy "avatars upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars update own folder" on storage.objects;
create policy "avatars update own folder" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars delete own folder" on storage.objects;
create policy "avatars delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Seed data ----------
insert into public.badges (name, description) values
  ('First Forecast', 'Had your first prediction scored.'),
  ('3-Day Streak', 'Predicted 3 days in a row.'),
  ('7-Day Streak', 'Predicted 7 days in a row.'),
  ('30-Day Streak', 'Predicted 30 days in a row.'),
  ('Perfect Day', 'Scored 95 or more points on a single forecast.'),
  ('Beat the Pros', 'Outscored the official forecast.')
on conflict (name) do nothing;

insert into public.cities (name, region, country_code, lat, lon) values
  ('Chapel Hill', 'North Carolina', 'US', 35.9132, -79.0558),
  ('New York', 'New York', 'US', 40.7128, -74.0060),
  ('Los Angeles', 'California', 'US', 34.0522, -118.2437),
  ('Chicago', 'Illinois', 'US', 41.8781, -87.6298),
  ('Houston', 'Texas', 'US', 29.7604, -95.3698),
  ('Seattle', 'Washington', 'US', 47.6062, -122.3321),
  ('Miami', 'Florida', 'US', 25.7617, -80.1918),
  ('Denver', 'Colorado', 'US', 39.7392, -104.9903),
  ('London', 'England', 'GB', 51.5072, -0.1276),
  ('Tokyo', 'Tokyo', 'JP', 35.6762, 139.6503)
on conflict do nothing;
