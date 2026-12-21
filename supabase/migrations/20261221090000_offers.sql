-- Internal offers: plots for sale or investment that the team records by hand (source link kept for each).
-- Visible and editable only to members of the organisation that added them.
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  kind text not null default 'sale' check (kind in ('sale', 'investment')),
  title text not null check (length(title) between 1 and 200),
  price_sar numeric check (price_sar is null or price_sar > 0),
  area_m2 numeric check (area_m2 is null or area_m2 > 0),
  zone text,
  street_w numeric,
  district_id integer references public.districts(id),
  lng double precision not null check (lng between 38.9 and 39.6),
  lat double precision not null check (lat between 21.0 and 22.2),
  source_url text check (source_url is null or source_url ~ '^https?://'),
  contact text,
  notes text,
  status text not null default 'open' check (status in ('open', 'closed'))
);
create index if not exists offers_org on public.offers(org_id);
alter table public.offers enable row level security;
create policy "members read offers" on public.offers for select to authenticated using (public.is_member(org_id));
create policy "members add offers" on public.offers for insert to authenticated with check (public.is_member(org_id) and created_by = auth.uid());
create policy "members update offers" on public.offers for update to authenticated using (public.is_member(org_id)) with check (public.is_member(org_id));
create policy "creators or admins delete offers" on public.offers for delete to authenticated using (created_by = auth.uid() or public.is_admin(org_id));
grant select, insert, update, delete on public.offers to authenticated;
