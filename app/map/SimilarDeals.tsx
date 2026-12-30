'use client';
import Link from 'next/link';
import { dealPath } from '@/lib/mojFiles';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabaseClient';
import { median, n0, quantile } from '@/lib/format';
import Src from '@/components/Src';
import { areaDoubt, offerPpm, type Offer } from './Offers';

type Deal = { ref: string; deal_date: string; area_m2: number; price_sar: number; price_per_m2: number };
const MIN = 5; // fewer recorded deals than this and no indicative price is given
const BAND = 0.25; // similar = area within 25% of the ad's

type Found = { deals: Deal[]; from: string; err?: boolean };
const kept = new Map<string, Promise<Found>>(); // the study and the table read the same deeds once
async function find(did: number, cls: string, lo: number, hi: number): Promise<Found> {
  const last = await sb().from('deeds').select('deal_date').order('deal_date', { ascending: false }).limit(1);
  const end = (last.data?.[0] as { deal_date: string } | undefined)?.deal_date;
  if (!end) return { deals: [], from: '', err: true };
  const d = new Date(`${end}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 24);
  const from = d.toISOString().slice(0, 10);
  // the API returns at most 1,000 rows per request: keep reading until the last page, so the median covers every deal
  const all: Deal[] = [];
  for (;;) {
    const { data, error } = await sb().from('deeds').select('ref,deal_date,area_m2,price_sar,price_per_m2').eq('district_id', did).eq('property_class', cls)
      .eq('is_valid_for_pricing', true).eq('property_count', 1).gte('area_m2', lo).lte('area_m2', hi).gt('deal_date', from).order('deal_date', { ascending: false }).order('ref').range(all.length, all.length + 999);
    if (error) return { deals: [], from, err: true };
    all.push(...((data ?? []) as Deal[]));
    if ((data ?? []).length < 1000) return { deals: all, from };
  }
}

/** Recorded deeds like this ad: same district and class, area within 25%, the last 24 months of loaded data.
 *  The Ministry's files no longer say land / flat / villa, so an indicative price is given only where
 *  area tells the types apart well enough (plots, flats, floors), and the limit is stated on the card. */
export function useSimilar(o: Offer) {
  const [st, setSt] = useState<(Found & { key: string }) | null>(null);
  const area = o.area_m2 && !areaDoubt(o) ? Number(o.area_m2) : null;
  // a plot on a main street or sold as commercial is read against commercial deeds only
  const cls = o.ptype === 'commercial' || (o.ptype === 'land' && (o.gp === 'm' || o.gp === 'c' || o.land_use === 'تجاري')) ? 'commercial' : 'residential';
  const lo = area ? Math.round(area * (1 - BAND)) : 0, hi = area ? Math.round(area * (1 + BAND)) : 0, did = o.district_id;
  const key = `${did}|${cls}|${lo}|${hi}`;
  // deeds do not say where a plot stands, so they give no price for one on the sea or a main street
  const front = o.ptype === 'land' && !!o.gp && o.gp !== 'i';
  const priced = (o.ptype === 'land' && !front) || o.ptype === 'apartment' || o.ptype === 'floor';
  useEffect(() => {
    if (!area || !did) return;
    let live = true;
    const p = kept.get(key) ?? find(did, cls, lo, hi).catch((): Found => ({ deals: [], from: '', err: true }));
    kept.set(key, p);
    p.then((r) => { if (r.err) kept.delete(key); if (live) setSt({ ...r, key }); });
    return () => { live = false; };
  }, [key, did, area, cls, lo, hi]);
  return { st: st?.key === key ? st : null, area, cls, lo, hi, front, priced };
}

/** The middle half of the similar deals, or only their number when there are too few to use. */
export const spread = (deals: { price_per_m2: number }[]): { n: number; q1: number; med: number; q3: number } | { n: number } => {
  if (deals.length < MIN) return { n: deals.length };
  const x = deals.map((d) => Number(d.price_per_m2));
  return { n: x.length, q1: quantile(x, 0.25)!, med: median(x)!, q3: quantile(x, 0.75)! };
};

export default function SimilarDeals({ o, ar }: { o: Offer; ar: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const { st, area, cls, lo, hi, front, priced } = useSimilar(o);
  if (!area || !o.district_id) return null;
  const box = (body: React.ReactNode) => <div className="ofacts sdeals"><h4>{T('الصفقات المشابهة المسجلة', 'Similar recorded deals')}</h4>{body}</div>;
  if (!st) return box(<p className="note muted">{T('جارٍ البحث في الصكوك…', 'Searching the deeds…')}</p>);
  if (st.err) return box(<p className="note err">{T('تعذّر تحميل الصفقات. أعد فتح العرض للمحاولة.', 'Could not load the deals. Reopen the offer to try again.')}</p>);
  const { deals } = st;
  const crit = T(`الحي نفسه، مساحة ${n0(lo)}–${n0(hi)} م²، منذ ${st.from}`, `Same district, ${n0(lo)}–${n0(hi)} m², since ${st.from}`);
  if (deals.length < MIN) return box(<p className="note">{T(`وجدنا ${deals.length} صفقات فقط (${crit})، وهي أقل من أن نبني عليها سعراً استرشادياً.`, `Only ${deals.length} deals found (${crit}), too few for an indicative price.`)}</p>);

  const ppms = deals.map((d) => Number(d.price_per_m2));
  const med = median(ppms)!, q1 = quantile(ppms, 0.25)!, q3 = quantile(ppms, 0.75)!;
  const ask = offerPpm(o); const gap = priced && ask ? (ask / med - 1) * 100 : null;
  const m = (v: number) => (v / 1e6).toFixed(2);
  return box(<>
    <dl>
      <div><dt>{T('عدد الصفقات', 'Deals')}</dt><dd>{n0(deals.length)}</dd></div>
      <div><dt>{T('وسيط سعر المتر', 'Median SAR/m²')}</dt><dd>{n0(med)}</dd></div>
      {priced && <div><dt>{T('السعر الاسترشادي', 'Indicative price')}</dt><dd>{T(`${m(med * area)} مليون ر.س`, `SAR ${m(med * area)}m`)}</dd></div>}
      {priced && <div><dt>{T('المدى المعتاد', 'Usual range')}</dt><dd>{T(`${m(q1 * area)} إلى ${m(q3 * area)} مليون`, `${m(q1 * area)} to ${m(q3 * area)}m`)}</dd></div>}
    </dl>
    {front && <p className="note">{T('هذه صفقات من الحي كله ولا يُعرف شارع كل منها، فلا نبني عليها سعراً لهذه الأرض. راجع جدول أسعار الأراضي حسب الموقع.', 'These deals come from the whole district and their streets are unknown, so no price is drawn from them for this plot. See the table of land prices by position.')}</p>}
    {o.ptype === 'apartment' && o.gp === 's' && <p className="note">{T('الشقة قريبة من البحر، والصفقات المشابهة قد تكون داخلية، فالسعر الاسترشادي أقل دقة هنا.', 'This flat is near the sea while similar deals may be inland, so the indicative price is less exact here.')}</p>}
    {gap != null && <p className={`note ${gap <= 0 ? 'up' : 'down'}`}>{Math.abs(gap) < 1 ? T('السعر المطلوب يساوي وسيط الصفقات المشابهة تقريباً.', 'The asking price is about the median of similar deals.')
      : T(`السعر المطلوب ${gap > 0 ? 'أعلى' : 'أقل'} من وسيط الصفقات المشابهة بنسبة ${Math.abs(gap).toFixed(0)}%.`, `Asking price is ${Math.abs(gap).toFixed(0)}% ${gap > 0 ? 'above' : 'below'} the median of similar deals.`)}</p>}
    <table className="t"><thead><tr><th>{T('التاريخ', 'Date')}</th><th className="num">{T('م²', 'm²')}</th><th className="num">{T('السعر', 'Price')}</th><th className="num">{T('ر.س/م²', 'SAR/m²')}</th></tr></thead>
      <tbody>{deals.slice(0, 5).map((d) => <tr key={d.ref}><td><bdi dir="ltr">{d.deal_date}</bdi><small><Link href={dealPath(d)}>{T('المرجع', 'Ref.')} <bdi dir="ltr">{d.ref}</bdi></Link></small></td><td className="num">{n0(d.area_m2)}</td><td className="num">{n0(d.price_sar)}</td><td className="num">{n0(d.price_per_m2)}</td></tr>)}</tbody></table>
    <p className="note muted">{crit}. {priced ? T('السعر الاسترشادي = وسيط سعر المتر × مساحة الإعلان. ', 'Indicative price = median SAR/m² × the ad’s area. ') : ''}
      {T('الصكوك لا تحدد نوع العقار، فقد تختلط الأراضي بالشقق والفلل. ليس تقييماً معتمداً.', 'The deeds do not state property type, so plots, flats and villas may be mixed. Not a certified valuation.')}</p>
    <Link className="btn ghost" href={`/transactions?district=${o.district_id}&cls=${cls}&min=${lo}&max=${hi}&from=${st.from}`}>{T('عرض كل الصفقات المشابهة', 'See all similar deals')}</Link>
    <Src k="calc" ar={ar} />
  </>);
}
