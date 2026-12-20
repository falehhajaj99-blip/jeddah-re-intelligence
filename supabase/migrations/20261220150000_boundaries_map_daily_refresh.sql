-- Record of changes applied directly to the database on 2026-12-20:
-- district boundaries (National Address data via homaily/Saudi-Arabia-Regions-Cities-and-Districts),
-- the district_map() GeoJSON RPC, daily_refresh() and its pg_cron job, and the ingest 404 patch.
-- Function bodies are in the live database; see `select pg_get_functiondef('public.<name>'::regproc)`.
create extension if not exists pg_cron;
alter table public.districts add column if not exists geom geometry(MultiPolygon,4326);
alter table public.districts add column if not exists centroid geometry(Point,4326);
alter table public.districts add column if not exists geom_source text;
alter table public.districts add column if not exists na_id text;
alter table public.districts add column if not exists na_name_en text;
create table if not exists public.na_districts (
  na_id text primary key, name_ar text, name_en text, geom geometry(MultiPolygon,4326), loaded_at timestamptz default now()
);
create or replace function public.norm_ar(t text) returns text language sql immutable as $$
  select btrim(regexp_replace(translate(replace(coalesce(t,''), 'حي ', ''), 'ىأإآة', 'يااا' || 'ه'), '\s+', ' ', 'g'))
$$;
-- load_district_boundaries(): fetches districts.json, builds polygons for city_id 18 (Jeddah),
--   matches on norm_ar(name), adds unmatched districts, logs to ingest_runs.
-- district_map(): STABLE SQL function returning a FeatureCollection with 2025/2024 stats and score per district.
-- daily_refresh(): ingests the quarter after the latest loaded, retries rejected quarters, refreshes stats, logs a run.
-- ingest_moj_quarter(): an HTTP 404 is logged as status 'not_published'.
select cron.schedule('daily-moj-refresh', '0 0 * * *', 'select public.daily_refresh()');
