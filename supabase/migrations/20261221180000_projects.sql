-- Developer projects selling off-plan / under construction (and recently completed ones still selling).
-- Source: Bayut "new projects" pages for Jeddah (developer/marketer listings, public). Internal use only.
create table if not exists public.projects (
  id bigserial primary key,
  source text not null,
  ext_id text not null,
  name_ar text not null,
  name_en text,
  lat double precision, lng double precision,
  district_id int references public.districts(id),
  district_ar text,
  price_from numeric, area_from numeric,
  status text check (status in ('under-construction','completed','off-plan')),
  pct numeric, handover date, start_date date,
  marketer text, units text, descr text, url text,
  seen_at timestamptz not null default now(),
  unique (source, ext_id)
);
alter table public.projects enable row level security;
do $p$ begin if not exists (select 1 from pg_policies where tablename='projects' and policyname='projects_read') then
  create policy projects_read on public.projects for select to anon, authenticated using (true); end if; end $p$;
grant select on public.projects to anon, authenticated;

create or replace function public.import_projects(rows jsonb) returns int
language plpgsql security definer set search_path = public, extensions as $$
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
    -- strip html and any phone numbers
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
end $$;
revoke all on function public.import_projects(jsonb) from public;
grant execute on function public.import_projects(jsonb) to anon, authenticated;
