-- Offers without sign-in (user, 2026-12-21: internal platform, no login).
-- Shared offers have org_id null; org-scoped rows keep their member-only policies.
alter table public.offers alter column org_id drop not null;
alter table public.offers alter column created_by drop not null;
create policy "open offers read" on public.offers for select to anon, authenticated using (org_id is null);
create policy "open offers add" on public.offers for insert to anon, authenticated with check (org_id is null);
create policy "open offers update" on public.offers for update to anon, authenticated using (org_id is null) with check (org_id is null);
create policy "open offers remove" on public.offers for delete to anon, authenticated using (org_id is null);
grant select, insert, update, delete on public.offers to anon;
