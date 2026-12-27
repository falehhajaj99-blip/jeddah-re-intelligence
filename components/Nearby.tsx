'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { sb } from '@/lib/supabaseClient';
import { n0 } from '@/lib/format';
import { useOffers } from '@/app/map/Offers';
import { posName, type Pos } from '@/lib/landPrices';
import { areaBand, dealsFrom, nearbyAds, NEAR_DEALS, NEAR_M } from '@/lib/nearby';

type Deal = { ref: string; deal_date: string; area_m2: number; price_sar: number; price_per_m2: number; property_class: string; property_count: number | null };

/** Price evidence around one plot: the ads and the deeds themselves, one per row, with no figure drawn from them. */
export default function Nearby({ lng, lat, did, district, area, pos, ar }: { lng: number; lat: number; did: number | null; district: string | null; area: number | null; pos: Pos; ar: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const { offers, loaded, err } = useOffers();
  const ads = useMemo(() => nearbyAds(offers, [lng, lat], pos), [offers, lng, lat, pos]);
  const [lo, hi] = area ? areaBand(area) : [0, 0];
  const key = `${did}|${lo}|${hi}`;
  const [st, setSt] = useState<{ key: string; deals: Deal[]; n: number; from: string; err?: boolean } | null>(null);
  useEffect(() => {
    if (!did || !hi) return; let live = true;
    // wait until the person stops typing the area
    const t = setTimeout(async () => {
      const last = await sb().from('deeds').select('deal_date').order('deal_date', { ascending: false }).limit(1);
      const end = (last.data?.[0] as { deal_date: string } | undefined)?.deal_date;
      if (!end) { if (live) setSt({ key, deals: [], n: 0, from: '', err: true }); return; }
      const from = dealsFrom(end);
      const { data, count, error } = await sb().from('deeds').select('ref,deal_date,area_m2,price_sar,price_per_m2,property_class,property_count', { count: 'exact' }).eq('district_id', did)
        .eq('is_valid_for_pricing', true).gte('area_m2', lo).lte('area_m2', hi).gte('deal_date', from).order('deal_date', { ascending: false }).order('ref').limit(NEAR_DEALS);
      if (live) setSt({ key, deals: (data ?? []) as Deal[], n: count ?? 0, from, err: !!error });
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [key, did, lo, hi]);
  const now = st?.key === key ? st : null;
  const dist = (d: number) => (d < 1000 ? `${n0(d)} ${T('م', 'm')}` : `${(d / 1000).toFixed(1)} ${T('كم', 'km')}`);
  // one deed can cover several plots; its area and price are the totals
  const plots = (n: number | null) => (!n || n < 2 ? '' : ar ? ` · ${n === 2 ? 'قطعتان' : n <= 10 ? `${n} قطع` : `${n} قطعة`} في صك واحد` : ` · ${n} plots in one deed`);
  const cls = (c: string) => (c === 'commercial' ? T('تجاري', 'Commercial') : c === 'agricultural' ? T('زراعي', 'Agricultural') : T('سكني', 'Residential'));

  return (
    <div className="ofacts nearby">
      <h4>{T('العروض والصفقات المجاورة، ر.س/م²', 'Neighbouring ads and deals, SAR/m²')}</h4>
      <div className="ph">{T(`أقرب عروض الأراضي (${posName(pos, true)})`, `Nearest land ads (${posName(pos, false).toLowerCase()})`)}</div>
      {!loaded ? <p className="note muted">{T('جارٍ تحميل العروض…', 'Loading ads…')}</p>
        : err ? <p className="note err">{T('تعذّر تحميل العروض. أعد فتح الفحص للمحاولة.', 'Could not load the ads. Reopen the plot check to try again.')}</p>
        : !ads.length ? <p className="note">{T(`لا يوجد عرض أرض مؤكد الموقع بهذا الوصف ضمن ${NEAR_M / 1000} كم.`, `No land ad with a confirmed spot like this one within ${NEAR_M / 1000} km.`)}</p>
        : <table className="t lpt"><thead><tr><th>{T('البعد', 'Distance')}</th><th className="num">{T('المساحة م²', 'Area m²')}</th><th className="num">{T('السعر المطلوب', 'Asking')}</th></tr></thead>
          <tbody>{ads.map((a) => <tr key={a.id}><td>{dist(a.d)}<small>{a.url ? <a href={a.url} target="_blank" rel="noreferrer">{T('الإعلان ↗', 'Ad ↗')}</a> : T('إدخال الفريق', 'Team entry')}</small></td><td className="num">{n0(a.area)}</td><td className="num"><b>{n0(a.ppm)}</b>{a.seen && <small><bdi dir="ltr">{a.seen}</bdi></small>}</td></tr>)}</tbody></table>}

      <div className="ph">{T(`أحدث الصفقات المسجلة في ${district ?? 'الحي'}`, `Latest recorded deals in ${district ?? 'the district'}`)}</div>
      {!did ? <p className="note">{T('الموقع خارج الأحياء المعروفة.', 'The spot is outside the known districts.')}</p>
        : !area ? <p className="note">{T('أدخل مساحة الأرض لعرض صفقات بمساحة قريبة.', 'Enter the plot area to see deals of a similar size.')}</p>
        : !now ? <p className="note muted">{T('جارٍ البحث في الصكوك…', 'Searching the deeds…')}</p>
        : now.err ? <p className="note err">{T('تعذّر تحميل الصفقات. أعد فتح الفحص للمحاولة.', 'Could not load the deals. Reopen the plot check to try again.')}</p>
        : !now.deals.length ? <p className="note">{T(`لا توجد صفقة مسجلة بين ${n0(lo)} و${n0(hi)} م² منذ ${now.from}.`, `No recorded deal of ${n0(lo)}–${n0(hi)} m² since ${now.from}.`)}</p>
        : <>
          <table className="t lpt"><thead><tr><th>{T('التاريخ', 'Date')}</th><th className="num">{T('المساحة م²', 'Area m²')}</th><th className="num">{T('سعر الصفقة', 'Deal price')}</th></tr></thead>
            <tbody>{now.deals.map((d) => <tr key={d.ref}><td><bdi dir="ltr">{d.deal_date}</bdi><small>{cls(d.property_class)}{plots(d.property_count)}</small><small><Link href={`/transactions?ref=${d.ref}&from=${d.deal_date}`}>{T('المرجع', 'Ref.')} <bdi dir="ltr">{d.ref}</bdi></Link></small></td><td className="num">{n0(d.area_m2)}</td><td className="num"><b>{n0(d.price_per_m2)}</b></td></tr>)}</tbody></table>
          {now.n > now.deals.length && <Link className="btn ghost" href={`/transactions?district=${did}&min=${lo}&max=${hi}&from=${now.from}`}>{T('عرض كل هذه الصفقات', 'See all of these deals')}</Link>}
        </>}
      <p className="note">{pos === 'i'
        ? T('الصك يذكر الحي ولا يذكر موقع القطعة ولا نوع العقار، فهذه صفقات الحي كله وليست أقرب الصفقات إلى الأرض.', 'A deed names the district, not the plot’s spot or type, so these are deals from the whole district, not the nearest ones.')
        : T('الصك يذكر الحي ولا يذكر موقع القطعة ولا نوع العقار، فلا يُعرف أي هذه الصفقات على الواجهة. لا تعتمدها سعراً لأرض على الواجهة قبل معرفة موقعها.', 'A deed names the district, not the plot’s spot or type, so it is unknown which of these deals are on the frontage. Do not take them as a frontage price before their spot is known.')}</p>
      <p className="note muted">{T('كل سطر عرض أو صفقة كما نُشرت، بلا متوسط ولا تقدير. أسعار العروض مطلوبة وليست أسعار بيع.', 'Each row is one ad or deal as published, with no average and no estimate. Ad prices are asked, not paid.')}</p>
    </div>
  );
}
