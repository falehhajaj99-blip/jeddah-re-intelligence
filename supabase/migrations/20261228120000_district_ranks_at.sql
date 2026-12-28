-- The opportunity ranking as it stood `back` quarters ago, by the rules of district_scores_fair, for today's 60 districts.
-- Rents and location are the current ones. Used only to show how steady the ranking is. Adds one function, changes nothing.
create or replace function public.district_ranks_at(back int default 0) returns table(id int, name_ar text, rank int, score int, upto text)
language sql stable security invoker set search_path = public as $$
with mx as (select max(q_idx(quarter)) - back m from deeds),
t as materialized (select d.id, d.name_ar, d.na_id from districts d join district_period_stats s on s.district_id = d.id
  where d.name_ar <> all (array['أخرى','']) and s.deals_cur > 0 and s.deals_prev > 0 and s.med_cur > 0 and s.med_prev > 0 order by s.val_cur desc limit 60),
w as materialized (select d.district_id, d.quarter, q_idx(d.quarter) >= mx.m-3 cur, d.price_per_m2 p, d.is_valid_for_pricing v, d.property_class c,
  case when d.area_m2<200 then 1 when d.area_m2<400 then 2 when d.area_m2<600 then 3 when d.area_m2<800 then 4 when d.area_m2<1300 then 5 else 6 end band
  from deeds d, mx where d.district_id in (select t.id from t) and q_idx(d.quarter) between mx.m-7 and mx.m),
tot as (select district_id, cur, count(*) n from w group by 1,2),
bulk as materialized (select w.district_id, w.cur, w.p from w join tot on tot.district_id=w.district_id and tot.cur=w.cur where w.p>0 group by 1,2,3,tot.n having count(*)>=20 and count(*)>=0.2*tot.n),
x as materialized (select w.* from w where not exists (select 1 from bulk b where b.district_id=w.district_id and b.cur=w.cur and b.p=w.p)),
adj as (select district_id, count(*) filter(where cur) c, count(*) filter(where not cur) pr, count(*) filter(where cur and v) vc, count(*) filter(where not cur and v) vp from x group by 1),
band as (select district_id, c, band, count(*) filter(where cur) nc, count(*) filter(where not cur) np, percentile_cont(.5) within group(order by p) filter(where cur) mc, percentile_cont(.5) within group(order by p) filter(where not cur) mp from x where v and p>0 group by 1,2,3),
l as (select district_id, sum(least(nc,np)*ln(mc/mp))/sum(least(nc,np)) chg from band where nc>=10 and np>=10 group by 1),
e as (select t.*, a.c, a.pr, l.chg from adj a join l using(district_id) join t on t.id=a.district_id where a.vc>=50 and a.vp>=50 and t.name_ar <> 'خارج حدود الاحياء'),
pr as (select e.id, round(100*percent_rank() over(order by chg)) m, round(100*percent_rank() over(order by e.c)) lq, round(100*percent_rank() over(order by e.c::numeric/e.pr)) ac from e),
loc as (select e.id, percent_rank() over(order by g.sea_km desc)+percent_rank() over(order by g.road_km desc)+percent_rank() over(order by g.hospital_km desc)+percent_rank() over(order by g.mall_km desc) s4 from e join district_location g on g.na_id=e.na_id and g.na_id<>'10200018155'),
locp as (select loc.id, round(100*percent_rank() over(order by s4)) p from loc),
inc as (select e.id, round(100*percent_rank() over(order by i.gross_yield)) p from e join district_income i on i.district_id=e.id where i.gross_yield is not null and i.apt_n>=50),
s as (select pr.id, m+lq+ac+coalesce(inc.p,0)+coalesce(locp.p,0) sm, 3+(inc.p is not null)::int+(locp.p is not null)::int n from pr left join inc on inc.id=pr.id left join locp on locp.id=pr.id),
f as (select s.id, round((sm+(5-n)*least(50,sm/n))/5)::int sc from s)
select f.id, t.name_ar, rank() over(order by sc desc)::int, sc, (select max(quarter) from w) from f join t on t.id=f.id order by 3 $$;
grant execute on function public.district_ranks_at(int) to anon, authenticated;
