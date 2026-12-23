-- 25 offers whose own text names a district far from their pin (checked one by one, 2026-12-23): listed, not on the map.
insert into ops.offer_fix(source, ext_id, unpin, reason, old_ptype, old_district_id)
select source, ext_id, true, 'the ad''s own text names a district far from its pin', ptype, district_id from public.offers
where (source = 'aqar' and ext_id in ('6943902','6627044','6753957','6735991','6996561','6693428','6945262','6857688','7006817','6850332','6952643','6908524','6940600','6863064','7006489','6938622','6938628','6938598','6938608','6938635'))
   or (source = 'bayut' and ext_id in ('88114198','88163082','88197399','88116724','88166147'))
on conflict do nothing;
update ops.offer_fix set unpin = true, reason = reason || '; its text names a district far from its pin' where ext_id = '6857688' and not unpin;
select ops.apply_offer_fixes();
