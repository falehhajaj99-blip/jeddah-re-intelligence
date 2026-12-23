-- the folded ad text is stored ready, so a search only compares it (folding 20,000 texts per search could reach the 3 s limit)
create table ops.offer_text (id uuid primary key references public.offers(id) on delete cascade, t text not null);
insert into ops.offer_text select id, public.ar_fold(coalesce(title,'')||' '||coalesce(notes,'')) from public.offers;
create index offer_text_trgm on ops.offer_text using gin (t extensions.gin_trgm_ops);
create or replace function ops.sync_offer_text() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  insert into ops.offer_text values (new.id, public.ar_fold(coalesce(new.title,'')||' '||coalesce(new.notes,'')))
  on conflict (id) do update set t = excluded.t where offer_text.t is distinct from excluded.t;
  return null;
end $$;
create trigger offer_text_sync after insert or update of title, notes on public.offers for each row execute function ops.sync_offer_text();

create or replace function public.search_offers(q text) returns uuid[] language plpgsql stable security definer set search_path to 'public', 'extensions' as $$
declare ws text[]; r uuid[];
begin
  select array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%' order by length(w) desc) into ws
    from (select distinct w from unnest(regexp_split_to_array(trim(public.ar_fold(left(q, 100))), '\s+')) w where w <> '') x;
  if ws is null then return '{}'; end if;
  -- the longest word goes through the index, the rest filter what it finds; only open offers everyone may read
  execute format('select array_agg(o.id) from ops.offer_text x join public.offers o using (id) where o.org_id is null and o.gone is null and x.t like %L and x.t like all ($1)', ws[1]) into r using ws;
  return coalesce(r, '{}');
end $$;
