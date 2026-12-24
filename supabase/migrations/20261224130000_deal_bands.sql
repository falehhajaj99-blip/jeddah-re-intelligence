-- Deeds carry no property type after 2023, but the 2023 deeds that do show that the area tells apartments and land
-- apart: residential 60-200 m2 is 99% apartments, 300-1,200 m2 is 98% land. This gives price per m2 by district and band
-- (district_id null = all Jeddah) for the latest period and the one before, so deals compare with asking prices like for like.
create or replace function public.deal_bands() returns json language sql stable set search_path to 'public' as $$
  with s as (select data_status() j),
  p as (select array(select json_array_elements_text(j->'cur_quarters')) c, array(select json_array_elements_text(j->'prev_quarters')) v from s),
  d as (
    select district_id, case when area_m2 <= 200 then 'apartment' else 'land' end band, d.quarter = any(p.c) cur, price_per_m2::float8 x, area_m2::float8 a
    from deeds d, p
    where d.quarter = any(p.c || p.v) and d.is_valid_for_pricing and d.property_class = 'residential'
      and (d.area_m2 between 60 and 200 or d.area_m2 between 300 and 1200)),
  g as (
    select case when grouping(district_id) = 1 then null else district_id end district_id, grouping(district_id) = 1 city, band,
      count(*) filter (where cur) n, percentile_cont(array[.25,.5,.75]) within group (order by x) filter (where cur) q,
      percentile_cont(.5) within group (order by a) filter (where cur) area,
      count(*) filter (where not cur) n_prev, percentile_cont(.5) within group (order by x) filter (where not cur) med_prev
    from d group by grouping sets ((district_id, band), (band)))
  select json_agg(json_build_object('district_id', district_id, 'band', band, 'n', n, 'p25', q[1], 'med', q[2], 'p75', q[3], 'area', area, 'n_prev', n_prev, 'med_prev', med_prev))
  from g where city or district_id is not null
$$;
grant execute on function public.deal_bands() to anon, authenticated;
