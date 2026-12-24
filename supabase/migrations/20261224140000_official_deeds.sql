-- The Ministry of Justice publishes its quarterly deed files on open.data.gov.sa, which this database cannot reach.
-- A browser reads the files (scripts/load-official-deeds.browser.js) and sends the Jeddah rows to ops.deed_official;
-- deeds only change through ops.apply_official_deeds(). The Ministry's own file always replaces a copy.
create table if not exists ops.deed_official (
  ref text primary key, quarter text not null, deal_date date not null, district_ar text, cls text not null,
  n int not null, price numeric not null, area numeric not null, file_updated date, loaded_at timestamptz not null default now());
alter table ops.deed_official enable row level security;
insert into ops.settings(k, v) values ('official_deeds_key', encode(extensions.gen_random_bytes(24), 'hex')) on conflict (k) do update set v = excluded.v;

CREATE OR REPLACE FUNCTION public.import_official_deeds(p_key text, p_quarter text, p_updated date, p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v int;
begin
  -- the key lives in ops.settings only and is changed after each load
  if p_key is null or length(p_key) < 32 or not exists (select 1 from ops.settings s where s.k = 'official_deeds_key' and s.v = p_key) then raise exception 'not allowed'; end if;
  if p_quarter !~ '^\d{4}-Q[1-4]$' or jsonb_array_length(p_rows) > 5000 then raise exception 'bad request'; end if;
  insert into ops.deed_official(ref, quarter, deal_date, district_ar, cls, n, price, area, file_updated)
  select r->>0, p_quarter, (r->>1)::date, nullif(trim(r->>2), ''),
    case r->>3 when 'سكني' then 'residential' when 'تجاري' then 'commercial' when 'زراعي' then 'agricultural' else 'other' end,
    coalesce(nullif(r->>4, '')::numeric::int, 1), (r->>5)::numeric, coalesce(nullif(r->>6, '')::numeric, 0), p_updated
  from jsonb_array_elements(p_rows) r
  on conflict (ref) do update set quarter = excluded.quarter, deal_date = excluded.deal_date, district_ar = excluded.district_ar, cls = excluded.cls,
    n = excluded.n, price = excluded.price, area = excluded.area, file_updated = excluded.file_updated, loaded_at = now();
  get diagnostics v = row_count; return v;
end $function$;
grant execute on function public.import_official_deeds(text, text, date, jsonb) to anon;

CREATE OR REPLACE FUNCTION ops.apply_official_deeds(p_quarter text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_file text := 'open.data.gov.sa ' || p_quarter || '.csv'; v_read int; v_bad int; v_extra int; v_new int; v_changed int; v_copy int; v_flag int; r record;
begin
  select count(*), count(*) filter (where to_char(deal_date,'YYYY') || '-Q' || to_char(deal_date,'Q') <> quarter) into v_read, v_bad from ops.deed_official where quarter = p_quarter;
  if v_read = 0 or v_bad > 0 then
    insert into ingest_runs(dataset_id,source_file,rows_read,rows_loaded,status,message) values ('moj_sales',v_file,v_read,0,'rejected',v_bad||' of '||v_read||' rows dated outside '||p_quarter);
    return jsonb_build_object('status','rejected','rows',v_read,'outside_quarter',v_bad);
  end if;
  select count(*) into v_extra from deeds d where d.quarter = p_quarter and not exists (select 1 from ops.deed_official o where o.ref = d.ref);
  insert into districts(name_ar) select distinct district_ar from ops.deed_official where quarter = p_quarter and district_ar is not null on conflict do nothing;

  for r in select distinct source_file, dataset_id from deeds where quarter = p_quarter and dataset_id <> 'moj_sales' loop
    insert into ingest_runs(dataset_id,source_file,status,message) values (r.dataset_id, r.source_file, 'replaced', 'replaced by the Ministry''s own file, ' || v_file);
  end loop;
  select count(*) into v_changed from deeds d join ops.deed_official o using (ref)
    where o.quarter = p_quarter and (d.price_sar, d.area_m2, d.deal_date, d.property_class, d.property_count) is distinct from (round(o.price,2), round(o.area,2), o.deal_date, o.cls, o.n);
  update deeds d set deal_date = o.deal_date, property_class = o.cls, property_count = o.n, price_sar = o.price, area_m2 = o.area,
      price_per_m2 = case when o.area > 0 then round(o.price / o.area, 2) end,
      is_valid_for_pricing = x.ok, quality_flag = case when x.ok then null else coalesce(d.quality_flag, 'outlier_area_price') end,
      dataset_id = 'moj_sales', source_file = v_file
    from ops.deed_official o, lateral (select coalesce(o.area > 50 and o.price > 10000 and o.price / nullif(o.area,0) between 100 and 60000, false) ok) x
    where o.ref = d.ref and o.quarter = p_quarter
      and (d.dataset_id <> 'moj_sales' or (d.price_sar, d.area_m2, d.deal_date, d.property_class, d.property_count) is distinct from (round(o.price,2), round(o.area,2), o.deal_date, o.cls, o.n));
  get diagnostics v_copy = row_count;
  insert into deeds(ref,deal_date,quarter,city_ar,district_id,property_class,property_count,price_sar,area_m2,price_per_m2,is_valid_for_pricing,quality_flag,dataset_id,source_file)
    select o.ref, o.deal_date, o.quarter, 'جده', d.id, o.cls, o.n, o.price, o.area, case when o.area > 0 then round(o.price / o.area, 2) end,
      x.ok, case when x.ok then null else 'outlier_area_price' end, 'moj_sales', v_file
    from ops.deed_official o left join districts d on d.name_ar = o.district_ar,
      lateral (select coalesce(o.area > 50 and o.price > 10000 and o.price / nullif(o.area,0) between 100 and 60000, false) ok) x
    where o.quarter = p_quarter on conflict (ref) do nothing;
  get diagnostics v_new = row_count;
  select count(*) into v_flag from deeds where source_file = v_file and quality_flag is not null;
  if v_new + v_copy > 0 then
    insert into ingest_runs(dataset_id,source_file,rows_read,rows_loaded,rows_flagged,status,message)
      values ('moj_sales',v_file,v_read,v_new + v_copy,v_flag,'loaded','Ministry file read on open.data.gov.sa; '||v_new||' new, '||v_changed||' corrected, '||v_extra||' of ours not in it');
  end if;
  update datasets set last_ingest = now(), coverage_from = (select min(deal_date) from deeds where dataset_id = datasets.id), coverage_to = (select max(deal_date) from deeds where dataset_id = datasets.id)
    where id in ('moj_sales','moj_sales_ksald');
  return jsonb_build_object('status','loaded','rows',v_read,'new',v_new,'taken_from_official',v_copy,'corrected',v_changed,'ours_not_in_official',v_extra);
end $function$;

update datasets set source = 'Ministry of Justice quarterly files on the National Open Data Platform, open.data.gov.sa. Every Jeddah deed was matched one by one with these files on 2026-12-24.',
  licence = 'Saudi Open Data Licence: use and reuse allowed with attribution to the Ministry of Justice.' where id = 'moj_sales';
update datasets set status = 'standby', name_en = 'Real estate sale deeds (standby copy, used only until the Ministry file is loaded)', name_ar = 'صكوك البيع العقارية (نسخة احتياطية تُستخدم فقط إلى أن يُحمَّل ملف الوزارة)' where id = 'moj_sales_ksald';
