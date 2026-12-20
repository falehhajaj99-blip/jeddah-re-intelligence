-- Map v2: value mix by property class for the current period, and a point inside each district for price pins.
create or replace function public.class_mix(p_from text default null)
returns json language sql stable set search_path to 'public' as $$
  -- deal value and count by property class over the current period (latest 4 loaded quarters by default); all registered deals
  with pf as (select coalesce(p_from, q_lbl((select max(q_idx(quarter)) from deeds) - 3)) f)
  select json_agg(json_build_object('cls', cls, 'value', value, 'deals', deals) order by value desc)
  from (select property_class cls, sum(price_sar) value, count(*) deals from deeds, pf where quarter >= pf.f group by 1) s
$$;
grant execute on function public.class_mix(text) to anon, authenticated;
-- district_map() now also returns cx, cy = st_pointonsurface(geom), rounded to 5 decimals (applied live; a point guaranteed inside the polygon).
