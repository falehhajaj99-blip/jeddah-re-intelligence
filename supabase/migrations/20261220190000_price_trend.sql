-- Quarterly median SAR/m² (with 25th/75th percentile and deal count) for any filter set on the transactions page.
create or replace function public.price_trend(
  p_districts int[] default null, p_classes text[] default null, p_types text[] default null,
  p_amin numeric default null, p_amax numeric default null, p_pmin numeric default null, p_pmax numeric default null,
  p_vmin numeric default null, p_vmax numeric default null)
returns table(quarter text, deals bigint, median numeric, p25 numeric, p75 numeric, value_sar numeric)
language sql stable set search_path to 'public' as $$
  select d.quarter, count(*),
    round(percentile_cont(0.5) within group (order by d.price_per_m2)::numeric),
    round(percentile_cont(0.25) within group (order by d.price_per_m2)::numeric),
    round(percentile_cont(0.75) within group (order by d.price_per_m2)::numeric),
    sum(d.price_sar)
  from deeds d
  where d.is_valid_for_pricing
    and (p_districts is null or d.district_id = any(p_districts))
    and (p_classes is null or d.property_class = any(p_classes))
    and (p_types is null or d.property_type = any(p_types))
    and (p_amin is null or d.area_m2 >= p_amin) and (p_amax is null or d.area_m2 <= p_amax)
    and (p_pmin is null or d.price_per_m2 >= p_pmin) and (p_pmax is null or d.price_per_m2 <= p_pmax)
    and (p_vmin is null or d.price_sar >= p_vmin) and (p_vmax is null or d.price_sar <= p_vmax)
  group by d.quarter order by d.quarter
$$;
grant execute on function public.price_trend(int[], text[], text[], numeric, numeric, numeric, numeric, numeric, numeric) to anon, authenticated;
