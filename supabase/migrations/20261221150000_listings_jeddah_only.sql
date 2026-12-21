-- Aqar category pages under جدة also carry ads from other cities (خليص، الجموم، الرياض…).
-- merge_listings now skips any Aqar ad whose title names a city other than Jeddah, and those rows were removed.
CREATE OR REPLACE FUNCTION ops.merge_listings()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'ops', 'extensions'
AS $function$
declare n_ins int; n_upd int; n_nod int;
begin
  with dmap as (
    select distinct on (ops.nname(d.name_ar)) ops.nname(d.name_ar) k, d.id, p.cx, p.cy
    from districts d left join district_points() p on p.id=d.id where d.name_ar<>'أخرى' order by ops.nname(d.name_ar), (p.cx is null), d.id),
  src as (
    select i.*, m.id did, m.cx, m.cy,
      case i.cat when 'أراضي-للبيع' then 'land' when 'شقق-للبيع' then 'apartment' when 'فلل-للبيع' then 'villa' when 'دور-للبيع' then 'floor'
        when 'عمائر-للبيع' then 'building' when 'محلات-للبيع' then 'commercial' when 'مستودعات-للبيع' then 'commercial' when 'مكاتب-للبيع' then 'commercial'
        when 'استراحة-للبيع' then 'resthouse' else
      case when i.cat ~ 'أرض|ارض' then 'land' when i.cat ~ 'شقة|شقق|استوديو|بنتهاوس' then 'apartment' when i.cat ~ 'دور' then 'floor'
           when i.cat ~ 'فيلا|فیلا|فلة|تاون|دوبلكس|قصر|منزل|بيت' then 'villa' when i.cat ~ 'عمارة|مبنى|عمائر' then 'building'
           when i.cat ~ 'محل|مكتب|معرض|مستودع|تجاري|صالة|مصنع|ورشة' then 'commercial' when i.cat ~ 'استراحة|شاليه|مزرعة' then 'resthouse' else 'other' end end pt
    from offers_import i left join dmap m on m.k = ops.nname(i.dist_name)),
  up as (
    insert into offers(kind, ptype, title, price_sar, area_m2, street_w, district_id, lng, lat, loc_approx, source_url, notes, status, source, ext_id, land_use, seen_at, org_id, created_by)
    select 'sale', pt, coalesce(nullif(title,''), cat), case when price >= 1000 then price end, case when area > 0 then area end,
      case when sw between 4 and 150 then sw end, did, coalesce(src.lng, cx), coalesce(src.lat, cy), true, href,
      left(regexp_replace(body, '(\+?966|00966|0)?\s?5\d[\s\d]{7,9}', '[رقم محذوف]', 'g'), 500), 'open', source, ext_id, land_use, seen_at, null, null
    from src
    where not (src.source = 'aqar' and coalesce(src.title,'') ~ 'مدينة' and coalesce(src.title,'') !~ 'مدينة\s*(جدة|جده)')
    on conflict (source, ext_id) do update set district_id=excluded.district_id, lng=excluded.lng, lat=excluded.lat, price_sar=excluded.price_sar, area_m2=excluded.area_m2, street_w=excluded.street_w, notes=excluded.notes, seen_at=excluded.seen_at, status='open'
    returning (xmax = 0) ins)
  select count(*) filter (where ins), count(*) filter (where not ins) into n_ins, n_upd from up;
  select count(*) into n_nod from offers where source is not null and district_id is null;
  return json_build_object('inserted', n_ins, 'updated', n_upd, 'no_district', n_nod);
end $function$;

delete from offers where source='aqar' and title ~ 'مدينة' and title !~ 'مدينة\s*(جدة|جده)';
