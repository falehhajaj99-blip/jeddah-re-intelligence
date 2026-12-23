-- An ad without both coordinates has no confirmed point, whatever the import says.
update public.offers set loc_kind = 'district' where loc_kind in ('pin','manual') and (lat is null or lng is null);
alter table public.offers add constraint offers_pin_has_point check (loc_kind not in ('pin','manual') or (lat is not null and lng is not null)) not valid;
alter table public.offers validate constraint offers_pin_has_point;
create or replace function ops.pin_needs_point() returns trigger language plpgsql set search_path to '' as $$
begin new.loc_kind := 'district'; new.map_district_id := null; return new; end $$;
create or replace trigger offers_pin_point before insert or update of loc_kind, lat, lng on public.offers for each row
  when (new.loc_kind in ('pin','manual') and (new.lat is null or new.lng is null)) execute function ops.pin_needs_point();
