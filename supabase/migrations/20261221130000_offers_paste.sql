-- Pasted ads: property type, approximate location flag, and a district point + median lookup.
alter table public.offers add column if not exists ptype text check (ptype in ('land','apartment','villa','building','commercial','other'));
alter table public.offers add column if not exists loc_approx boolean not null default false;
create or replace function public.district_points() returns table(id int, cx numeric, cy numeric, med numeric) language sql stable set search_path to 'public','extensions' as $$
  select d.id, round(st_x(st_pointonsurface(d.geom))::numeric,5), round(st_y(st_pointonsurface(d.geom))::numeric,5), round(p.med_cur::numeric)
  from districts d left join district_period_stats p on p.district_id=d.id where d.geom is not null $$;
grant execute on function public.district_points() to anon, authenticated;
