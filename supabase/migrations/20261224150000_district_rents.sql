-- Rents by district and property type, published quarterly by the Real Estate General Authority on open.data.gov.sa
-- ("Rental indicators in Makkah region"). Same route as the deeds: a browser reads the files, this function takes the rows.
create or replace function public.district_key(p text) returns text language sql immutable set search_path to 'public' as $$
  select regexp_replace(regexp_replace(regexp_replace(translate(coalesce(p,''), 'أإآٱةىؤئءـ', 'اااا' || 'هيوي'), '^\s*حي\s+', ''), '^\s*ال', ''), '[\s\-.،,]+', '', 'g')
$$;
create table if not exists public.district_rents (
  quarter text not null, district_ar text not null, dkey text not null, ptype text not null, pclass text not null,
  deals int not null, avg_rent numeric, avg_rent_m2 numeric, dataset text not null, file_updated date, loaded_at timestamptz not null default now(),
  primary key (quarter, district_ar, ptype, pclass));
alter table public.district_rents enable row level security;
create policy district_rents_read on public.district_rents for select to anon, authenticated using (true);
grant select on public.district_rents to anon, authenticated;
create index if not exists district_rents_key on public.district_rents (dkey, ptype, quarter);

create or replace function public.import_district_rents(p_key text, p_quarter text, p_dataset text, p_updated date, p_rows jsonb)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare v int;
begin
  if p_key is null or length(p_key) < 32 or not exists (select 1 from ops.settings s where s.k = 'official_deeds_key' and s.v = p_key) then raise exception 'not allowed'; end if;
  if p_quarter !~ '^\d{4}-Q[1-4]$' or jsonb_array_length(p_rows) > 5000 then raise exception 'bad request'; end if;
  insert into district_rents(quarter, district_ar, dkey, ptype, pclass, deals, avg_rent, avg_rent_m2, dataset, file_updated)
  select p_quarter, trim(r->>0), district_key(trim(r->>0)), trim(r->>1), trim(r->>2), (r->>3)::int, nullif((r->>4)::numeric, 0), nullif((r->>5)::numeric, 0), p_dataset, p_updated
  from jsonb_array_elements(p_rows) r
  on conflict (quarter, district_ar, ptype, pclass) do update set deals = excluded.deals, avg_rent = excluded.avg_rent, avg_rent_m2 = excluded.avg_rent_m2,
    dataset = excluded.dataset, file_updated = excluded.file_updated, loaded_at = now();
  get diagnostics v = row_count; return v;
end $$;
grant execute on function public.import_district_rents(text, text, text, date, jsonb) to anon;
