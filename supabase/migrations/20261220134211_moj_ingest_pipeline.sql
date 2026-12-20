create extension if not exists http with schema extensions;

insert into public.datasets (id,name_en,name_ar,source,licence,grade,update_frequency,resolution,status,notes) values
('moj_sales','Real estate sale deeds','صكوك البيع العقارية','Ministry of Justice open data, mirrored at github.com/civillizard/Saudi-Real-Estate-Data','Open data. Commercial terms to confirm in writing before launch.','A','Quarterly','District, deed level, no coordinates','live',null),
('rega_indicators','Real estate indicators','المؤشرات العقارية','REGA real estate observatory','Terms bar commercial reuse without written approval. Needs a licence.','B','Periodic','District','licence_needed',null),
('ejar_rents','Rental contracts','عقود الإيجار','Ejar','No public dataset. Needs a data partnership.','B',null,null,'partnership_needed',null),
('gastat_rpi','Real estate price index','الرقم القياسي لأسعار العقارات','General Authority for Statistics','Public statistics with attribution.','A','Quarterly','National and regional','planned',null),
('osm_boundaries','District boundaries and roads','حدود الأحياء والطرق','OpenStreetMap','ODbL: attribution and share-alike on derived layer.','C','Continuous','Polygon','planned',null),
('zoning','Zoning and building rules','أنظمة البناء','Jeddah Municipality / Balady','Not available as a dataset.','D','Ad hoc','Plot','no_access',null),
('build_costs','Construction cost benchmarks','تكاليف البناء','To source from a cost consultant','To be licensed.','D','Semi-annual','City','to_source',null);
-- ingest function: see 20261220134827_moj_ingest_layouts.sql

