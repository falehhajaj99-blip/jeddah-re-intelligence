-- Market research figures (headline numbers only, each with its link) and a daily watch for new publisher editions.
create table if not exists public.research_figures (
  id bigserial primary key,
  publisher text not null, report text not null, period text not null, published date,
  sector text not null, metric_ar text not null, metric_en text not null,
  value text not null, change text,
  url text not null, via text, grade text not null default 'B', note text,
  added_at timestamptz not null default now(),
  unique (publisher, report, metric_en)
);
create table if not exists public.source_watch (
  id text primary key, publisher text not null, name_en text not null, name_ar text not null,
  url text not null, edition_regex text, method text not null default 'auto',
  last_status int, last_edition text, edition_changed_at timestamptz, last_checked timestamptz, note text
);
alter table public.research_figures enable row level security;
alter table public.source_watch enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'research_figures' and policyname = 'read_open') then
    create policy read_open on public.research_figures for select to anon, authenticated using (true); end if;
  if not exists (select 1 from pg_policies where tablename = 'source_watch' and policyname = 'read_open') then
    create policy read_open on public.source_watch for select to anon, authenticated using (true); end if;
end $$;
grant select on public.research_figures, public.source_watch to anon, authenticated;

insert into public.source_watch(id,publisher,name_en,name_ar,url,edition_regex,method,note) values
 ('moj_mirror','MoJ (civillizard mirror)','MoJ sale deeds, quarterly files','صفقات وزارة العدل، ملفات ربعية','https://api.github.com/repos/civillizard/Saudi-Real-Estate-Data/commits?path=moj/sales&per_page=1','"date":\s*"([^"]+)"','auto','A new file is ingested the same night.'),
 ('jll_living','JLL','KSA Living Market Dynamics','JLL: ديناميكيات السوق السكني','https://www.jll.com/en-sa/insights/market-dynamics/ksa-living','\| (Q[1-4] 20[0-9]{2}) \|','auto',null),
 ('jll_office','JLL','KSA Office Market Dynamics','JLL: ديناميكيات سوق المكاتب','https://www.jll.com/en-sa/insights/market-dynamics/ksa-office','\| (Q[1-4] 20[0-9]{2}) \|','auto',null),
 ('cbre_review','CBRE','Saudi Arabia Real Estate Market Review','CBRE: مراجعة السوق العقاري السعودي','https://www.cbre.com/insights/figures/saudi-arabia-real-estate-market-review-q3-2026',null,'manual','Site blocks automated checks; reviewed by hand.'),
 ('kf_research','Knight Frank','Saudi research library','Knight Frank: أبحاث السعودية','https://www.knightfrank.com/research',null,'manual','Page renders only in a browser; reviewed by hand.'),
 ('colliers_research','Colliers','MENA research','Colliers: أبحاث الشرق الأوسط','https://www.colliers.com/en-ae/research',null,'manual','Site blocks automated checks; reviewed by hand.')
on conflict (id) do nothing;

insert into public.research_figures(publisher,report,period,published,sector,metric_ar,metric_en,value,change,url,via,grade,note) values
 ('JLL','KSA Living Market Dynamics','Q3 2026','2026-11-06','residential','حجم صفقات البيع السكنية في جدة','Jeddah residential sale volume','—','-25.8%','https://www.jll.com/en-sa/insights/market-dynamics/ksa-living',null,'B',null),
 ('JLL','KSA Living Market Dynamics','Q3 2026','2026-11-06','residential','أسعار الشقق في جدة (سنوي)','Jeddah apartment prices, year on year','—','+13.8%','https://www.jll.com/en-sa/insights/market-dynamics/ksa-living',null,'B',null),
 ('JLL','KSA Living Market Dynamics','Q3 2026','2026-11-06','residential','قيمة الصفقات السكنية في جدة','Jeddah residential transaction value','—','-5.8%','https://www.jll.com/en-sa/insights/market-dynamics/ksa-living',null,'B','Basis (year or quarter) not stated.'),
 ('JLL','KSA Living Market Dynamics','Q3 2026','2026-11-06','residential','متوسط حجم الصفقة في جدة','Jeddah average transaction size','≈ SAR 1.3m','≈ +27%','https://enterpriseam.com/ksa/2026/12/07/saudis-housing-cooldown-is-landing-on-villas-while-apartments-hold-the-market-up/','EnterpriseAM','B','SAR value reported by EnterpriseAM; the change is on the JLL page.'),
 ('JLL','KSA Living Market Dynamics','Q3 2026','2026-11-06','residential','عدد الصفقات السكنية في جدة','Jeddah residential transactions','≈ 3,100','-25.8%','https://enterpriseam.com/ksa/2026/12/07/saudis-housing-cooldown-is-landing-on-villas-while-apartments-hold-the-market-up/','EnterpriseAM','B',null),
 ('JLL','KSA Living Market Dynamics','Q3 2026','2026-11-06','residential','سعر الشقق في جدة','Jeddah apartment price','≈ SAR 4,100 /m²','+13.8%','https://enterpriseam.com/ksa/2026/12/07/saudis-housing-cooldown-is-landing-on-villas-while-apartments-hold-the-market-up/','EnterpriseAM','B',null),
 ('JLL','KSA Living Market Dynamics','Q3 2026','2026-11-06','residential','سعر الفلل في جدة','Jeddah villa price','≈ SAR 5,200','+12.1%','https://enterpriseam.com/ksa/2026/12/07/saudis-housing-cooldown-is-landing-on-villas-while-apartments-hold-the-market-up/','EnterpriseAM','C','Unit not stated in the article (probably per m²); not on the JLL summary page.'),
 ('JLL','KSA Office Market Dynamics','Q3 2026','2026-11-12','office','شغور المكاتب من الفئة أ في جدة','Jeddah Grade A office vacancy','3.8%',null,'https://www.jll.com/en-sa/insights/market-dynamics/ksa-office',null,'B','Reported as a fall; prior value not given.'),
 ('JLL','Jeddah market commentary (Arab News)','2025','2025-10-27','retail','مساحات تأجير تجزئة جديدة في جدة 2025','Jeddah new retail GLA expected in 2025','310,000 m²','> +10% of stock','https://www.arabnews.pk/node/2620448','Arab News','B',null),
 ('JLL','Jeddah market commentary (Arab News)','2025','2025-10-27','hospitality','غرف فندقية إضافية في جدة حتى 2030','Jeddah additional hotel keys by 2030','> 30,000',null,'https://www.arabnews.pk/node/2620448','Arab News','B',null),
 ('CBRE','Saudi Arabia Real Estate Market Review','Q3 2026','2026-11-24','all','أرقام جدة','Jeddah figures','None published',null,'https://www.cbre.com/insights/figures/saudi-arabia-real-estate-market-review-q3-2026',null,'B','Only a qualitative note: industrial rental growth strongest in Riyadh and Jeddah logistics hubs.')
on conflict (publisher, report, metric_en) do nothing;

create or replace function public.check_sources() returns jsonb language plpgsql security definer set search_path to 'public','extensions' as $$
declare r record; v_resp extensions.http_response; v_ed text; v_out jsonb := '{}';
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT','30');
  for r in select * from source_watch where method = 'auto' loop
    begin
      select * into v_resp from extensions.http_get(r.url);
      v_ed := case when v_resp.status = 200 then substring(v_resp.content from r.edition_regex) end;
      update source_watch set last_status = v_resp.status, last_checked = now(),
        edition_changed_at = case when v_ed is not null and v_ed is distinct from last_edition then now() else edition_changed_at end,
        last_edition = coalesce(v_ed, last_edition)
      where id = r.id;
      v_out := v_out || jsonb_build_object(r.id, coalesce(v_ed, 'HTTP ' || v_resp.status));
    exception when others then
      update source_watch set last_status = 0, last_checked = now() where id = r.id;
      v_out := v_out || jsonb_build_object(r.id, 'error');
    end;
  end loop;
  return v_out;
end $$;
revoke execute on function public.check_sources() from public, anon, authenticated;
select cron.schedule('daily-source-watch', '10 0 * * *', 'select public.check_sources()');
