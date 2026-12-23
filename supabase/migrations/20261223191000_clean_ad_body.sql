-- Aqar's own page wording ("بخاطرك تتملك العقار؟", the discount badge, the pin note) is not the advertiser's text.
create or replace function ops.clean_ad_body(t text) returns text language sql immutable set search_path to '' as $$
  select regexp_replace(coalesce(t, ''), '^((موقع دقيق|قام المعلن بتأكيد موقع[^\n]*|بخاطرك تتملك العقار؟|§\nريال\nخصم\n%|ريال\nخصم\n%|خصم\n%)(\n|$))*', '')
$$;

create or replace function ops.apply_ad_check() returns json language plpgsql security definer set search_path to 'public', 'ops' as $function$
declare a int; b int;
begin
  update offers o set gone = case c.state when 'not_found' then 'deleted' else c.state end, gone_at = c.checked_at
    from ops.ad_check c where c.source = o.source and c.ext_id = o.ext_id and o.gone is null and c.state in ('deleted','closed','licence_expired','not_found') and c.checked_at >= coalesce(o.seen_at, '-infinity');
  get diagnostics a = row_count;
  update offers o set gone = null, gone_at = null, price_sar = case when c.price_sar >= 1000 then c.price_sar end, area_m2 = c.area_m2, loc_sure = c.loc_confirmed, seen_at = c.checked_at,
      notes = rtrim(left(split_part(o.title, ' (مسجلة في الإعلان', 1) || E'\n' || ops.clean_ad_body(c.body), 1700), E'\n')
    from ops.ad_check c where c.source = o.source and c.ext_id = o.ext_id and c.state = 'live' and c.checked_at > coalesce(o.seen_at, '-infinity');
  get diagnostics b = row_count;
  return json_build_object('gone', a, 'refreshed', b);
end $function$;

update offers o set notes = rtrim(split_part(o.notes, E'\n', 1) || E'\n' || ops.clean_ad_body(substr(o.notes, strpos(o.notes, E'\n') + 1)), E'\n')
  where o.source = 'aqar' and o.notes ~ E'\n(موقع دقيق|قام المعلن بتأكيد موقع[^\n]*|بخاطرك تتملك العقار؟|§\nريال\nخصم\n%)(\n|$)' and strpos(o.notes, E'\n') > 0;
