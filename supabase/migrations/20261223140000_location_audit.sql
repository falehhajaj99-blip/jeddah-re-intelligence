-- Location audit, 2026-12-23. Nothing is removed: ads whose spot is not confirmed stay listed by district, off the map.
-- 1) Bayut gives ads without a real pin a rounded default point (6 decimals or fewer); a real pin has full precision.
-- 2) ops.offer_fix: single corrections found by reading the ad and the satellite image, with the reason.
create table if not exists ops.offer_fix (
  source text not null, ext_id text not null, ptype text, district_id int references public.districts(id), unpin boolean not null default false,
  reason text not null, old_ptype text, old_district_id int, created_at timestamptz not null default now(), primary key (source, ext_id));

create or replace function ops.default_pin(src text, lat double precision, lng double precision) returns boolean language sql immutable as $$
  select src = 'bayut' and greatest(length(split_part(lat::text, '.', 2)), length(split_part(lng::text, '.', 2))) <= 6 $$;

insert into ops.offer_fix(source, ext_id, ptype, reason) values
 ('aqar','6995970','land','plot 903/1, plan 599, filed as apartment'), ('aqar','6776060','land','commercial plot filed as building'),
 ('aqar','6784733','land','investment plot filed as building'), ('aqar','6883570','land','ad says property type: plot'),
 ('aqar','6322722','land','plot filed as villa'), ('aqar','6990675','land','three plots filed as villa'), ('aqar','6857688','land','plot filed as rest house'),
 ('aqar','6776295','villa','villa filed as land'), ('aqar','6986889','villa','villas filed as land'),
 ('aqar','6885138','resthouse','rest house filed as land'), ('aqar','6740377','resthouse','rest house filed as land'),
 ('aqar','6637091','building','building of 6 flats filed as land'), ('aqar','6929554','building','building of 9 flats filed as land'), ('aqar','6853130','building','building filed as land')
on conflict do nothing;
insert into ops.offer_fix(source, ext_id, unpin, reason)
select split_part(x,':',1), split_part(x,':',2), true, 'built property pinned on bare ground, no project named in the ad' from unnest(array[
 'aqar:6747683','aqar:6747689','bayut:88169112','aqar:6921692','aqar:6615009','aqar:6675637','aqar:6868667','aqar:7004637','bayut:87980298','bayut:88105197',
 'bayut:88047429','aqar:6604063','aqar:6854744','aqar:6744253','aqar:6941660','bayut:88182408','aqar:6892266','aqar:6881561','aqar:6780578']) x on conflict do nothing;
insert into ops.offer_fix(source, ext_id, unpin, reason)
select source, ext_id, true, 'built property pinned on bare ground, no project named in the ad' from public.offers
where ext_id is not null and ptype <> 'land' and abs(lat-21.4461) < .0009 and abs(lng-39.2923) < .0009 on conflict do nothing;
-- the pin and the ad's title agree; only the stored district was wrong
insert into ops.offer_fix(source, ext_id, district_id, reason)
select source, ext_id, map_district_id, 'title and pin agree on this district' from public.offers
where source='aqar' and map_district_id is not null and ext_id in ('6518854','6518858','6761990','6813623','6813630','6813647','6813654','6813661','6813896','6813902','6878796','6886945','6886984','6887005','6887014','6938148')
on conflict do nothing;
update ops.offer_fix f set old_ptype = o.ptype, old_district_id = o.district_id from public.offers o where o.source = f.source and o.ext_id = f.ext_id and f.old_ptype is null;

create or replace function ops.apply_offer_fixes() returns json language plpgsql security definer set search_path to 'public', 'ops' as $$
declare a int; b int; c int;
begin
  update offers o set loc_kind = 'district', loc_approx = true, map_district_id = null
   where o.lat is not null and coalesce(o.loc_kind,'pin') = 'pin' and ops.default_pin(o.source, o.lat, o.lng);
  get diagnostics a = row_count;
  update offers o set loc_kind = 'district', loc_approx = true, map_district_id = null from ops.offer_fix f
   where f.unpin and o.source = f.source and o.ext_id = f.ext_id and coalesce(o.loc_kind,'pin') = 'pin';
  get diagnostics b = row_count;
  update offers o set ptype = coalesce(f.ptype, o.ptype), district_id = coalesce(f.district_id, o.district_id) from ops.offer_fix f
   where o.source = f.source and o.ext_id = f.ext_id and (f.ptype is distinct from o.ptype and f.ptype is not null or f.district_id is distinct from o.district_id and f.district_id is not null);
  get diagnostics c = row_count;
  return json_build_object('default_points', a, 'unpinned', b, 'corrected', c);
end $$;

-- run it at the end of every import
do $do$ declare d text; begin
  select pg_get_functiondef('ops.merge_listings()'::regprocedure) into d;
  if d not like '%apply_offer_fixes%' then
    execute replace(d, 'perform ops.set_map_districts();', 'perform ops.apply_offer_fixes(); perform ops.set_map_districts();');
  end if;
end $do$;
select ops.apply_offer_fixes();
