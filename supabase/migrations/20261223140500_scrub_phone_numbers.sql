-- no broker phone numbers from imported ads, in Latin or Arabic digits, however they arrive
create or replace function ops.scrub_offer_phones() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.source is not null then
    new.notes := regexp_replace(new.notes, '(\+|00|٠٠)?[ ]?(966|٩٦٦)?[ -]?[0٠]?[5٥]([ .-]?[0-9٠-٩]){8}(?![0-9٠-٩])', '', 'g') ;
  end if;
  return new;
end $$;
create or replace trigger offers_scrub_phones before insert or update of notes on public.offers for each row
  when (new.notes ~ '[5٥]([ .-]?[0-9٠-٩]){8}') execute function ops.scrub_offer_phones();
