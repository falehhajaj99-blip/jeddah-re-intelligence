-- Live definitions (read from the original database on 2026-12-24) that the migration files do not hold.
-- Used once, to build the independent copy of the site. No secrets here: they are generated inside the copy.
set check_function_bodies = off;
create table if not exists ops.settings (k text primary key, v text not null);
alter table public.offers_import add column if not exists lat numeric;
alter table public.offers_import add column if not exists lng numeric;
CREATE OR REPLACE FUNCTION ops.default_pin(src text, lat double precision, lng double precision)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select src = 'bayut' and greatest(length(split_part(lat::text, '.', 2)), length(split_part(lng::text, '.', 2))) <= 6 $function$
;
CREATE OR REPLACE FUNCTION ops.gmaps_latlng(u text)
 RETURNS double precision[]
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare m text[]; d text;
begin
  if u is null then return null; end if;
  d := replace(replace(replace(u, '%C2%B0', '°'), '%22', '"'), '%27', '''');
  m := regexp_match(d, '!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)'); if m is not null then return array[m[1]::float8, m[2]::float8]; end if;
  m := regexp_match(d, '[?&](?:q|ll|query|destination)=(-?\d{1,2}\.\d{3,})(?:,|%2C)\s*(-?\d{1,3}\.\d{3,})'); if m is not null then return array[m[1]::float8, m[2]::float8]; end if;
  m := regexp_match(d, '/place/(\d{1,2})°(\d{1,2})''(\d{1,2}(?:\.\d+)?)"N\+(\d{1,3})°(\d{1,2})''(\d{1,2}(?:\.\d+)?)"E');
  if m is not null then return array[m[1]::float8 + m[2]::float8/60 + m[3]::float8/3600, m[4]::float8 + m[5]::float8/60 + m[6]::float8/3600]; end if;
  m := regexp_match(d, '/maps/search/(-?\d{1,2}\.\d{4,})(?:,|%2C)\+?\s*\+?(-?\d{1,3}\.\d{4,})'); if m is not null then return array[m[1]::float8, m[2]::float8]; end if;
  m := regexp_match(d, '[?&]daddr=(-?\d{1,2}\.\d{4,})(?:,|%2C)(-?\d{1,3}\.\d{4,})'); if m is not null then return array[m[1]::float8, m[2]::float8]; end if;
  m := regexp_match(d, '/place/(-?\d{1,2}\.\d{4,}),\s*\+?(-?\d{1,3}\.\d{4,})'); if m is not null then return array[m[1]::float8, m[2]::float8]; end if;
  return null;
end $function$
;
CREATE OR REPLACE FUNCTION ops.nname(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select regexp_replace(regexp_replace(translate(lower(coalesce(t,'')),'أإآةى','اااهي'),'[\s\-ـ]+','','g'),'ء$','') $function$
;
CREATE OR REPLACE FUNCTION ops.skey(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select ops.nname(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(t,''), '[\u064B-\u065F\u0670]', '', 'g'),
    '^\s*(شارع|طريق|ش\.)\s+', ''), '(^|\s)ابن\s', '\1بن ', 'g'), '\s+\d+$', ''))
$function$
;
CREATE OR REPLACE FUNCTION ops.apply_ad_geo()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'ops', 'extensions'
AS $function$
declare n int;
begin
  update ops.ad_geo a set d_m = st_distance(d.geom::geography, st_setsrid(st_makepoint(a.lng, a.lat), 4326)::geography),
    how = case when a.how = 'site_pin' then 'site_pin' else 'ad_map_link' end
  from offers o join districts d on d.id = o.district_id
  where a.lat between 21.0 and 22.3 and a.lng between 38.8 and 39.6 and o.source = a.source and o.ext_id = a.ext_id and d.geom is not null;
  -- the site's own pin is trusted (the site placed it); a link typed in the ad text must sit in or near the ad's district
  update ops.ad_geo set used = (how = 'site_pin' and lat is not null) or (how = 'ad_map_link' and coalesce(d_m, 1e9) <= 1500)
  where used is distinct from ((how = 'site_pin' and lat is not null) or (how = 'ad_map_link' and coalesce(d_m, 1e9) <= 1500));
  update offers o set lat = a.lat, lng = a.lng, loc_approx = false, loc_kind = 'pin'
  from ops.ad_geo a where a.used and o.source = a.source and o.ext_id = a.ext_id and coalesce(o.loc_kind,'') <> 'manual'
    and (o.lat is distinct from a.lat or o.lng is distinct from a.lng or o.loc_approx or o.loc_kind is distinct from 'pin');
  get diagnostics n = row_count; return n;
end $function$
;
CREATE OR REPLACE FUNCTION ops.calc_class_mix(p_from text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  -- deal value and count by property class over the current period (latest 4 loaded quarters by default); all registered deals, not only pricing-valid ones
  with pf as (select coalesce(p_from, q_lbl((select max(q_idx(quarter)) from deeds) - 3)) f)
  select json_agg(json_build_object('cls', cls, 'value', value, 'deals', deals) order by value desc)
  from (select property_class cls, sum(price_sar) value, count(*) deals from deeds, pf where quarter >= pf.f group by 1) s
$function$
;
CREATE OR REPLACE FUNCTION ops.calc_data_status()
 RETURNS json
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with q as (select quarter, q_idx(quarter) i, count(*) n from deeds group by quarter),
  b as (select max(i) mx, min(i) mn from q)
  select json_build_object(
    'latest_quarter', q_lbl(b.mx),
    'latest_date', (select max(deal_date) from deeds),
    'first_quarter', q_lbl(b.mn),
    'cur_from', q_lbl(b.mx-3), 'cur_to', q_lbl(b.mx),
    'prev_from', q_lbl(b.mx-7), 'prev_to', q_lbl(b.mx-4),
    'cur_quarters', (select json_agg(quarter order by i) from q where i between b.mx-3 and b.mx),
    'prev_quarters', (select json_agg(quarter order by i) from q where i between b.mx-7 and b.mx-4),
    'missing', coalesce((select json_agg(q_lbl(g) order by g) from generate_series(b.mn, b.mx) g where g not in (select i from q)), '[]'::json),
    'cur_from_date', make_date((b.mx-3)/4, ((b.mx-3)%4)*3+1, 1),
    'sources', (select json_agg(json_build_object('id', d.id, 'grade', d.grade, 'from', d.coverage_from, 'to', d.coverage_to) order by d.id) from datasets d where d.id like 'moj_sales%'))
  from b
$function$
;
CREATE OR REPLACE FUNCTION ops.calc_district_map()
 RETURNS json
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
  select json_build_object('type','FeatureCollection','features', coalesce(json_agg(f), '[]'::json)) from (
    select json_build_object('type','Feature','id', d.id,
      'geometry', st_asgeojson(st_simplifypreservetopology(d.geom, 0.00015), 5)::json,
      'properties', json_build_object('id', d.id, 'ar', d.name_ar, 'en', coalesce(d.name_en, d.name_ar),
        'deals', p.deals_cur, 'val', p.val_cur, 'med', round(p.med_cur::numeric), 'med_prev', round(p.med_prev::numeric),
        'mom', case when p.med_prev > 0 and p.med_cur > 0 then round((p.med_cur / p.med_prev - 1)::numeric, 4) end,
        'dpq', round(p.deals_cur::numeric / nullif(p.nq_cur,0), 1),
        'act', case when p.deals_prev > 0 then round((p.deals_cur::numeric / p.nq_cur) / (p.deals_prev::numeric / p.nq_prev) - 1, 4) end,
        'score', s.score,
        -- a point guaranteed to lie inside the district, for price pins
        'cx', round(st_x(st_pointonsurface(d.geom))::numeric, 5), 'cy', round(st_y(st_pointonsurface(d.geom))::numeric, 5))) f
    from districts d
    left join district_period_stats p on p.district_id = d.id
    left join district_scores s on s.id = d.id
    where d.geom is not null) x
$function$
;
CREATE OR REPLACE FUNCTION ops.place_on_street()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'ops', 'extensions'
AS $function$
declare n int;
begin
  with ads as (
    select o.id, o.district_id, ops.skey(trim((regexp_match(o.title, 'في شارع\s+([^,،]+)'))[1])) sk
    from offers o where o.source = 'aqar' and o.loc_approx and coalesce(o.loc_kind,'district') <> 'pin' and o.title ~ 'في شارع'),
  hit as (
    select distinct on (a.id) a.id, s.geom
    from ads a join districts d on d.id = a.district_id and d.geom is not null
    join ops.osm_streets s on ops.skey(coalesce(s.name_ar, s.name)) = a.sk and length(a.sk) >= 3
      and st_dwithin(s.geom::geography, d.geom::geography, 300)
    order by a.id, st_distance(s.geom, st_pointonsurface(d.geom)))
  update offers o set lng = st_x(h.geom), lat = st_y(h.geom), loc_kind = 'street'
  from hit h where o.id = h.id;
  get diagnostics n = row_count;
  update offers set loc_kind = 'pin' where source = 'aqar' and not loc_approx and loc_kind is distinct from 'pin';
  update offers set loc_kind = 'pin' where source = 'bayut' and loc_kind is null;
  update offers set loc_kind = 'district' where source = 'aqar' and loc_approx and loc_kind is null;
  return json_build_object('on_street', n);
end $function$
;
CREATE OR REPLACE FUNCTION ops.resolve_ad_geo(max_n integer DEFAULT 60)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'ops', 'extensions'
AS $function$
declare r record; loc text; ll float8[]; n int := 0; ok int := 0; dist float8; g geometry;
begin
  for r in
    select i.source, i.ext_id, o.district_id, (regexp_match(i.body, '(https?://(?:maps\.app\.goo\.gl/[A-Za-z0-9]{6,}|goo\.gl/maps/[A-Za-z0-9]{6,}|maps\.google\.[a-z.]+/\?q=[0-9.,%C-]+|(?:www\.)?google\.[a-z.]+/maps/[^\s"''<>()]+))'))[1] u
    from offers_import i join offers o on o.source = i.source and o.ext_id = i.ext_id
    where i.source = 'aqar' and i.body ~ '(maps\.app\.goo\.gl/[A-Za-z0-9]{6,}|goo\.gl/maps/[A-Za-z0-9]{6,}|google\.[a-z.]+/maps|maps\.google\.[a-z.]+/\?q=\d)'
      and not exists (select 1 from ops.ad_geo a where a.source = i.source and a.ext_id = i.ext_id)
    limit max_n
  loop
    n := n + 1; loc := null; ll := ops.gmaps_latlng(r.u);
    if ll is null and r.u ~ 'goo\.gl' then
      begin
        select (select value from unnest(h.headers) x where lower(x.field) = 'location') into loc
        from extensions.http(('HEAD', r.u, null, null, null)::extensions.http_request) h;
        ll := ops.gmaps_latlng(loc);
      exception when others then loc := 'error: ' || sqlerrm; end;
    end if;
    dist := null;
    if ll is not null and ll[1] between 21.0 and 22.3 and ll[2] between 38.8 and 39.6 then
      g := st_setsrid(st_makepoint(ll[2], ll[1]), 4326);
      select st_distance(d.geom::geography, g::geography) into dist from districts d where d.id = r.district_id;
    end if;
    insert into ops.ad_geo(source, ext_id, lat, lng, how, url, d_m, used)
    values (r.source, r.ext_id, ll[1], ll[2], case when ll is null then 'unresolved' when dist is null then 'outside_or_no_district' else 'ad_map_link' end,
            coalesce(loc, r.u), dist, ll is not null and dist is not null and dist <= 1500)
    on conflict (source, ext_id) do nothing;
    if ll is not null and dist is not null and dist <= 1500 then
      ok := ok + 1;
      update offers set lat = ll[1], lng = ll[2], loc_approx = false where source = r.source and ext_id = r.ext_id;
    end if;
  end loop;
  return json_build_object('checked', n, 'placed', ok);
end $function$
;
CREATE OR REPLACE FUNCTION ops.revalidate_site()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare r extensions.http_response;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '20');
  select * into r from extensions.http((
    'POST', (select v from ops.settings where k='revalidate_url'),
    array[extensions.http_header('x-revalidate-secret', (select v from ops.settings where k='revalidate_secret'))],
    'application/json', '{}')::extensions.http_request);
  return r.status;
exception when others then return -1;
end $function$
;
CREATE OR REPLACE FUNCTION public.daily_refresh()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_last text; v_next text; v_res jsonb := '{}'::jsonb; v_r jsonb; r record;
begin
  select max(quarter) into v_last from deeds;
  v_next := q_lbl(q_idx(v_last) + 1);
  v_r := ingest_moj_quarter(v_next);
  v_res := v_res || jsonb_build_object(v_next || ' mirror', v_r);
  if v_r->>'status' <> 'loaded' then
    v_res := v_res || jsonb_build_object(v_next || ' ksald', ops.ingest_ksald_quarter(v_next));
  end if;
  for r in select distinct replace(replace(source_file,'MOJ-Sales-',''),'.csv','') q from ingest_runs
           where dataset_id = 'moj_sales' and status = 'rejected'
             and replace(replace(source_file,'MOJ-Sales-',''),'.csv','') not in (select distinct quarter from deeds) loop
    v_res := v_res || jsonb_build_object(r.q, ingest_moj_quarter(r.q));
  end loop;
  perform refresh_stats();
  v_res := v_res || jsonb_build_object('site_cache_cleared', ops.revalidate_site());
  insert into ingest_runs(dataset_id, source_file, status, message) values ('moj_sales', 'daily_refresh', 'checked', v_res::text);
  return v_res;
end $function$
;
CREATE OR REPLACE FUNCTION public.import_ad_pins(rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'ops', 'extensions'
AS $function$
declare n int;
begin
  if jsonb_array_length(rows) > 200 then raise exception 'too many rows'; end if;
  insert into ops.ad_geo(source, ext_id, lat, lng, how, url, used, checked_at)
  select r->>'source', r->>'id', (r->>'lat')::float8, (r->>'lng')::float8, 'site_pin', left(r->>'url', 300), false, now()
  from jsonb_array_elements(rows) r
  where r->>'source' in ('aqar') and (r->>'id') ~ '^\d{4,12}$' and (r->>'lat')::float8 between 21.0 and 22.3 and (r->>'lng')::float8 between 38.8 and 39.6
  on conflict (source, ext_id) do update set lat = excluded.lat, lng = excluded.lng, how = 'site_pin', url = excluded.url, checked_at = now();
  get diagnostics n = row_count; return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.import_osm_streets(rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'ops', 'extensions'
AS $function$
declare n int;
begin
  if jsonb_array_length(rows) > 3000 then raise exception 'too many rows'; end if;
  insert into ops.osm_streets(osm_id, name_ar, name, hw, nk, geom)
  select (r->>'id')::bigint, nullif(r->>'ar',''), nullif(r->>'nm',''), left(r->>'hw',30), ops.nname(coalesce(nullif(r->>'ar',''), r->>'nm')),
         st_setsrid(st_makepoint((r->>'lng')::float8, (r->>'lat')::float8), 4326)
  from jsonb_array_elements(rows) r
  where (r->>'lat')::float8 between 21.0 and 22.3 and (r->>'lng')::float8 between 38.8 and 39.6 and coalesce(r->>'ar', r->>'nm') is not null
  on conflict (osm_id) do update set name_ar = excluded.name_ar, name = excluded.name, hw = excluded.hw, nk = excluded.nk, geom = excluded.geom;
  get diagnostics n = row_count; return n;
end $function$
;
CREATE OR REPLACE FUNCTION ops.calc_market_overview(p_from text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with pf as (select coalesce(p_from, q_lbl((select max(q_idx(quarter)) from deeds) - 3)) f),
  v as (select * from deeds where is_valid_for_pricing),
  recent as (select v.* from v, pf where v.quarter >= pf.f),
  cy as (
    select left(quarter,4) y, property_class cls, count(*) deals, sum(price_sar) value_sar,
      round((percentile_cont(0.5) within group (order by price_per_m2) filter (where is_valid_for_pricing))::numeric) median, count(distinct quarter) nq
    from deeds group by 1,2),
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
      from recent) s group by 1,2),
  yq as (select left(quarter,4) y, json_agg(distinct quarter) qs from deeds group by 1)
  select json_build_object(
    'from', (select f from pf),
    'quarters', (select json_agg(distinct quarter order by quarter) from recent),
    'n', (select count(*) from recent),
    'year_quarters', (select json_object_agg(y, qs) from yq),
    'class_year', (select json_agg(cy order by y, cls) from cy),
    'ppsm_bands', (select json_agg(pb order by b, cls) from pb),
    'value_bands', (select json_agg(vb order by b) from vb),
    'area_bands', (select json_agg(ab order by b) from ab))
$function$
;
CREATE OR REPLACE FUNCTION ops.ingest_ksald_quarter(p_quarter text, p_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_file text := 'ksa-land-data-sample-' || replace(p_quarter, '-', '') || '.csv';
  v_url text := coalesce(p_url, 'https://huggingface.co/datasets/HTouqan/saudi-property-sale-transactions-2026q2/resolve/main/' || 'ksa-land-data-sample-' || replace(p_quarter, '-', '') || '.csv');
  v_resp extensions.http_response; v_read int; v_bad_q int; v_overlap int; v_loaded int; v_flagged int;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '180');
  select * into v_resp from extensions.http_get(v_url);
  if v_resp.status <> 200 then
    insert into ingest_runs(dataset_id,source_file,status,message) values ('moj_sales_ksald', v_file, case when v_resp.status in (404,401) then 'not_published' else 'failed' end, 'HTTP '||v_resp.status);
    return jsonb_build_object('status','failed','http',v_resp.status);
  end if;
  if replace(split_part(v_resp.content, E'\n', 1), chr(65279), '') not like 'quarter,date,region_slug,region_en,city_slug,city_en,city_ar,district_ar,classification,property_type,properties_count,price_sar,area_sqm,price_per_sqm,ref_no%' then
    insert into ingest_runs(dataset_id,source_file,status,message) values ('moj_sales_ksald', v_file, 'rejected', 'unexpected header');
    return jsonb_build_object('status','rejected','reason','header');
  end if;
  create temp table s2 on commit drop as
  with lines as (select l from regexp_split_to_table(v_resp.content, E'\r?\n') l where l like '%,jeddah,%'),
  f as (select regexp_split_to_array(l, ',(?=(?:[^"]*"[^"]*")*[^"]*$)') a from lines)
  select trim(both '"' from a[15]) ref, a[2]::date deal_date, trim(both '"' from trim(a[8])) district_ar,
    case a[9] when 'residential' then 'residential' when 'commercial' then 'commercial' when 'agricultural' then 'agricultural' else 'other' end cls,
    nullif(trim(a[10]),'') ptype, nullif(a[11],'')::numeric::int n, nullif(a[12],'')::numeric price, nullif(a[13],'')::numeric area
  from f where array_length(a,1) >= 15 and a[5] = 'jeddah' and trim(both '"' from a[15]) ~ '^\d+$';
  select count(*) into v_read from s2;
  select count(*) into v_bad_q from s2 where to_char(deal_date,'YYYY') || '-Q' || to_char(deal_date,'Q') <> p_quarter;
  select count(*) into v_overlap from s2 s join deeds d on d.ref = s.ref;
  if v_read = 0 or v_bad_q > v_read * 0.5 or v_overlap > v_read * 0.5 then
    insert into ingest_runs(dataset_id,source_file,rows_read,rows_loaded,status,message)
    values ('moj_sales_ksald',v_file,v_read,0,'rejected', v_bad_q||' of '||v_read||' rows dated outside '||p_quarter||'; '||v_overlap||' refs already held');
    return jsonb_build_object('status','rejected','rows',v_read,'outside_quarter',v_bad_q,'overlap',v_overlap);
  end if;
  insert into districts(name_ar) select distinct district_ar from s2 where district_ar <> '' on conflict do nothing;
  insert into deeds(ref,deal_date,quarter,city_ar,district_id,property_class,property_type,property_count,price_sar,area_m2,price_per_m2,is_valid_for_pricing,quality_flag,dataset_id,source_file)
  select s.ref, s.deal_date, p_quarter, 'جده', d.id, s.cls, s.ptype, coalesce(s.n,1), s.price, coalesce(s.area,0),
    case when s.area > 0 then round(s.price / s.area, 2) end,
    coalesce(s.area > 50 and s.price > 10000 and s.price / nullif(s.area,0) between 100 and 60000, false),
    case when not coalesce(s.area > 50 and s.price > 10000 and s.price / nullif(s.area,0) between 100 and 60000, false) then 'outlier_area_price' end,
    'moj_sales_ksald', v_file
  from s2 s left join districts d on d.name_ar = s.district_ar
  where s.price is not null
  on conflict (ref) do nothing;
  get diagnostics v_loaded = row_count;
  select count(*) into v_flagged from deeds where source_file = v_file and quality_flag is not null;
  insert into ingest_runs(dataset_id,source_file,rows_read,rows_loaded,rows_flagged,status,message)
  values ('moj_sales_ksald',v_file,v_read,v_loaded,v_flagged,'loaded', v_overlap||' refs already held');
  update datasets set last_ingest = now(),
    coverage_from = (select min(deal_date) from deeds where dataset_id='moj_sales_ksald'), coverage_to = (select max(deal_date) from deeds where dataset_id='moj_sales_ksald')
  where id = 'moj_sales_ksald';
  return jsonb_build_object('status','loaded','rows',v_read,'loaded',v_loaded,'flagged',v_flagged,'overlap',v_overlap);
end $function$
;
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
    on conflict (source, ext_id) do update set district_id=excluded.district_id, lng=case when offers.loc_kind = 'manual' then offers.lng else excluded.lng end, lat=case when offers.loc_kind = 'manual' then offers.lat else excluded.lat end, loc_approx=case when offers.loc_kind = 'manual' then false else offers.loc_approx end, price_sar=excluded.price_sar, area_m2=excluded.area_m2, street_w=excluded.street_w, notes=excluded.notes, seen_at=excluded.seen_at, status='open'
    returning (xmax = 0) ins)
  select count(*) filter (where ins), count(*) filter (where not ins) into n_ins, n_upd from up;
  perform ops.resolve_ad_geo(200);
  perform ops.apply_ad_geo();
  perform ops.place_on_street();
  perform ops.check_pins();
  perform ops.apply_ad_check(); perform ops.apply_offer_fixes(); perform ops.set_map_districts();
  select count(*) into n_nod from offers where source is not null and district_id is null;
  return json_build_object('inserted', n_ins, 'updated', n_upd, 'no_district', n_nod);
end $function$
;
CREATE OR REPLACE FUNCTION ops.scrub_offer_phones()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.source is not null then
    new.notes := regexp_replace(new.notes, '(\+|00|٠٠)?[ ]?(966|٩٦٦)?[ -]?[0٠]?[5٥]([ .-]?[0-9٠-٩]){8}(?![0-9٠-٩])', '', 'g');
    -- numbers split to slip past filters: 0508/559668, 053/248/6061, one digit per line
    new.notes := regexp_replace(new.notes, '(?<![0-9٠-٩])(\+?966|٩٦٦|00966|0|٠)[\s/._-]{0,3}[5٥]([\s/._-]{0,3}[0-9٠-٩]){8}(?![0-9٠-٩])', '', 'g');
    new.notes := regexp_replace(new.notes, '(https?://)?(wa\.me|(api\.|chat\.)?whatsapp\.com)/\S*', '', 'gi');
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.import_listings(rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  if jsonb_array_length(rows) > 100 then raise exception 'too many rows'; end if;
  insert into offers_import(source, ext_id, cat, dist_name, price, area, sw, land_use, title, body, href, lat, lng)
  select coalesce(r->>'source','aqar'), r->>'id', left(r->>'cat',60), left(r->>'dist',80), (r->>'price')::numeric, (r->>'area')::numeric, (r->>'sw')::numeric, left(r->>'use',40),
         left(r->>'title',200), left(r->>'text',600), left(r->>'href',500), case when (r->>'lat')::numeric between 21 and 22.2 then (r->>'lat')::numeric end, case when (r->>'lng')::numeric between 38.9 and 39.6 then (r->>'lng')::numeric end
  from jsonb_array_elements(rows) r
  where r->>'id' ~ '^\d{5,12}$' and (
    (coalesce(r->>'source','aqar')='aqar' and r->>'href' like 'https://sa.aqar.fm/%') or
    (r->>'source'='bayut' and r->>'href' like 'https://www.bayut.sa/%') or
    (r->>'source'='pf' and r->>'href' like 'https://www.propertyfinder.sa/%') or
    (r->>'source'='wasalt' and r->>'href' like 'https://wasalt.sa/%'))
  on conflict (source, ext_id) do update set price=excluded.price, area=excluded.area, sw=excluded.sw, body=excluded.body, lat=excluded.lat, lng=excluded.lng, seen_at=now();
  get diagnostics n = row_count; return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.import_projects(rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare n int;
begin
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 300 then raise exception 'bad rows'; end if;
  insert into public.projects as p (source, ext_id, name_ar, name_en, lat, lng, district_ar, price_from, area_from, status, pct, handover, start_date, marketer, units, descr, url, seen_at)
  select r->>'source', r->>'ext_id', left(r->>'name_ar',200), left(r->>'name_en',200),
    (r->>'lat')::float8, (r->>'lng')::float8, left(r->>'district_ar',100),
    nullif(nullif(r->>'price_from','')::numeric, 0), nullif(nullif(r->>'area_from','')::numeric, 0),
    case when r->>'status' in ('under-construction','completed','off-plan') then r->>'status' end,
    nullif(r->>'pct','')::numeric, nullif(r->>'handover','')::date, nullif(r->>'start','')::date,
    left(r->>'marketer',200), left(r->>'units',200),
    left(regexp_replace(regexp_replace(coalesce(r->>'desc',''), '<[^>]+>', ' ', 'g'), '(\+?966|0)?5\d{8}', '', 'g'), 800),
    left(r->>'url',500), now()
  from jsonb_array_elements(rows) r
  where r->>'source' in ('bayut') and (r->>'lat')::float8 between 21.0 and 22.2 and (r->>'lng')::float8 between 38.9 and 39.6
  on conflict (source, ext_id) do update set name_ar=excluded.name_ar, name_en=excluded.name_en, lat=excluded.lat, lng=excluded.lng,
    district_ar=excluded.district_ar, price_from=excluded.price_from, area_from=excluded.area_from, status=excluded.status, pct=excluded.pct,
    handover=excluded.handover, start_date=excluded.start_date, marketer=excluded.marketer, units=excluded.units, descr=excluded.descr, url=excluded.url, seen_at=now();
  get diagnostics n = row_count;
  update public.projects p set district_id = d.id from public.districts d
   where p.district_id is null and p.lat is not null and st_intersects(d.geom, st_setsrid(st_makepoint(p.lng, p.lat), 4326));
  return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.ingest_moj_quarter(p_quarter text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
    insert into ingest_runs(dataset_id,source_file,status,message) values ('moj_sales',v_file, case when v_resp.status = 404 then 'not_published' else 'failed' end, 'HTTP '||v_resp.status);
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
         case when s.area > 0 then round(s.price / s.area, 2) end,
         coalesce(s.area > 50 and s.price > 10000 and s.price / nullif(s.area,0) between 100 and 60000, false),
         case when false then null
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
end $function$
;
CREATE OR REPLACE FUNCTION public.load_district_boundaries()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_resp extensions.http_response; v_n int; v_new int; v_read int;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '180');
  select * into v_resp from extensions.http_get('https://raw.githubusercontent.com/homaily/Saudi-Arabia-Regions-Cities-and-Districts/master/json/districts.json');
  if v_resp.status <> 200 then return jsonb_build_object('status','failed','http',v_resp.status); end if;

  insert into na_districts(na_id, name_ar, name_en, geom)
  select id, nm_ar, nm_en, st_setsrid(st_multi(st_collectionextract(st_makevalid(st_buildarea(st_collect(line))), 3)), 4326)
  from (
    select e->>'district_id' id, e->>'name_ar' nm_ar, e->>'name_en' nm_en,
      (select st_makeline(array_agg(st_makepoint((p->>1)::float8, (p->>0)::float8) order by o))
       from jsonb_array_elements(ring) with ordinality as q(p, o)) line
    from jsonb_array_elements(v_resp.content::jsonb) e
    cross join lateral jsonb_array_elements(e->'boundaries') ring
    where e->>'city_id' = '18'
  ) r group by id, nm_ar, nm_en
  on conflict (na_id) do update set geom = excluded.geom, name_ar = excluded.name_ar, name_en = excluded.name_en, loaded_at = now();
  get diagnostics v_read = row_count;

  update districts d set geom = na.geom, centroid = st_pointonsurface(na.geom), geom_source = 'na_boundaries', na_id = na.na_id, na_name_en = na.name_en
  from na_districts na where norm_ar(d.name_ar) = norm_ar(na.name_ar);
  get diagnostics v_n = row_count;

  insert into districts (name_ar, name_en, geom, centroid, geom_source, na_id, na_name_en)
  select na.name_ar, regexp_replace(na.name_en, ' Dist\.$', ''), na.geom, st_pointonsurface(na.geom), 'na_boundaries', na.na_id, na.name_en
  from na_districts na where not exists (select 1 from districts d where norm_ar(d.name_ar) = norm_ar(na.name_ar))
  on conflict (name_ar) do nothing;
  get diagnostics v_new = row_count;

  update districts set name_en = regexp_replace(na_name_en, ' Dist\.$', '') where name_en is null and na_name_en is not null;
  update datasets set last_ingest = now() where id = 'na_boundaries';
  insert into ingest_runs(dataset_id, source_file, rows_read, rows_loaded, status, message)
  values ('na_boundaries', 'districts.json', v_read, v_n + v_new, 'loaded', v_n || ' matched to deed districts, ' || v_new || ' added without deeds');
  return jsonb_build_object('read', v_read, 'matched', v_n, 'added', v_new);
end $function$
;
CREATE OR REPLACE FUNCTION public.refresh_stats()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  refresh materialized view concurrently city_quarter_stats;
  refresh materialized view concurrently district_year_stats;
  refresh materialized view concurrently district_period_stats;
  refresh materialized view concurrently page_facts;
  refresh materialized view concurrently district_income; -- reads data_status, itself in page_facts
  refresh materialized view concurrently page_facts;      -- again, for the score on the map
$function$
;
create index if not exists osm_streets_sk on ops.osm_streets using btree (ops.skey(coalesce(name_ar, name)));
revoke execute on function public.check_sources(), public.daily_refresh(), public.ingest_moj_quarter(text), public.load_district_boundaries(), public.refresh_stats() from public, anon, authenticated;
revoke execute on function public.ensure_workspace(), public.is_admin(uuid), public.is_member(uuid) from public, anon;
revoke execute on function ops.apply_ad_geo(), ops.place_on_street(), ops.resolve_ad_geo(integer) from public;
