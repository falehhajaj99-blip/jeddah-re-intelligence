create or replace function ops.scrub_offer_phones() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if new.source is not null then
    new.notes := regexp_replace(new.notes, '(\+|00|٠٠)?[ ]?(966|٩٦٦)?[ -]?[0٠]?[5٥]([ .-]?[0-9٠-٩]){8}(?![0-9٠-٩])', '', 'g');
    -- numbers split to slip past filters: one or more slashes, or one digit per line
    new.notes := regexp_replace(new.notes, '(?<![0-9٠-٩])(\+?966|٩٦٦|00966|0|٠)[\s/._-]{0,3}[5٥]([\s/._-]{0,3}[0-9٠-٩]){8}(?![0-9٠-٩])', '', 'g');
    new.notes := regexp_replace(new.notes, '(https?://)?(wa\.me|(api\.|chat\.)?whatsapp\.com)/\S*', '', 'gi');
  end if;
  return new;
end $function$;
create or replace trigger offers_scrub_phones before insert or update of notes on public.offers for each row
  when (new.notes ~ '[5٥]([\s/._-]{0,3}[0-9٠-٩]){8}' or new.notes ~* 'wa\.me|whatsapp\.com') execute function ops.scrub_offer_phones();
update public.offers set notes = notes where source is not null and (translate(notes,'٠١٢٣٤٥٦٧٨٩','0123456789') ~ '(^|\D)(\+?966|00966|0)[\s/._-]{0,3}5([\s/._-]{0,3}\d){8}(?!\d)' or notes ~* 'wa\.me|whatsapp\.com');
insert into ops.offer_fix(source, ext_id, ptype, unpin, reason, old_ptype, old_district_id)
  select source, ext_id, 'floor', false, 'the ad is now filed as a floor (roof unit), not a villa', ptype, district_id from public.offers where source = 'aqar' and ext_id = '6660794' on conflict do nothing;
insert into ops.offer_fix(source, ext_id, unpin, reason, old_ptype, old_district_id)
  select source, ext_id, true, 'the ad''s own text names a district far from its pin', ptype, district_id from public.offers
  where source = 'aqar' and ext_id in ('6728816','6725068','6701583','6700585') on conflict do nothing;
