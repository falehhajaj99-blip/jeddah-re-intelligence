-- Opportunity score, fairer comparison. Adds a view next to district_scores; nothing existing is changed.
--  1. Bulk sales: when one exact price per m² makes up at least 20 deals and 20% of a district's deals in a year, those
--     deals are one seller's price list, not demand across the district. They are shown (bulk_n, bulk_rate) and left out
--     of liquidity, activity and price change.
--  2. Price change compares like with like: same class and size band in both years, weighted by the smaller count.
--  3. At least 50 priced deals in each year after that, else the district is listed without a score.
--  4. A missing factor never helps: it counts as the average of the others, 50 at most (also in lib/score.ts).
create or replace view public.district_scores_fair with (security_invoker = true) as
with mx as (select max(q_idx(quarter)) m from deeds),
top as materialized (
  select d.id, d.name_ar, d.name_en, d.na_id, s.deals_cur, s.val_cur, s.med_cur, s.med_prev, s.deals_prev, s.val_prev, s.nq_cur, s.nq_prev
  from districts d join district_period_stats s on s.district_id = d.id
  where d.name_ar <> all (array['أخرى', '']) and s.deals_cur > 0 and s.deals_prev > 0 and s.med_cur > 0 and s.med_prev > 0
  order by s.val_cur desc limit 60),
w as materialized (
  select d.district_id, q_idx(d.quarter) >= mx.m - 3 cur, d.price_per_m2 p, d.is_valid_for_pricing v, d.property_class c,
    case when d.area_m2 < 200 then 1 when d.area_m2 < 400 then 2 when d.area_m2 < 600 then 3 when d.area_m2 < 800 then 4 when d.area_m2 < 1300 then 5 else 6 end band
  from deeds d, mx where d.district_id in (select id from top) and q_idx(d.quarter) >= mx.m - 7),
tot as (select district_id, cur, count(*) n from w group by 1, 2),
bulk as materialized (
  select w.district_id, w.cur, w.p, count(*) n from w join tot t on t.district_id = w.district_id and t.cur = w.cur
  where w.p > 0 group by w.district_id, w.cur, w.p, t.n having count(*) >= 20 and count(*) >= 0.2 * t.n),
x as materialized (
  select w.* from w where not exists (select 1 from bulk b where b.district_id = w.district_id and b.cur = w.cur and b.p = w.p)),
adj as (
  select district_id, count(*) filter (where cur) c, count(*) filter (where not cur) pr, count(*) filter (where cur and v) vc, count(*) filter (where not cur and v) vp,
    percentile_cont(0.5) within group (order by p) filter (where cur and v) mc, percentile_cont(0.5) within group (order by p) filter (where not cur and v) mp
  from x group by 1),
band as (
  select district_id, c, band, count(*) filter (where cur) nc, count(*) filter (where not cur) np,
    percentile_cont(0.5) within group (order by p) filter (where cur) mc, percentile_cont(0.5) within group (order by p) filter (where not cur) mp
  from x where v and p > 0 group by 1, 2, 3),
lfl as (
  select district_id, exp(sum(least(nc, np) * ln(mc / mp)) / sum(least(nc, np))) - 1 chg, sum(least(nc, np)) n
  from band where nc >= 10 and np >= 10 group by 1),
f as (
  select t.*, a.c deals_adj, a.pr deals_prev_adj, coalesce(l.chg, a.mc / a.mp - 1) price_mom, a.c::numeric / nullif(t.nq_cur, 0) dpq_cur, a.pr::numeric / nullif(t.nq_prev, 0) dpq_prev,
    (a.vc >= 50 and a.vp >= 50 and l.n is not null and t.name_ar <> 'خارج حدود الاحياء') ranked, a.vc, a.vp
  from top t join adj a on a.district_id = t.id left join lfl l on l.district_id = t.id),
g as (select f.*, dpq_cur / nullif(dpq_prev, 0) - 1 activity_chg from f),
pr as (
  select id, round(100 * percent_rank() over (order by price_mom)) p_mom, round(100 * percent_rank() over (order by dpq_cur)) p_liq,
    round(100 * percent_rank() over (order by activity_chg)) p_act from g where ranked),
loc as (
  select g.id, l.sea_km, l.road_km, l.hospital_km, l.mall_km, percent_rank() over (order by l.sea_km desc) + percent_rank() over (order by l.road_km desc)
    + percent_rank() over (order by l.hospital_km desc) + percent_rank() over (order by l.mall_km desc) s4
  from g join district_location l on l.na_id = g.na_id and l.na_id <> '10200018155' where g.ranked),
locp as (select *, round(100 * percent_rank() over (order by s4)) p from loc),
inc as (
  select g.id, round(100 * percent_rank() over (order by i.gross_yield)) p from g join district_income i on i.district_id = g.id
  where g.ranked and i.gross_yield is not null and i.apt_n >= 50),
s as (
  select pr.*, inc.p p_inc, locp.p p_loc, locp.sea_km, locp.road_km, locp.hospital_km, locp.mall_km,
    3 + (inc.p is not null)::int + (locp.p is not null)::int n_factors,
    (p_mom + p_liq + p_act + coalesce(inc.p, 0) + coalesce(locp.p, 0)) / (3 + (inc.p is not null)::int + (locp.p is not null)::int) avg_has
  from pr left join inc on inc.id = pr.id left join locp on locp.id = pr.id)
select g.id, g.name_ar, g.name_en, g.deals_cur, g.val_cur, g.med_cur, g.med_prev, g.deals_prev, g.val_prev, g.dpq_cur, g.dpq_prev, g.price_mom, g.activity_chg,
  s.p_mom, s.p_liq, s.p_act, s.p_inc, s.p_loc, i.gross_yield, i.rent_year, i.rent_m2, i.rent_n, i.apt_med, i.apt_n, i.rent_from, i.rent_to,
  s.sea_km, s.road_km, s.hospital_km, s.mall_km,
  round((s.avg_has * s.n_factors + (5 - s.n_factors) * least(50, s.avg_has)) / 5) score, s.n_factors,
  g.ranked, g.deals_adj, g.deals_prev_adj, g.vc priced_cur, g.vp priced_prev,
  coalesce(b.n, 0)::int bulk_n, b.p bulk_rate, old.score score_old
from g left join s on s.id = g.id left join district_income i on i.district_id = g.id
  left join lateral (select n, p from bulk b where b.district_id = g.id and b.cur order by n desc limit 1) b on true
  left join district_scores old on old.id = g.id;
grant select on public.district_scores_fair to anon, authenticated;
