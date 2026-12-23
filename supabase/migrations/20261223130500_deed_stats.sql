-- statistics over every matching deed (the REST API returns at most 1,000 rows, so they must be computed here)
create or replace function public.deed_stats(p_districts integer[] default null, p_classes text[] default null, p_types text[] default null,
  p_amin numeric default null, p_amax numeric default null, p_pmin numeric default null, p_pmax numeric default null, p_vmin numeric default null, p_vmax numeric default null,
  p_from date default null, p_to date default null, p_ref text default null, p_rank numeric default null)
returns table(n bigint, n_valid bigint, median numeric, p25 numeric, p75 numeric, below bigint)
language sql stable set search_path to 'public' as $$
  select count(*), count(*) filter (where v), 
    round((percentile_cont(0.5) within group (order by d.price_per_m2) filter (where v))::numeric, 2),
    round((percentile_cont(0.25) within group (order by d.price_per_m2) filter (where v))::numeric, 2),
    round((percentile_cont(0.75) within group (order by d.price_per_m2) filter (where v))::numeric, 2),
    count(*) filter (where v and d.price_per_m2 < p_rank)
  from (select price_per_m2, is_valid_for_pricing and price_per_m2 > 0 as v from deeds
    where (p_districts is null or district_id = any(p_districts))
      and (p_classes is null or property_class = any(p_classes))
      and (p_types is null or property_type = any(p_types))
      and (p_amin is null or area_m2 >= p_amin) and (p_amax is null or area_m2 <= p_amax)
      and (p_pmin is null or price_per_m2 >= p_pmin) and (p_pmax is null or price_per_m2 <= p_pmax)
      and (p_vmin is null or price_sar >= p_vmin) and (p_vmax is null or price_sar <= p_vmax)
      and (p_from is null or deal_date >= p_from) and (p_to is null or deal_date <= p_to)
      and (p_ref is null or ref like p_ref || '%')) d
$$;
grant execute on function public.deed_stats to anon, authenticated;
