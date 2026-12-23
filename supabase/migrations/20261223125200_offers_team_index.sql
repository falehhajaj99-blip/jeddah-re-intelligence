-- the few offers the team added, pinned or closed are read live on every visit
create index if not exists offers_team on public.offers (id) where org_id is null and gone is null and (source is null or loc_kind = 'manual' or status = 'closed');
