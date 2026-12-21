-- An advertiser pin more than 2 km outside the district named in the same ad contradicts itself:
-- it is not shown as a confirmed spot; the offer stays listed under its district as "not pinned yet".
-- (Applied live via MCP; merge_listings was patched in place to call ops.check_pins() after ops.place_on_street().)
create or replace function ops.check_pins() returns int language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  update public.offers o set loc_kind = 'district', loc_approx = true
  from public.districts d
  where d.id = o.district_id and o.loc_kind = 'pin' and o.lng is not null
    and not st_dwithin(d.geom::geography, st_setsrid(st_makepoint(o.lng, o.lat), 4326)::geography, 2000);
  get diagnostics n = row_count;
  return n;
end $$;
