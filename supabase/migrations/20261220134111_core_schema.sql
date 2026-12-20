create extension if not exists postgis with schema extensions;

create table public.datasets (
  id text primary key,
  name_en text not null,
  name_ar text,
  source text not null,
  licence text not null,
  grade char(1) not null check (grade in ('A','B','C','D')),
  update_frequency text,
  resolution text,
  status text not null,
  coverage_from date,
  coverage_to date,
  last_ingest timestamptz,
  notes text
);

create table public.districts (
  id serial primary key,
  name_ar text not null unique,
  name_en text,
  geom extensions.geometry(MultiPolygon, 4326),
  centroid extensions.geometry(Point, 4326),
  geom_source text
);
create index districts_geom_idx on public.districts using gist (geom);

create table public.deeds (
  ref text primary key,
  deal_date date not null,
  quarter text not null,
  city_ar text not null,
  district_id int references public.districts(id),
  property_class text not null check (property_class in ('residential','commercial','agricultural','other')),
  property_count int not null,
  price_sar numeric(16,2) not null,
  area_m2 numeric(14,2) not null,
  price_per_m2 numeric(12,2),
  is_valid_for_pricing boolean not null,
  quality_flag text,
  dataset_id text not null references public.datasets(id),
  source_file text not null,
  loaded_at timestamptz not null default now()
);
create index deeds_district_date_idx on public.deeds (district_id, deal_date desc);
create index deeds_quarter_idx on public.deeds (quarter);

create table public.ingest_runs (
  id bigserial primary key,
  dataset_id text references public.datasets(id),
  source_file text not null,
  rows_read int,
  rows_loaded int,
  rows_flagged int,
  status text not null,
  message text,
  run_at timestamptz not null default now()
);

alter table public.datasets enable row level security;
alter table public.districts enable row level security;
alter table public.deeds enable row level security;
alter table public.ingest_runs enable row level security;

create policy "open data is readable" on public.datasets for select to anon, authenticated using (true);
create policy "open data is readable" on public.districts for select to anon, authenticated using (true);
create policy "open data is readable" on public.deeds for select to anon, authenticated using (true);
create policy "ingest log is readable" on public.ingest_runs for select to authenticated using (true);

