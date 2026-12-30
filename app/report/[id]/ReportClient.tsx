'use client';
import Link from 'next/link';
import { OfferFacts, areaText, figureNotes, locKind, locNote, offerPpm, type Offer } from '@/app/map/Offers';
import OfferRules from '@/app/map/OfferRules';
import SimilarDeals from '@/app/map/SimilarDeals';
import AdStudy, { useStudy } from '@/app/map/AdStudy';
import LandPrices from '@/components/LandPrices';
import { landDistrict, type LandData } from '@/lib/landPrices';
import Src from '@/components/Src';
import { n0, qName } from '@/lib/format';
import { PTYPES } from '@/lib/listing';

export type Quarter = { quarter: string; deals: number; median: number | null; p25: number | null; p75: number | null; value_sar: number };
const MIN = 5; // a quarter with fewer deals shows no median

/** One-page printable report for an offer: ad facts, similar recorded deals, building rules, district trend, sources. */
export default function ReportClient({ ar, o, land, district, cls, trend, today }: { ar: boolean; o: Offer; land: LandData | null; district: string | null; cls: string; trend: Quarter[]; today: string }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const pt = PTYPES.find((x) => x.k === o.ptype);
  const ppm = offerPpm(o);
  const study = useStudy(o, ar, land, today);
  const k = locKind(o); const pinned = (k === 'pin' || k === 'manual') && o.lat != null && o.lng != null;
  const max = Math.max(1, ...trend.map((x) => (x.deals >= MIN && x.median ? Number(x.median) : 0)));
  const src = o.source === 'aqar' ? T('عقار', 'Aqar') : o.source === 'bayut' ? T('بيوت', 'Bayut') : T('إدخال الفريق', 'team entry');
  return (
    <article className="report">
      <div className="ract">
        <button className="btn" onClick={() => window.print()}>{T('طباعة أو حفظ PDF', 'Print or save as PDF')}</button>
        {pinned && <Link className="btn ghost" href={`/map?mode=offers&offer=${o.id}`}>{T('على الخريطة', 'On map')}</Link>}
        <Link className="btn ghost" href="/offers">{T('كل العروض', 'All offers')}</Link>
      </div>
      <header>
        <div className="eyebrow">{T('تقرير عرض · منصة جدة للذكاء العقاري', 'Offer report · Jeddah Real Estate Intelligence')} · <bdi dir="ltr">{today}</bdi></div>
        <h1>{o.title}</h1>
        <p className="sub">{[pt ? (ar ? pt.ar : pt.en) : null, district ? T(`حي ${district.replace(/^حي\s+/, '')}`, district) : null, pinned ? null : T('الموقع الدقيق غير محدد في الإعلان', 'exact spot not given in the ad')].filter(Boolean).join(' · ')}</p>
      </header>
      <div className="pgrid">
        <span><b>{o.price_sar ? n0(o.price_sar) : '–'}</b>{T('السعر المطلوب ر.س', 'Asking price SAR')}</span>
        <span><b>{areaText(o, ar)}</b>{T('المساحة م²', 'Area m²')}</span>
        <span><b>{ppm ? n0(ppm) : '–'}</b>{T('ر.س/م² (السعر ÷ المساحة)', 'SAR/m² (price ÷ area)')}</span>
        <span><b>{pinned ? <a dir="ltr" href={`https://www.google.com/maps?q=${o.lat},${o.lng}`} target="_blank" rel="noreferrer">{o.lat!.toFixed(5)}, {o.lng!.toFixed(5)}</a> : '–'}</b>{T('الموقع', 'Location')}</span>
      </div>
      <AdStudy study={study} ar={ar} open />
      <div className="rcols">
        <div>
          {o.ptype === 'land' && <LandPrices land={land} did={landDistrict(o)} at={o.gp ?? null} ar={ar} open />}
          <SimilarDeals o={o} ar={ar} />
          {trend.length > 0 && <div className="ofacts">
            <h4>{T(`وسيط سعر المتر في ${district ?? ''} (${cls === 'commercial' ? 'تجاري' : 'سكني'}، كل المساحات)`, `Median SAR/m² in ${district ?? ''} (${cls}, all sizes)`)}</h4>
            <div className="rbars">{trend.map((x) => { const ok = x.deals >= MIN && x.median; return (
              <div key={x.quarter}><span className="v">{ok ? n0(Number(x.median)) : '–'}</span><i style={{ height: ok ? Math.max(3, (Number(x.median) / max) * 64) : 1 }} /><span>{qName(x.quarter, ar)}</span><span>{T(`${n0(x.deals)} صفقة`, `${n0(x.deals)} deals`)}</span></div>); })}</div>
            <Src k="calc" ar={ar} />
          </div>}
        </div>
        <div>
          <OfferFacts o={o} ar={ar} />
          <OfferRules o={o} ar={ar} />
          <div className="ofacts"><h4>{T('المصادر والحدود', 'Sources and limits')}</h4>
            <p className="note">{T(`بيانات العرض من إعلان في ${src}${o.seen_at ? `، آخر ظهور ${o.seen_at.slice(0, 10)}` : ''}. السعر مطلوب من المعلن وليس صفقة.`, `Offer details from an ad on ${src}${o.seen_at ? `, last seen ${o.seen_at.slice(0, 10)}` : ''}. The price is an asking price, not a deal.`)}</p>
            {figureNotes(o, ar).map((x) => <p key={x} className="note">{x}</p>)}
            <p className="note">{locNote(o, ar)}.</p>
            <p className="note">{T('الصفقات من صكوك وزارة العدل المفتوحة. تحليل مبدئي للاستخدام الداخلي، وليس تقييماً معتمداً ولا استشارة استثمارية.', 'Deals from the Ministry of Justice open deeds. Preliminary analysis for internal use; not a certified valuation or investment advice.')}</p>
            {o.source_url && <a className="src src-asm" href={o.source_url} target="_blank" rel="noreferrer"><i aria-hidden="true" />{T('الإعلان الأصلي ↗', 'Original ad ↗')}</a>}
          </div>
        </div>
      </div>
    </article>
  );
}
