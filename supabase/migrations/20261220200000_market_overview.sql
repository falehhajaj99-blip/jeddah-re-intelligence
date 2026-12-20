-- One JSON payload for the dashboard charts: class mix by year, and price / deal size / plot size bands
-- over the latest four available quarters (2025-Q1, Q3, Q4 and 2026-Q1; the Q2 2025 file was rejected).
create or replace function public.market_overview(p_from text default '2025-Q1')
returns json language sql stable set search_path to 'public' as $$
  with v as (select * from deeds where is_valid_for_pricing),
  recent as (select * from v where quarter >= p_from),
  cy as (
    select left(quarter,4) y, property_class cls, count(*) deals, sum(price_sar) value_sar,
      round(percentile_cont(0.5) within group (order by price_per_m2)::numeric) median
    from v group by 1,2),
  pb as (
    select b, lbl, property_class cls, count(*) deals from (
      select property_class, case
        when price_per_m2 < 1000 then 1 when price_per_m2 < 2000 then 2 when price_per_m2 < 3000 then 3
        when price_per_m2 < 4000 then 4 when price_per_m2 < 5000 then 5 when price_per_m2 < 7500 then 6
        when price_per_m2 < 10000 then 7 else 8 end b,
        case
        when price_per_m2 < 1000 then '<1k' when price_per_m2 < 2000 then '1–2k' when price_per_m2 < 3000 then '2–3k'
        when price_per_m2 < 4000 then '3–4k' when price_per_m2 < 5000 then '4–5k' when price_per_m2 < 7500 then '5–7.5k'
        when price_per_m2 < 10000 then '7.5–10k' else '10k+' end lbl
      from recent) s group by 1,2,3),
  vb as (
    select b, lbl, count(*) deals, sum(price_sar) value_sar from (
      select price_sar, case
        when price_sar < 500000 then 1 when price_sar < 1e6 then 2 when price_sar < 2e6 then 3 when price_sar < 5e6 then 4
        when price_sar < 1e7 then 5 when price_sar < 5e7 then 6 else 7 end b,
        case
        when price_sar < 500000 then '<0.5m' when price_sar < 1e6 then '0.5–1m' when price_sar < 2e6 then '1–2m' when price_sar < 5e6 then '2–5m'
        when price_sar < 1e7 then '5–10m' when price_sar < 5e7 then '10–50m' else '50m+' end lbl
      from recent) s group by 1,2),
  ab as (
    select b, lbl, count(*) deals, round(percentile_cont(0.5) within group (order by price_per_m2)::numeric) median from (
      select price_per_m2, case
        when area_m2 < 300 then 1 when area_m2 < 600 then 2 when area_m2 < 1000 then 3 when area_m2 < 5000 then 4
        when area_m2 < 20000 then 5 else 6 end b,
        case
        when area_m2 < 300 then '<300' when area_m2 < 600 then '300–600' when area_m2 < 1000 then '600–1,000' when area_m2 < 5000 then '1,000–5,000'
        when area_m2 < 20000 then '5,000–20,000' else '20,000+' end lbl
      from recent) s group by 1,2)
  select json_build_object(
    'from', p_from,
    'quarters', (select json_agg(distinct quarter order by quarter) from recent),
    'n', (select count(*) from recent),
    'class_year', (select json_agg(cy order by y, cls) from cy),
    'ppsm_bands', (select json_agg(pb order by b, cls) from pb),
    'value_bands', (select json_agg(vb order by b) from vb),
    'area_bands', (select json_agg(ab order by b) from ab))
$$;
grant execute on function public.market_overview(text) to anon, authenticated;
