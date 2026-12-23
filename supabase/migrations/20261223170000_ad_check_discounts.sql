-- a discounted ad shows the old price first and the current one after it: keep the current price
create or replace function ops.ad_check_discount() returns trigger language plpgsql as $$
declare p text := (regexp_match(new.body, '^([0-9][0-9,.]*)\n§\nريال\nخصم\n'))[1];
begin
  if p is not null then
    new.price_sar := replace(p, ',', '')::numeric;
    new.body := regexp_replace(new.body, '^[0-9][0-9,.]*\n§\nريال\nخصم\n([0-9.]*\n)?(%\n)?', '');
  end if;
  return new;
end $$;
create or replace trigger ad_check_discount before insert or update on ops.ad_check for each row execute function ops.ad_check_discount();
update ops.ad_check set body = body where body ~ '^[0-9][0-9,.]*\n§\nريال\nخصم\n';
