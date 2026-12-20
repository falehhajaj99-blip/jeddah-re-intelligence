-- Price per m² is price ÷ area for every deed with an area, including multi-property deeds
-- (MoJ area is the deed's total area; implied median 2,526 vs 2,408 SAR/m² for single deeds).
-- Multi-property deeds with a plausible price per m² now count in statistics; implausible ones stay flagged.
-- ingest_moj_quarter() was patched in place with the same rules (see live definition).
update deeds set price_per_m2 = round(price_sar / area_m2, 2) where price_per_m2 is null and area_m2 > 0;
update deeds set is_valid_for_pricing = true, quality_flag = null
 where quality_flag = 'multi_property' and area_m2 > 50 and price_sar > 10000 and price_sar / area_m2 between 100 and 60000;
select refresh_stats();
create or replace function public.district_geom(p_id int) returns json language sql stable set search_path to 'public','extensions' as $$
  select json_build_object('type','Feature','id',id,'geometry', st_asgeojson(st_simplifypreservetopology(geom, 0.00005), 6)::json,
    'properties', json_build_object('id',id,'ar',name_ar,'en',coalesce(name_en,name_ar)))
  from districts where id = p_id and geom is not null
$$;
grant execute on function public.district_geom(int) to anon, authenticated;
