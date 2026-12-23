-- the advertiser says in the ad that the pin is not accurate: list the ad, but do not put it on the map
create or replace function ops.says_inexact(t text) returns boolean language sql immutable as $$
  with x as (select public.ar_fold(regexp_replace(t, '\s+', ' ', 'g')) f)
  select f ~ '(موق+ع|لوكيشن|لوكشن|دبوس|خريطه|احداثي)[^ ]*( [^ .]+){0,3} (غير|ليس|ليست|مو|مب|مهو|مش) (دقيق|صحيح|محدد|مضبوط)' or f ~ '(موق+ع|لوكيشن|لوكشن|دبوس)[^ ]*( [^ .]+){0,2} (تقريبي|تقريبيا|خاطي|خاطئ|عشوائي)' from x $$;
create or replace function ops.apply_offer_fixes() returns json language plpgsql security definer set search_path to 'public', 'ops' as $function$
declare a int; b int; c int; d int;
begin
  update offers o set loc_kind = 'district', loc_approx = true, map_district_id = null
   where o.lat is not null and coalesce(o.loc_kind,'pin') = 'pin' and ops.default_pin(o.source, o.lat, o.lng);
  get diagnostics a = row_count;
  update offers o set loc_kind = 'district', loc_approx = true, map_district_id = null from ops.offer_fix f
   where f.unpin and o.source = f.source and o.ext_id = f.ext_id and coalesce(o.loc_kind,'pin') = 'pin';
  get diagnostics b = row_count;
  update offers o set loc_kind = 'district', loc_approx = true, map_district_id = null
   where o.source is not null and coalesce(o.loc_kind,'pin') = 'pin' and o.notes ~ '(دقيق|صحيح|محدد|مضبوط|تقريب|خاط|عشوائ)' and ops.says_inexact(o.notes);
  get diagnostics d = row_count;
  update offers o set ptype = coalesce(f.ptype, o.ptype), district_id = coalesce(f.district_id, o.district_id) from ops.offer_fix f
   where o.source = f.source and o.ext_id = f.ext_id and (f.ptype is distinct from o.ptype and f.ptype is not null or f.district_id is distinct from o.district_id and f.district_id is not null);
  get diagnostics c = row_count;
  return json_build_object('default_points', a, 'unpinned', b, 'stated_inexact', d, 'corrected', c);
end $function$;
