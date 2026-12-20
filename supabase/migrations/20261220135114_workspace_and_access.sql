drop policy if exists "ingest log is readable" on public.ingest_runs;
create policy "ingest log is readable" on public.ingest_runs for select to anon, authenticated using (true);

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan text not null default 'trial' check (plan in ('trial','professional','business','enterprise')),
  created_at timestamptz not null default now()
);
create table public.members (
  org_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'analyst' check (role in ('admin','analyst','finance','viewer')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create table public.saved_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id),
  kind text not null check (kind in ('district','deed','feasibility','report')),
  title text not null,
  payload jsonb not null default '{}',
  stage text not null default 'watchlist',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.activity_log (
  id bigserial primary key,
  org_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid default auth.uid(),
  action text not null,
  detail jsonb,
  at timestamptz not null default now()
);

create or replace function public.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where org_id = p_org and user_id = auth.uid()) $$;
create or replace function public.is_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where org_id = p_org and user_id = auth.uid() and role = 'admin') $$;

alter table public.organisations enable row level security;
alter table public.members enable row level security;
alter table public.saved_items enable row level security;
alter table public.activity_log enable row level security;

create policy "members see their organisation" on public.organisations for select to authenticated using (public.is_member(id));
create policy "admins update organisation" on public.organisations for update to authenticated using (public.is_admin(id));
create policy "members see co-members" on public.members for select to authenticated using (public.is_member(org_id));
create policy "admins manage members" on public.members for all to authenticated using (public.is_admin(org_id)) with check (public.is_admin(org_id));
create policy "members read saved items" on public.saved_items for select to authenticated using (public.is_member(org_id));
create policy "members add saved items" on public.saved_items for insert to authenticated with check (public.is_member(org_id) and created_by = auth.uid());
create policy "members update saved items" on public.saved_items for update to authenticated using (public.is_member(org_id));
create policy "creators or admins delete saved items" on public.saved_items for delete to authenticated using (created_by = auth.uid() or public.is_admin(org_id));
create policy "members read activity" on public.activity_log for select to authenticated using (public.is_member(org_id));
create policy "members write activity" on public.activity_log for insert to authenticated with check (public.is_member(org_id) and user_id = auth.uid());

-- First sign-in: create a personal organisation with the user as admin
create or replace function public.ensure_workspace() returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select org_id into v_org from members where user_id = auth.uid() order by created_at limit 1;
  if v_org is null then
    insert into organisations(name) values ('My organisation') returning id into v_org;
    insert into members(org_id, user_id, role) values (v_org, auth.uid(), 'admin');
  end if;
  return v_org;
end $$;
revoke all on function public.ensure_workspace() from public, anon;
grant execute on function public.ensure_workspace() to authenticated;

create or replace function public.refresh_stats() returns void
language sql security definer set search_path = public as $$
  refresh materialized view concurrently city_quarter_stats;
  refresh materialized view concurrently district_year_stats;
$$;
revoke all on function public.refresh_stats() from public, anon, authenticated;
