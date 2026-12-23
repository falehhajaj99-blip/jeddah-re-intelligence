create table if not exists ops.ad_check (
  source text not null, ext_id text not null, state text not null, price_sar numeric, area_m2 numeric, label text, added date, loc_confirmed boolean, body text,
  checked_at timestamptz not null default now(), primary key (source, ext_id));

-- the reader sends what the public ad page shows; phone numbers never get stored
create or replace function public.import_ad_check(rows jsonb) returns integer language plpgsql security definer set search_path to 'public', 'ops' as $function$
declare n int;
begin
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 200 then raise exception 'bad rows'; end if;
  insert into ops.ad_check as c (source, ext_id, state, price_sar, area_m2, label, added, loc_confirmed, body)
  select distinct on (r->>'id') 'aqar', r->>'id', r->>'state', nullif(r->>'price','')::numeric, nullif(r->>'area','')::numeric, left(r->>'label',80), nullif(r->>'added','')::date, (r->>'conf')::boolean,
    left(regexp_replace(r->>'body', '(\+?966|00966|0)?\s?5\d[\s\d]{7,9}', '[رقم محذوف]', 'g'), 1500)
  from jsonb_array_elements(rows) r join offers o on o.source = 'aqar' and o.ext_id = r->>'id'
  where r->>'state' in ('live','deleted','closed','licence_expired','not_found','odd')
  on conflict (source, ext_id) do update set state = excluded.state, price_sar = excluded.price_sar, area_m2 = excluded.area_m2, label = excluded.label, added = excluded.added,
    loc_confirmed = excluded.loc_confirmed, body = excluded.body, checked_at = now();
  get diagnostics n = row_count;
  return n;
end $function$;
grant execute on function public.import_ad_check(jsonb) to anon, authenticated;

alter table public.offers add column if not exists loc_sure boolean;

-- carry the latest reading of each ad page into the offers; only readings newer than the last import count
create or replace function ops.apply_ad_check() returns json language plpgsql security definer set search_path to 'public', 'ops' as $$
declare a int; b int;
begin
  update offers o set gone = case c.state when 'not_found' then 'deleted' else c.state end, gone_at = c.checked_at
    from ops.ad_check c where c.source = o.source and c.ext_id = o.ext_id and o.gone is null and c.state in ('deleted','closed','licence_expired','not_found') and c.checked_at >= coalesce(o.seen_at, '-infinity');
  get diagnostics a = row_count;
  update offers o set gone = null, gone_at = null, price_sar = case when c.price_sar >= 1000 then c.price_sar end, area_m2 = c.area_m2, loc_sure = c.loc_confirmed, seen_at = c.checked_at,
      notes = left(split_part(o.title, ' (مسجلة في الإعلان', 1) || E'\n' || coalesce(regexp_replace(c.body, '^(موقع دقيق\n[^\n]*\n|بخاطرك تتملك العقار؟\n)*', ''), ''), 1700)
    from ops.ad_check c where c.source = o.source and c.ext_id = o.ext_id and c.state = 'live' and c.checked_at > coalesce(o.seen_at, '-infinity');
  get diagnostics b = row_count;
  return json_build_object('gone', a, 'refreshed', b);
end $$;
do $do$ declare d text; begin
  select pg_get_functiondef('ops.merge_listings()'::regprocedure) into d;
  if d not like '%apply_ad_check%' then
    execute replace(d, 'perform ops.apply_offer_fixes();', 'perform ops.apply_ad_check(); perform ops.apply_offer_fixes();');
  end if;
end $do$;

-- same folding as the page: case, tashkeel, hamza, taa marbuta, alef maqsura
create extension if not exists pg_trgm with schema extensions;
create or replace function public.ar_fold(s text) returns text language sql immutable parallel safe as $$
  select translate(regexp_replace(lower(coalesce(s, '')), '[ً-ْـ]', '', 'g'), 'أإآةى', 'اااهي') $$;
create index if not exists offers_text on public.offers using gin (public.ar_fold(notes) extensions.gin_trgm_ops);
create or replace function public.search_offers(q text) returns uuid[] language plpgsql stable set search_path to 'public', 'extensions' as $$
declare ws text[]; r uuid[];
begin
  select array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%' order by length(w) desc) into ws
    from (select distinct w from unnest(regexp_split_to_array(trim(public.ar_fold(left(q, 100))), '\s+')) w where w <> '') x;
  if ws is null then return '{}'; end if;
  -- the longest word goes through the index, the rest filter what it finds
  execute format('select array_agg(o.id) from public.offers o where o.org_id is null and o.gone is null and public.ar_fold(o.notes) like %L and public.ar_fold(o.notes) like all ($1)', ws[1]) into r using ws;
  return coalesce(r, '{}');
end $$;
grant execute on function public.search_offers(text) to anon, authenticated;
