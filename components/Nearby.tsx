'use client';
import Link from 'next/link';
import { dealPath } from '@/lib/mojFiles';
import { useEffect, useMemo, useState } from 'react';
import { sb } from '@/lib/supabaseClient';
import { n0 } from '@/lib/format';
import { useOffers, type Offer } from '@/app/map/Offers';
import type { AxisKey } from '@/lib/zoning';
import { MAIN_STREET, posName, type Pos } from '@/lib/landPrices';
import { areaBand, dealClasses, dealsFrom, nearbyAds, NEAR_DEALS, NEAR_M, type NearAd } from '@/lib/nearby';

type Deal = { ref: string; deal_date: string; area_m2: number; price_sar: number; price_per_m2: number; property_class: string; property_count: number | null };
type Cls = ReturnType<typeof dealClasses>[number];
type Axes = typeof import('@/lib/axes');

/** Price evidence around one plot, of its own kind only: main street, back row, commercial and residential are kept apart.
 *  The ads and the deeds themselves, one per row, with no figure drawn from them. `ax` is the road it is on or behind. */
export default function Nearby({ lng, lat, did, district, area, pos, ax, ar }: { lng: number; lat: number; did: number | null; district: string | null; area: number | null; pos: Pos; ax: AxisKey | null; ar: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const { offers, loaded, err } = useOffers();
  const [axes, setAxes] = useState<Axes | null>(null);
  useEffect(() => { let live = true; import('@/lib/axes').then((m) => { if (live) setAxes(m); }); return () => { live = false; }; }, []);
  const road = axes && ax && (pos === 'm' || pos === 'b') ? axes.roadOf(ax, ar) : null;
  const ads = useMemo(() => (axes ? nearbyAds<Offer>(offers, [lng, lat], pos, road, (o) => {
    const k = pos === 'm' ? (o.gx as AxisKey | null | undefined) : axes.behindAxis(o) ?? axes.nearAxes(o.lng!, o.lat!, () => 400)[0]?.k;
    return k ? axes.roadOf(k, ar) : null;
  }) : null), [offers, axes, lng, lat, pos, road, ar]);
  const [lo, hi] = area ? areaBand(area) : [0, 0];
  const key = `${did}|${lo}|${hi}|${pos}`;
  const [st, setSt] = useState<{ key: string; by: { cls: Cls; deals: Deal[]; n: number }[]; from: string; err?: boolean } | null>(null);
  useEffect(() => {
    const classes = dealClasses(pos);
    if (!did || !hi || !classes.length) return; let live = true;
    // wait until the person stops typing the area
    const t = setTimeout(async () => {
      const last = await sb().from('deeds').select('deal_date').order('deal_date', { ascending: false }).limit(1);
      const end = (last.data?.[0] as { deal_date: string } | undefined)?.deal_date;
      if (!end) { if (live) setSt({ key, by: [], from: '', err: true }); return; }
      const from = dealsFrom(end);
      const res = await Promise.all(classes.map((c) => sb().from('deeds').select('ref,deal_date,area_m2,price_sar,price_per_m2,property_class,property_count', { count: 'exact' }).eq('district_id', did).eq('property_class', c)
        .eq('is_valid_for_pricing', true).gte('area_m2', lo).lte('area_m2', hi).gte('deal_date', from).order('deal_date', { ascending: false }).order('ref').limit(NEAR_DEALS)));
      if (live) setSt({ key, by: res.map((r, i) => ({ cls: classes[i], deals: (r.data ?? []) as Deal[], n: r.count ?? 0 })), from, err: res.some((r) => !!r.error) });
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [key, did, lo, hi, pos]);
  const now = st?.key === key ? st : null;
  const dist = (d: number) => (d < 1000 ? `${n0(d)} ${T('م', 'm')}` : `${(d / 1000).toFixed(1)} ${T('كم', 'km')}`);
  // one deed can cover several plots; its area and price are the totals
  const plots = (n: number | null) => (!n || n < 2 ? '' : ar ? `${n === 2 ? 'قطعتان' : n <= 10 ? `${n} قطع` : `${n} قطعة`} في صك واحد` : `${n} plots in one deed`);
  const where = district ?? T('الحي', 'the district');
  const own = pos === 'm' ? (road ? T(`عروض على ${road}`, `Ads on ${road}`) : T(`عروض على شوارع بعرض ${MAIN_STREET} م فأكثر`, `Ads on streets of ${MAIN_STREET} m or more`))
    : pos === 'b' ? T(`عروض ظهير ${road ?? 'المحور'}`, `Ads behind ${road ?? 'the main road'}`)
    : pos === 's' ? T('عروض على البحر أو الكورنيش', 'Ads on the sea or Corniche')
    : pos === 'c' ? T('عروض أراضٍ تجارية داخل الأحياء', 'Commercial plots inside districts') : T('عروض أراضٍ سكنية داخل الأحياء', 'Residential plots inside districts');
  const table = (x: NearAd[], names: boolean) => (
    <table className="t lpt"><thead><tr><th>{T('البعد', 'Distance')}</th><th className="num">{T('المساحة م²', 'Area m²')}</th><th className="num">{T('السعر المطلوب', 'Asking')}</th></tr></thead>
      <tbody>{x.map((a) => <tr key={a.id}><td>{dist(a.d)}{names && a.road && <small>{a.road}</small>}<small>{a.url ? <a href={a.url} target="_blank" rel="noreferrer">{T('الإعلان ↗', 'Ad ↗')}</a> : T('إدخال الفريق', 'Team entry')}</small></td><td className="num">{n0(a.area)}</td><td className="num"><b>{n0(a.ppm)}</b>{a.seen && <small><bdi dir="ltr">{a.seen}</bdi></small>}</td></tr>)}</tbody></table>);

  return (
    <div className="ofacts nearby">
      <h4>{T('العروض والصفقات المماثلة، ر.س/م²', 'Like-for-like ads and deals, SAR/m²')}</h4>
      <div className="ph">{own}</div>
      {err ? <p className="note err">{T('تعذّر تحميل العروض. أعد فتح الفحص للمحاولة.', 'Could not load the ads. Reopen the plot check to try again.')}</p>
        : !loaded || !ads ? <p className="note muted">{T('جارٍ تحميل العروض…', 'Loading ads…')}</p>
        : <>
          {ads.same.length ? table(ads.same, false) : <p className="note">{road ? T('لا يوجد عرض مؤكد الموقع على هذا الطريق بالوصف نفسه حالياً.', 'No ad with a confirmed spot of this kind on this road now.')
            : T(`لا يوجد عرض مؤكد الموقع بهذا الوصف ضمن ${NEAR_M / 1000} كم.`, `No ad with a confirmed spot of this kind within ${NEAR_M / 1000} km.`)}</p>}
          {ads.other.length > 0 && <><div className="ph">{pos === 'b' ? T('ظهير طرق رئيسية أخرى قريبة', 'Behind other main roads nearby') : T('على طرق رئيسية أخرى قريبة', 'On other main roads nearby')}</div>{table(ads.other, true)}</>}
        </>}

      {pos === 'b' ? <>
        <div className="ph">{T('الصفقات المسجلة', 'Recorded deals')}</div>
        <p className="note">{T(`الصك لا يذكر موقع القطعة، فلا يمكن معرفة صفقات الظهير وحدها. لا نعرض صفقات ${where} للمقارنة لأن معظمها قد يكون من داخل الحي.`, `A deed does not say where the plot stands, so back-row deals cannot be told apart. Deals of ${where} are not listed for comparison because most may be from inside it.`)}</p>
      </> : !did ? <p className="note">{T('الموقع خارج الأحياء المعروفة.', 'The spot is outside the known districts.')}</p>
        : !area ? <p className="note">{T('أدخل مساحة الأرض لعرض صفقات بمساحة قريبة.', 'Enter the plot area to see deals of a similar size.')}</p>
        : !now ? <p className="note muted">{T('جارٍ البحث في الصكوك…', 'Searching the deeds…')}</p>
        : now.err ? <p className="note err">{T('تعذّر تحميل الصفقات. أعد فتح الفحص للمحاولة.', 'Could not load the deals. Reopen the plot check to try again.')}</p>
        : now.by.map((g) => <div key={g.cls}>
          <div className="ph">{g.cls === 'commercial' ? T(`الصفقات التجارية المسجلة في ${where}`, `Recorded commercial deals in ${where}`) : T(`الصفقات السكنية المسجلة في ${where}`, `Recorded residential deals in ${where}`)}</div>
          {!g.deals.length ? <p className="note">{T(`لا توجد صفقة بين ${n0(lo)} و${n0(hi)} م² منذ ${now.from}.`, `No deal of ${n0(lo)}–${n0(hi)} m² since ${now.from}.`)}</p>
            : <table className="t lpt"><thead><tr><th>{T('التاريخ', 'Date')}</th><th className="num">{T('المساحة م²', 'Area m²')}</th><th className="num">{T('سعر الصفقة', 'Deal price')}</th></tr></thead>
              <tbody>{g.deals.map((d) => <tr key={d.ref}><td><bdi dir="ltr">{d.deal_date}</bdi>{plots(d.property_count) && <small>{plots(d.property_count)}</small>}<small><Link href={dealPath(d)}>{T('المرجع', 'Ref.')} <bdi dir="ltr">{d.ref}</bdi></Link></small></td><td className="num">{n0(d.area_m2)}</td><td className="num"><b>{n0(d.price_per_m2)}</b></td></tr>)}</tbody></table>}
          {g.n > g.deals.length && <Link className="btn ghost" href={`/transactions?district=${did}&cls=${g.cls}&min=${lo}&max=${hi}&from=${now.from}`}>{T('عرض كل هذه الصفقات', 'See all of these deals')}</Link>}
        </div>)}
      {pos !== 'b' && <p className="note">{pos === 'i'
        ? T('التصنيف السكني من الصك نفسه. الصك يذكر الحي ولا يذكر الشارع، فقد تكون بينها أرض على شارع رئيسي.', 'The residential class is the deed’s own. A deed names the district, not the street, so a plot on a main street may be among them.')
        : T('التصنيف من الصك نفسه، والصك يذكر الحي ولا يذكر الشارع. لا تعتمد أي صفقة سعراً لهذه الأرض قبل معرفة موقعها.', 'The class is the deed’s own, and a deed names the district, not the street. Do not take any deal as a price for this plot before its spot is known.')}</p>}
      <p className="note muted">{T('كل سطر عرض أو صفقة كما نُشرت، بلا متوسط ولا تقدير. أسعار العروض مطلوبة وليست أسعار بيع.', 'Each row is one ad or deal as published, with no average and no estimate. Ad prices are asked, not paid.')}</p>
    </div>
  );
}
