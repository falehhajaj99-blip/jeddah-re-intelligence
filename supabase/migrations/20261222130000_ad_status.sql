-- Ads the source site marks deleted, closed or licence expired: kept only so they are not imported again, never shown.
alter table public.offers add column if not exists gone text;
alter table public.offers add column if not exists gone_at timestamptz;
create or replace function public.import_ad_status(rows jsonb) returns integer language plpgsql security definer set search_path to 'public' as $function$
declare n int;
begin
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 200 then raise exception 'bad rows'; end if;
  update offers o set gone = r->>'state', gone_at = now()
  from jsonb_array_elements(rows) r
  where o.source = 'aqar' and r->>'source' = 'aqar' and o.ext_id = r->>'id' and r->>'state' in ('deleted','closed','licence_expired');
  get diagnostics n = row_count; return n;
end $function$;
grant execute on function public.import_ad_status(jsonb) to anon, authenticated;
create or replace function public.aqar_pins_todo(max_n integer default 500) returns table(ext_id text, url text) language sql security definer set search_path to 'public', 'ops' as $function$
  select o.ext_id, o.source_url from offers o
  where o.source = 'aqar' and o.status = 'open' and o.source_url like 'https://sa.aqar.fm/%' and o.gone is null
    and not exists (select 1 from ops.ad_geo a where a.source = 'aqar' and a.ext_id = o.ext_id and a.how = 'site_pin')
  order by o.ptype = 'land' desc, o.seen_at desc nulls last limit least(max_n, 1000)
$function$;
