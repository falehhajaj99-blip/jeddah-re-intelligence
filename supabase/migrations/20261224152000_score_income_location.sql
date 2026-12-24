-- Two more factors for the opportunity score.
-- Income: gross rental yield of apartments = average yearly rent per m² (REGA, latest 4 published quarters, weighted by deals)
--         over the median price per m² of apartment-size residential deeds (60-200 m², current period). Needs 30 of each, otherwise no figure.
-- Location: straight-line distances from the built-up part of a district to the sea, a motorway/trunk road, a hospital and a mall
--         (scripts/district-location.py, Overture Maps). The four ranks are averaged with equal weight.
create table if not exists public.district_location (
  na_id text primary key, points int not null, sea_km numeric not null, road_km numeric not null, hospital_km numeric not null, mall_km numeric not null,
  release text not null, loaded_at timestamptz not null default now());
alter table public.district_location enable row level security;
create policy district_location_read on public.district_location for select to anon, authenticated using (true);
grant select on public.district_location to anon, authenticated;

create materialized view if not exists public.district_income as
with rq as (select distinct quarter from district_rents order by quarter desc limit 4),
r as (
  select dkey, sum(deals) filter (where avg_rent_m2 > 0) rent_n, sum(avg_rent_m2 * deals) / nullif(sum(deals) filter (where avg_rent_m2 > 0), 0) rent_m2,
    sum(avg_rent * deals) / nullif(sum(deals) filter (where avg_rent > 0), 0) rent_year
  from district_rents where quarter in (select quarter from rq) and ptype = 'شقة' and pclass = 'سكني' group by dkey),
a as (select (x->>'district_id')::int id, (x->>'n')::int n, (x->>'med')::float8 med from json_array_elements(deal_bands()) x where x->>'band' = 'apartment' and x->>'district_id' is not null)
select d.id district_id, r.rent_n::int rent_n, round(r.rent_m2, 1) rent_m2, round(r.rent_year) rent_year, a.n apt_n, round(a.med::numeric) apt_med,
  case when r.rent_n >= 30 and a.n >= 30 then round((r.rent_m2 / a.med::numeric), 4) end gross_yield,
  (select min(quarter) from rq) rent_from, (select max(quarter) from rq) rent_to
from districts d join r on r.dkey = district_key(d.name_ar) left join a on a.id = d.id
where d.same_as is null and r.rent_n >= 30;
create unique index if not exists district_income_pk on public.district_income (district_id);
grant select on public.district_income to anon, authenticated;

create or replace view public.district_scores as
 with b as (
   select d.id, d.name_ar, d.name_en, s.deals_cur, s.val_cur, s.med_cur, s.med_prev, s.deals_prev, s.val_prev,
     s.deals_cur::numeric / nullif(s.nq_cur, 0)::numeric as dpq_cur, s.deals_prev::numeric / nullif(s.nq_prev, 0)::numeric as dpq_prev, d.na_id
   from districts d join district_period_stats s on s.district_id = d.id
   where d.name_ar <> all (array['أخرى', '']) and s.deals_cur > 0 and s.deals_prev > 0 and s.med_cur > 0 and s.med_prev > 0),
 top as (select * from b order by val_cur desc limit 60),
 loc as (
   select t.id, l.sea_km, l.road_km, l.hospital_km, l.mall_km,
     percent_rank() over (order by l.sea_km desc) + percent_rank() over (order by l.road_km desc) + percent_rank() over (order by l.hospital_km desc) + percent_rank() over (order by l.mall_km desc) as s4
   from top t join district_location l on l.na_id = t.na_id),
 locp as (select *, round(100 * percent_rank() over (order by s4)) p from loc),
 inc as (select t.id, round(100 * percent_rank() over (order by i.gross_yield)) p from top t join district_income i on i.district_id = t.id where i.gross_yield is not null),
 f as (
   select t.*, t.med_cur / t.med_prev - 1 as price_mom, t.dpq_cur / nullif(t.dpq_prev, 0) - 1 as activity_chg,
     round(100 * percent_rank() over (order by t.med_cur / t.med_prev)) as p_mom,
     round(100 * percent_rank() over (order by t.dpq_cur)) as p_liq,
     round(100 * percent_rank() over (order by t.dpq_cur / nullif(t.dpq_prev, 0))) as p_act
   from top t)
 select f.id, f.name_ar, f.name_en, f.deals_cur, f.val_cur, f.med_cur, f.med_prev, f.deals_prev, f.val_prev, f.dpq_cur, f.dpq_prev,
   f.price_mom, f.activity_chg, f.p_mom, f.p_liq, f.p_act,
   inc.p as p_inc, locp.p as p_loc, i.gross_yield, i.rent_year, i.rent_m2, i.rent_n, i.apt_med, i.apt_n, i.rent_from, i.rent_to,
   locp.sea_km, locp.road_km, locp.hospital_km, locp.mall_km,
   round((f.p_mom + f.p_liq + f.p_act) / 3) as score3,
   round((f.p_mom + f.p_liq + f.p_act + coalesce(inc.p, 0) + coalesce(locp.p, 0)) / (3 + (inc.p is not null)::int + (locp.p is not null)::int)) as score,
   3 + (inc.p is not null)::int + (locp.p is not null)::int as n_factors
 from f left join inc on inc.id = f.id left join locp on locp.id = f.id left join district_income i on i.district_id = f.id;

create or replace function public.refresh_stats() returns void language sql security definer set search_path to 'public' as $$
  refresh materialized view concurrently city_quarter_stats;
  refresh materialized view concurrently district_year_stats;
  refresh materialized view concurrently district_period_stats;
  refresh materialized view concurrently page_facts;
  refresh materialized view concurrently district_income;
  refresh materialized view concurrently page_facts;
$$;
do $$ declare s text := pg_get_functiondef('ops.calc_district_map'::regproc); begin
  if position('round((s.p_mom + s.p_liq + s.p_act) / 3)' in s) = 0 then raise exception 'not found'; end if;
  s := replace(s, 'case when s.id is not null then round((s.p_mom + s.p_liq + s.p_act) / 3) end', 's.score'); execute s; end $$;

update datasets set name_ar = 'متوسط الإيجار حسب الحي ونوع العقار', name_en = 'Average rents by district and property type',
  source = 'Real Estate General Authority, "Rental indicators in Makkah region", quarterly files on open.data.gov.sa', status = 'live', grade = 'A',
  licence = 'Saudi Open Data Licence: use and reuse allowed with attribution to the Real Estate General Authority.', update_frequency = 'Quarterly',
  resolution = 'District and property type: averages, not single contracts', coverage_from = '2025-01-01', coverage_to = '2026-03-31', last_ingest = now() where id = 'ejar_rents';
insert into datasets(id, name_ar, name_en, source, licence, grade, update_frequency, resolution, status, last_ingest)
values ('overture_location', 'المسافات إلى البحر والطرق السريعة والمستشفيات والمولات', 'Distances to the sea, motorways, hospitals and malls',
  'Overture Maps Foundation, release 2026-12-16 (includes OpenStreetMap)', 'Open data: CDLA Permissive 2.0 for places, ODbL for roads and coastline; attribution required.', 'C', 'Monthly release, loaded by hand', 'District: straight-line distance from built-up points', 'live', now())
on conflict (id) do nothing;
