-- Projects read by hand from a developer's own site (first: Alzamiliah), and a flag to hide a project whose location is in doubt.
alter table public.projects add column if not exists hidden boolean not null default false;
alter table public.projects add column if not exists price_to numeric;
alter table public.projects add column if not exists stage text; -- 'coming-soon' | 'land-plan'; overrides the status label
create index if not exists offers_shared_newest on public.offers (created_at desc, id) where org_id is null;

insert into public.projects (source, ext_id, name_ar, name_en, lat, lng, district_ar, price_from, price_to, area_from, status, stage, start_date, marketer, units, descr, url) values
 ('alzamiliah','29','كمباوند تيجان','Tijan Compound',21.568065,39.162678,'الروضة',583000,2522000,95,'under-construction',null,'2026-01-01','الشركة الزاملية للاستثمار',
  '236 متاحة من 289: 215 شقة (583–956 ألف ر.س، 95–164 م²)، 17 ملحق دوبلكس (1.435–1.756 مليون، 262–376 م²)، 4 محلات (2.005–2.522 مليون، 163–206 م²)',
  '3 مبانٍ ومعارض على شارع الكيال. عند القراءة: 46 وحدة مباعة و7 محجوزة. بداية المشروع 2026.','https://alzamiliah.com/ar/projects/29'),
 ('alzamiliah','28','كمباوند إيلاف جدة','Elaf Jeddah Compound',21.572911,39.155222,'الروضة',585000,1120000,72,'under-construction',null,'2025-01-01','الشركة الزاملية للاستثمار',
  '68 متاحة من 159 معروضة في الجدول: 63 شقة (585 ألف–1.12 مليون ر.س، 72–160 م²)، 5 ملاحق (725 ألف–1.03 مليون، 84–145 م²)',
  '5 مبانٍ على طريق الإمام مالك. المعارض العشرة مباعة. صفحة المشروع تذكر 162 وحدة والجدول يعرض 159. بداية المشروع 2025.','https://alzamiliah.com/ar/projects/28'),
 ('alzamiliah','33','كمباوند آيفوري','Ivory Compound',21.563871,39.166209,'الروضة',null,null,100,'off-plan','coming-soon','2026-01-01','الشركة الزاملية للاستثمار',
  '259 وحدة، 100–250 م²، لم تُعلن أسعارها','10 طوابق على طريق الأمير سعود الفيصل، والحالة عند المطوّر: قريباً.','https://alzamiliah.com/ar/projects/33'),
 ('alzamiliah','32','مخطط الفيحاء','Al Faiha land plan',21.509263,39.2123,'الفيحاء',null,null,950,null,'land-plan','2025-01-01','الشركة الزاملية للاستثمار',
  '12 قطعة تجارية، 950–2,800 م²، لم تُعلن أسعارها','أراضٍ تجارية للبيع، إجمالي المخطط 17,000 م².','https://alzamiliah.com/ar/projects/32')
on conflict (source, ext_id) do update set name_ar=excluded.name_ar, name_en=excluded.name_en, lat=excluded.lat, lng=excluded.lng, price_from=excluded.price_from, price_to=excluded.price_to,
 area_from=excluded.area_from, status=excluded.status, stage=excluded.stage, units=excluded.units, descr=excluded.descr, url=excluded.url, seen_at=now();
update public.projects p set district_id = d.id from public.districts d
 where p.source='alzamiliah' and p.district_id is null and st_intersects(d.geom, st_setsrid(st_makepoint(p.lng, p.lat), 4326));
-- the page address says Riyadh while the pin is in Jeddah, with no district or price: not shown until confirmed
update public.projects set hidden = true where source='bayut' and url like '%/الرياض/%';
