-- The boundary load added 12 districts a second time under another spelling (أ/ا, ي/ى) with the very same polygon,
-- so deals and ads of one district were split over two ids. One id per district from here on.
create table if not exists ops.district_alias (dup_id int primary key references public.districts(id), canon_id int not null references public.districts(id), geom extensions.geometry);
insert into ops.district_alias(dup_id, canon_id, geom)
select v.d, v.c, x.geom from (values (118,3),(1657,119),(1665,38),(116,38),(1690,66),(1623,157),(102,98),(1675,23),(1596,99),(1656,100),(1695,88),(3535,159),(3471,55)) v(d,c)
join public.districts x on x.id = v.d on conflict do nothing;

-- what was moved, so it can be put back
create table if not exists ops.deed_district_moves as
select e.ref, e.deal_date, e.district_id from public.deeds e join ops.district_alias a on a.dup_id = e.district_id;

update public.deeds e set district_id = a.canon_id from ops.district_alias a where e.district_id = a.dup_id;
update public.offers o set district_id = a.canon_id from ops.district_alias a where o.district_id = a.dup_id;
update public.projects p set district_id = a.canon_id from ops.district_alias a where p.district_id = a.dup_id;
update public.districts d set geom = null from ops.district_alias a where d.id = a.dup_id;
alter table public.districts add column if not exists same_as int references public.districts(id);
update public.districts d set same_as = a.canon_id from ops.district_alias a where d.id = a.dup_id;

create or replace function ops.canon_district() returns trigger language plpgsql security definer set search_path to 'public','ops' as $$
begin
  if new.district_id is not null then new.district_id := coalesce((select canon_id from ops.district_alias where dup_id = new.district_id), new.district_id); end if;
  return new;
end $$;
create or replace trigger deeds_canon_district before insert or update of district_id on public.deeds for each row execute function ops.canon_district();
create or replace trigger offers_canon_district before insert or update of district_id on public.offers for each row execute function ops.canon_district();
create or replace trigger projects_canon_district before insert or update of district_id on public.projects for each row execute function ops.canon_district();

-- the district an ad's pin really stands in; district_id stays what the ad itself says (or this one when it says nothing we know)
alter table public.offers add column if not exists map_district_id int references public.districts(id);
create or replace function ops.set_map_districts() returns int language plpgsql security definer set search_path to 'public','ops','extensions' as $$
declare n int;
begin
  update offers o set map_district_id = x.did, district_id = coalesce(o.district_id, x.did)
  from (select o2.id, (select d.id from districts d where d.geom is not null and st_intersects(d.geom, st_setsrid(st_makepoint(o2.lng, o2.lat), 4326)) order by st_area(d.geom) limit 1) did
        from offers o2 where o2.loc_kind in ('pin','manual') and o2.lng is not null and o2.lat is not null) x
  where x.id = o.id and (o.map_district_id is distinct from x.did or (o.district_id is null and x.did is not null));
  get diagnostics n = row_count; return n;
end $$;
do $$
declare s text := pg_get_functiondef('ops.merge_listings()'::regprocedure);
begin
  if position('set_map_districts' in s) = 0 then
    s := replace(s, 'perform ops.check_pins();', 'perform ops.check_pins();' || chr(10) || '  perform ops.set_map_districts();');
    if position('set_map_districts' in s) = 0 then raise exception 'merge_listings not patched'; end if;
    execute s;
  end if;
end $$;
