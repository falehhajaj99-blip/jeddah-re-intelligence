-- The ad's own first picture, by file name only: the picture itself stays on Aqar's server and is shown from there.
create table if not exists ops.ad_img (source text not null, ext_id text not null, img text not null, checked_at timestamptz not null default now(), primary key (source, ext_id));
alter table public.offers add column if not exists img text;
create or replace function public.import_ad_images(rows jsonb) returns integer language plpgsql security definer set search_path to 'public','ops' as $f$
declare n int;
begin
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 500 then raise exception 'bad rows'; end if;
  insert into ops.ad_img as t (source, ext_id, img)
  select distinct on (r->>'id') 'aqar', r->>'id', r->>'img' from jsonb_array_elements(rows) r
  where (r->>'id') ~ '^\d{4,12}$' and (r->>'img') ~ '^\d{1,20}_\d{1,20}\.(jpg|jpeg|png|webp)$'
  on conflict (source, ext_id) do update set img = excluded.img, checked_at = now();
  get diagnostics n = row_count; return n;
end $f$;
create or replace function ops.apply_ad_images() returns integer language sql security definer set search_path to 'public','ops' as $f$
  with u as (update offers o set img = i.img from ops.ad_img i where o.source = i.source and o.ext_id = i.ext_id and o.img is distinct from i.img returning 1) select count(*)::int from u;
$f$;
revoke all on function ops.apply_ad_images() from public;
