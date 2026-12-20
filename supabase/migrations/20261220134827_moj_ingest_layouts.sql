alter table public.deeds add column if not exists property_type text, add column if not exists plan_no text, add column if not exists plot_no text;

create or replace function public.ingest_moj_quarter(p_quarter text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_file text := 'MOJ-Sales-' || p_quarter || '.csv';
  v_url text := 'https://raw.githubusercontent.com/civillizard/Saudi-Real-Estate-Data/main/moj/sales/' || v_file;
  v_resp extensions.http_response;
  v_header text; v_layout text;
  i_ref int; i_date int; i_dist int; i_cls int; i_type int; i_n int; i_price int; i_area int; i_plan int; i_plot int;
  v_read int; v_overlap int; v_loaded int; v_flagged int; v_bad_q int;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '180');
  select * into v_resp from extensions.http_get(v_url);
  if v_resp.status <> 200 then
    insert into ingest_runs(dataset_id,source_file,status,message) values ('moj_sales',v_file,'failed','HTTP '||v_resp.status);
    return jsonb_build_object('status','failed','http',v_resp.status);
  end if;

  v_header := replace(split_part(v_resp.content, E'\n', 1), chr(65279), '');
  if v_header like 'رقم مرجعي,%' then
    v_layout := 'plot'; i_ref:=1; i_dist:=4; i_plan:=5; i_plot:=6; i_date:=7; i_cls:=8; i_type:=9; i_n:=10; i_price:=11; i_area:=12;
  elsif v_header like '%تصنيف العقار,نوع العقار%' then
    v_layout := 'typed'; i_ref:=4; i_dist:=3; i_date:=5; i_cls:=7; i_type:=8; i_n:=9; i_price:=10; i_area:=11;
  else
    v_layout := 'standard'; i_ref:=4; i_dist:=3; i_date:=5; i_cls:=7; i_n:=8; i_price:=9; i_area:=10;
  end if;

  create temp table if not exists stg (ref text, deal_date date, district_ar text, cls text, ptype text, plan_no text, plot_no text, n int, price numeric, area numeric);
  truncate stg;
  insert into stg
  with lines as (
    select l from regexp_split_to_table(v_resp.content, E'\r?\n') l
    where l ~ ',(جده|جدة),'
  ), f as (
    select regexp_split_to_array(l, ',(?=(?:[^"]*"[^"]*")*[^"]*$)') a from lines
  ), c as (
    select trim(a[i_ref]) ref, trim(a[i_date]) d, trim(split_part(a[i_dist], '/', 2)) district_ar,
           trim(a[i_cls]) cls, case when i_type is not null then trim(a[i_type]) end ptype,
           case when i_plan is not null then trim(a[i_plan]) end plan_no,
           case when i_plot is not null then trim(a[i_plot]) end plot_no,
           replace(replace(a[i_n],'"',''),',','') n, replace(replace(a[i_price],'"',''),',','') price, replace(replace(a[i_area],'"',''),',','') area
    from f where array_length(a,1) >= i_area
  )
  select ref,
         case when d ~ '^\d{4}' then to_date(d, 'YYYY/MM/DD') else to_date(d, 'MM/DD/YYYY') end,
         district_ar,
         case cls when 'سكني' then 'residential' when 'تجاري' then 'commercial' when 'زراعي' then 'agricultural' else 'other' end,
         ptype, plan_no, plot_no,
         nullif(n,'')::numeric::int, nullif(price,'')::numeric, nullif(area,'')::numeric
  from c where ref ~ '^\d+$';

  get diagnostics v_read = row_count;
  select count(*) into v_bad_q from stg where to_char(deal_date,'YYYY') || '-Q' || to_char(deal_date,'Q') <> p_quarter;
  select count(*) into v_overlap from stg s join deeds d on d.ref = s.ref;

  if v_read = 0 or v_bad_q > v_read * 0.5 then
    insert into ingest_runs(dataset_id,source_file,rows_read,rows_loaded,status,message)
    values ('moj_sales',v_file,v_read,0,'rejected', v_bad_q||' of '||v_read||' rows dated outside '||p_quarter||'; '||v_overlap||' refs already held');
    return jsonb_build_object('status','rejected','rows',v_read,'outside_quarter',v_bad_q,'overlap',v_overlap);
  end if;

  insert into districts(name_ar) select distinct district_ar from stg where district_ar <> '' on conflict do nothing;

  insert into deeds(ref,deal_date,quarter,city_ar,district_id,property_class,property_type,plan_no,plot_no,property_count,price_sar,area_m2,price_per_m2,is_valid_for_pricing,quality_flag,dataset_id,source_file)
  select s.ref, s.deal_date, p_quarter, 'جده', d.id, s.cls, s.ptype, s.plan_no, s.plot_no, coalesce(s.n,1), s.price, coalesce(s.area,0),
         case when s.n = 1 and s.area > 0 then round(s.price / s.area, 2) end,
         coalesce(s.n = 1 and s.area > 50 and s.price > 10000 and s.price / nullif(s.area,0) between 100 and 60000, false),
         case when coalesce(s.n,1) <> 1 then 'multi_property'
              when not coalesce(s.area > 50 and s.price > 10000 and s.price / nullif(s.area,0) between 100 and 60000, false) then 'outlier_area_price' end,
         'moj_sales', v_file
  from stg s left join districts d on d.name_ar = s.district_ar
  where s.price is not null
  on conflict (ref) do nothing;
  get diagnostics v_loaded = row_count;

  select count(*) into v_flagged from deeds where source_file = v_file and quality_flag is not null;
  insert into ingest_runs(dataset_id,source_file,rows_read,rows_loaded,rows_flagged,status,message)
  values ('moj_sales',v_file,v_read,v_loaded,v_flagged,'loaded','layout '||v_layout||'; '||v_overlap||' refs already held');
  update datasets set last_ingest = now(),
    coverage_from = (select min(deal_date) from deeds), coverage_to = (select max(deal_date) from deeds)
  where id = 'moj_sales';
  return jsonb_build_object('status','loaded','layout',v_layout,'rows',v_read,'loaded',v_loaded,'flagged',v_flagged,'overlap',v_overlap);
end $$;

revoke all on function public.ingest_moj_quarter(text) from public, anon, authenticated;
