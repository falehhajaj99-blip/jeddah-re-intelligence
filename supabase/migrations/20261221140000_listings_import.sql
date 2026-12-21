-- Aqar listings for internal use (user, 2026-12-21). Raw rows land in offers_import via import_listings(); ops.merge_listings() copies them into offers.
alter table public.offers add column if not exists source text;
alter table public.offers add column if not exists ext_id text;
alter table public.offers add column if not exists land_use text;
alter table public.offers add column if not exists seen_at timestamptz;
create unique index if not exists offers_source_ext on public.offers(source, ext_id);
alter table public.offers alter column lng drop not null;
alter table public.offers alter column lat drop not null;
alter table public.offers drop constraint if exists offers_ptype_check;
alter table public.offers add constraint offers_ptype_check check (ptype in ('land','apartment','villa','floor','building','commercial','resthouse','other'));
create table if not exists public.offers_import (
  source text not null, ext_id text not null, cat text, dist_name text, price numeric, area numeric, sw numeric, land_use text,
  title text, body text, href text, seen_at timestamptz not null default now(), primary key (source, ext_id));
alter table public.offers_import enable row level security;
-- import_listings(jsonb) (security definer, anon may execute, max 100 rows, aqar links only) and ops.merge_listings() are defined live; see pg_get_functiondef.
