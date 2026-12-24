-- A yield needs 50 apartment sales: with 30-45 the seafront districts mix old blocks sold with new towers let (Al Shati showed 7.5%).
-- "حكومى": its deeds are apartments in town, while the only polygon of that name is empty land 25 km inland, so no location figure.
-- Distances themselves are loaded from public/geo/district-location.json.
do $$ declare s text := pg_get_viewdef('public.district_scores'::regclass); n text; begin
  n := regexp_replace(s, '\((i_?1?)\.gross_yield IS NOT NULL\)', '(\1.gross_yield IS NOT NULL AND \1.apt_n >= 50)');
  if n = s then raise exception 'yield rule not found'; end if;
  s := n;
  n := regexp_replace(s, '\(l\.na_id = (t_?\d*)\.na_id\)', '(l.na_id = \1.na_id AND l.na_id <> ''10200018155'')');
  if n = s then raise exception 'location rule not found'; end if;
  execute 'create or replace view public.district_scores as ' || n;
end $$;
create or replace function public.refresh_stats() returns void language sql security definer set search_path to 'public' as $$
  refresh materialized view concurrently city_quarter_stats;
  refresh materialized view concurrently district_year_stats;
  refresh materialized view concurrently district_period_stats;
  refresh materialized view concurrently page_facts;
  refresh materialized view concurrently district_income; -- reads data_status, itself in page_facts
  refresh materialized view concurrently page_facts;      -- again, for the score on the map
$$;
select refresh_stats();
