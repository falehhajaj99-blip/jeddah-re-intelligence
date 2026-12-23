create index if not exists deeds_date_ref on public.deeds (deal_date desc, ref desc);
create index if not exists deeds_type on public.deeds (property_type) where property_type is not null;

-- The heavy figures every page needs are worked out once after each data load (refresh_stats), not on a visit:
-- computed live they took up to 3 seconds, the limit at which the public role is cut off.
do $$ declare r record; begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('data_status','market_overview','class_mix','district_map') loop
    execute replace(pg_get_functiondef(r.oid), 'FUNCTION public.'||r.proname, 'FUNCTION ops.calc_'||r.proname);
  end loop; end $$;
create materialized view public.page_facts as
  select 'data_status'::text k, ops.calc_data_status()::jsonb v union all
  select 'market_overview', ops.calc_market_overview()::jsonb union all
  select 'class_mix', ops.calc_class_mix()::jsonb union all
  select 'district_map', ops.calc_district_map()::jsonb;
create unique index page_facts_k on public.page_facts (k);
grant select on public.page_facts to anon, authenticated;

create or replace function public.data_status() returns json language sql stable set search_path to 'public' as $$ select v::json from page_facts where k='data_status' $$;
create or replace function public.district_map() returns json language sql stable set search_path to 'public' as $$ select v::json from page_facts where k='district_map' $$;
-- only the current period is stored: any other gives null rather than the wrong period
create or replace function public.market_overview(p_from text default null) returns json language sql stable set search_path to 'public' as $$ select v::json from page_facts where k='market_overview' and p_from is null $$;
create or replace function public.class_mix(p_from text default null) returns json language sql stable set search_path to 'public' as $$ select v::json from page_facts where k='class_mix' and p_from is null $$;

create or replace function public.refresh_stats() returns void language sql security definer set search_path to 'public' as $$
  refresh materialized view concurrently city_quarter_stats;
  refresh materialized view concurrently district_year_stats;
  refresh materialized view concurrently district_period_stats;
  refresh materialized view concurrently page_facts;
$$;
