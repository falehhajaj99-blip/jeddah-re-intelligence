-- five more districts held twice under another spelling (space, ى/ئ, "حي"/"حى" or "ال" in front)
update public.districts d set geom = x.geom, centroid = x.centroid, geom_source = x.geom_source, na_id = x.na_id, na_name_en = coalesce(d.na_name_en, x.na_name_en), name_en = coalesce(d.name_en, x.name_en)
from public.districts x where d.id = 26 and x.id = 3292 and d.geom is null;
insert into ops.district_alias(dup_id, canon_id, geom)
select v.d, v.c, x.geom from (values (3292,26),(144,131),(1654,2),(70,38),(3423,3288)) v(d,c)
join public.districts x on x.id = v.d on conflict do nothing;
insert into ops.deed_district_moves select e.ref, e.deal_date, e.district_id from public.deeds e where e.district_id in (3292,144,1654,70,3423);
update public.deeds e set district_id = a.canon_id from ops.district_alias a where e.district_id = a.dup_id;
update public.offers o set district_id = a.canon_id from ops.district_alias a where o.district_id = a.dup_id;
update public.offers o set map_district_id = a.canon_id from ops.district_alias a where o.map_district_id = a.dup_id;
update public.projects p set district_id = a.canon_id from ops.district_alias a where p.district_id = a.dup_id;
update public.districts d set geom = null, same_as = a.canon_id from ops.district_alias a where d.id = a.dup_id and d.same_as is null;
