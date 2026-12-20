-- 1. Recent quarters fallback: the open-licence KSA Land Data sample of MoJ portal data (grade B), used when the
--    civillizard mirror lags. Loaded 2026-Q2 (from commit d761faf6…) and 2026-Q3 on 2026-12-20.
-- 2. Rolling periods: every comparison is "latest 4 loaded quarters vs the 4 before", worked out from the data.
-- Applied to project gqazxregllzezeahjvwo via execute_sql on 2026-12-20; kept here as the record.

insert into datasets(id,name_en,name_ar,source,licence,grade,update_frequency,resolution,status)
values ('moj_sales_ksald','Real estate sale deeds (recent quarters, open-licence copy)','صكوك البيع العقارية (الأرباع الأحدث، نسخة برخصة مفتوحة)',
 'Ministry of Justice via open.data.gov.sa, free quarterly sample published by KSA Land Data on huggingface.co/datasets/HTouqan/saudi-property-sale-transactions-2026q2 (Ministry fields unmodified)',
 'Saudi Open Data License; attribution to the Ministry of Justice required. Not affiliated with any government entity.','B','Quarterly','District, deed level, no coordinates','live')
on conflict (id) do nothing;
create schema if not exists ops;
-- ops.ingest_ksald_quarter(p_quarter, p_url): see function body in the database (same checks as ingest_moj_quarter:
-- header check, >50% rows outside the quarter or already held => rejected; Jeddah rows only; plausibility flag).

create or replace function public.q_idx(q text) returns int language sql immutable as $$ select split_part(q,'-Q',1)::int*4 + split_part(q,'-Q',2)::int - 1 $$;
create or replace function public.q_lbl(i int) returns text language sql immutable as $$ select (i/4)::text || '-Q' || (i%4 + 1)::text $$;
-- data_status(): latest quarter/date, cur and prev periods, available quarters, missing quarters, source coverage.
-- district_period_stats (materialized, refreshed by refresh_stats), district_scores view, district_map() and
-- market_overview(p_from default = start of the latest 4 quarters) rewritten on top of it.
-- daily_refresh(): next quarter from the mirror first, then ops.ingest_ksald_quarter as fallback.

create or replace function public.data_status() returns json language sql stable set search_path to 'public' as $$
  with q as (select quarter, q_idx(quarter) i, count(*) n from deeds group by quarter),
  b as (select max(i) mx, min(i) mn from q)
  select json_build_object(
    'latest_quarter', q_lbl(b.mx), 'latest_date', (select max(deal_date) from deeds), 'first_quarter', q_lbl(b.mn),
    'cur_from', q_lbl(b.mx-3), 'cur_to', q_lbl(b.mx), 'prev_from', q_lbl(b.mx-7), 'prev_to', q_lbl(b.mx-4),
    'cur_quarters', (select json_agg(quarter order by i) from q where i between b.mx-3 and b.mx),
    'prev_quarters', (select json_agg(quarter order by i) from q where i between b.mx-7 and b.mx-4),
    'missing', coalesce((select json_agg(q_lbl(g) order by g) from generate_series(b.mn, b.mx) g where g not in (select i from q)), '[]'::json),
    'cur_from_date', make_date((b.mx-3)/4, ((b.mx-3)%4)*3+1, 1),
    'sources', (select json_agg(json_build_object('id', d.id, 'grade', d.grade, 'from', d.coverage_from, 'to', d.coverage_to) order by d.id) from datasets d where d.id like 'moj_sales%'))
  from b
$$;
grant execute on function public.data_status() to anon, authenticated;

create materialized view if not exists public.district_period_stats as
  with b as (select max(q_idx(quarter)) mx from deeds),
  nq as (select count(distinct quarter) filter (where q_idx(quarter) between b.mx-3 and b.mx) c,
                count(distinct quarter) filter (where q_idx(quarter) between b.mx-7 and b.mx-4) p from deeds, b group by b.mx)
  select d.district_id,
    count(*) filter (where q_idx(d.quarter) between b.mx-3 and b.mx) deals_cur,
    sum(d.price_sar) filter (where q_idx(d.quarter) between b.mx-3 and b.mx) val_cur,
    percentile_cont(0.5) within group (order by d.price_per_m2) filter (where d.is_valid_for_pricing and q_idx(d.quarter) between b.mx-3 and b.mx) med_cur,
    count(*) filter (where q_idx(d.quarter) between b.mx-7 and b.mx-4) deals_prev,
    sum(d.price_sar) filter (where q_idx(d.quarter) between b.mx-7 and b.mx-4) val_prev,
    percentile_cont(0.5) within group (order by d.price_per_m2) filter (where d.is_valid_for_pricing and q_idx(d.quarter) between b.mx-7 and b.mx-4) med_prev,
    max(nq.c) nq_cur, max(nq.p) nq_prev
  from deeds d, b, nq where d.district_id is not null and q_idx(d.quarter) >= b.mx-7
  group by d.district_id;
create unique index if not exists district_period_stats_pk on public.district_period_stats(district_id);

create or replace view public.district_scores as
  with b as (
    select d.id, d.name_ar, d.name_en, s.deals_cur, s.val_cur, s.med_cur, s.med_prev, s.deals_prev, s.val_prev,
      s.deals_cur::numeric / nullif(s.nq_cur,0) dpq_cur, s.deals_prev::numeric / nullif(s.nq_prev,0) dpq_prev
    from districts d join district_period_stats s on s.district_id = d.id
    where d.name_ar <> all (array['أخرى','']) and s.deals_cur > 0 and s.deals_prev > 0 and s.med_cur > 0 and s.med_prev > 0
  ), top as (select * from b order by val_cur desc limit 60)
  select *, med_cur / med_prev - 1 as price_mom, dpq_cur / nullif(dpq_prev,0) - 1 as activity_chg,
    round(100 * percent_rank() over (order by med_cur / med_prev)) p_mom,
    round(100 * percent_rank() over (order by dpq_cur)) p_liq,
    round(100 * percent_rank() over (order by dpq_cur / nullif(dpq_prev,0))) p_act
  from top;
grant select on public.district_scores, public.district_period_stats to anon, authenticated;

create or replace function public.refresh_stats() returns void language sql security definer set search_path to 'public' as $$
  refresh materialized view concurrently city_quarter_stats;
  refresh materialized view concurrently district_year_stats;
  refresh materialized view concurrently district_period_stats;
$$;
