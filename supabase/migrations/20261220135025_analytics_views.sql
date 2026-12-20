update public.districts d set name_en = v.en from (values
('الشاطئ','Al Shati'),('الفيحاء','Al Fayha'),('الياقوت','Al Yaqout'),('الروضة','Al Rawdah'),('مريخ','Murayykh'),('الصفا','Al Safa'),('السلامة','Al Salamah'),('المروة','Al Marwah'),('الزهراء','Al Zahra'),('مشرفة','Mushrifah'),('أبحر الجنوبية','Obhur South'),('المنارات','Al Manarat'),('المنار','Al Manar'),('النزهة','Al Nuzhah'),('الرياض','Al Riyadh'),('السامر','Al Samer'),('الواحة','Al Waha'),('الصوارى','Al Sawari'),('النهضة','Al Nahdah'),('المرجان','Al Murjan'),('الريان','Al Rayyan'),('النعيم','Al Naeem'),('جوهرة العروس','Jawharat Al Arous'),('الفيصلية','Al Faisaliyah'),('أبحر الشمالية','Obhur North'),('المحمدية','Al Muhammadiyah'),('البوادى','Al Bawadi'),('العزيزية','Al Aziziyah')
) v(ar,en) where d.name_ar = v.ar;

create materialized view public.city_quarter_stats as
select quarter, count(*) deals, sum(price_sar) value_sar,
  percentile_cont(0.5) within group (order by price_per_m2) filter (where is_valid_for_pricing) median_ppsm,
  count(*) filter (where price_sar >= 10000000) inst_deals,
  sum(price_sar) filter (where price_sar >= 10000000) inst_value_sar
from public.deeds group by quarter;
create unique index on public.city_quarter_stats(quarter);

create materialized view public.district_year_stats as
select district_id, extract(year from deal_date)::int as yr, count(distinct quarter) quarters,
  count(*) deals, sum(price_sar) value_sar,
  percentile_cont(0.5) within group (order by price_per_m2) filter (where is_valid_for_pricing) median_ppsm
from public.deeds where district_id is not null group by 1,2;
create unique index on public.district_year_stats(district_id, yr);

-- Opportunity score v0.1: 3 of 7 dimensions, percentile ranks among districts with 2025 value in the top 60
create view public.district_scores_2025 with (security_invoker = on) as
with b as (
  select d.id, d.name_ar, d.name_en, y5.deals deals25, y5.value_sar val25, y5.median_ppsm med25, y4.median_ppsm med24,
    y5.deals::numeric / y5.quarters dpq25, y4.deals::numeric / y4.quarters dpq24
  from public.districts d
  join public.district_year_stats y5 on y5.district_id = d.id and y5.yr = 2025
  join public.district_year_stats y4 on y4.district_id = d.id and y4.yr = 2024
), top as (select * from b order by val25 desc limit 60)
select *, med25 / nullif(med24,0) - 1 as price_mom, dpq25 / nullif(dpq24,0) - 1 as activity_chg,
  round(100 * percent_rank() over (order by med25 / nullif(med24,0))) p_mom,
  round(100 * percent_rank() over (order by dpq25)) p_liq,
  round(100 * percent_rank() over (order by dpq25 / nullif(dpq24,0))) p_act
from top;

grant select on public.city_quarter_stats, public.district_year_stats, public.district_scores_2025 to anon, authenticated;
