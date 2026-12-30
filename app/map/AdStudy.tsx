'use client';
import { useState } from 'react';
import { cell, noPhones, questions, studyAd, tally, titleOnly, type Check, type Deals, type Mark } from '@/lib/adStudy';
import { landDistrict, posName, type LandData } from '@/lib/landPrices';
import { adFeatures, PTYPES } from '@/lib/listing';
import { n0 } from '@/lib/format';
import { areaDoubt, areaText, figureNotes, locKind, locNote, offerPpm, type Offer } from './Offers';
import { rulesLine, rulesWhy } from './OfferRules';
import { spread, useSimilar } from './SimilarDeals';

/** The study of one ad, worked out from its text, the recorded deeds and the other ads of the district. */
export function useStudy(o: Offer, ar: boolean, land: LandData | null, today = new Date().toISOString().slice(0, 10)): Check[] {
  const { st, priced } = useSimilar(o);
  const deals: Deals = !priced ? 'mixed' : !o.district_id ? { n: 0 } : !st ? 'wait' : st.err ? 'err' : spread(st.deals);
  return studyAd(o, { ar, ppm: offerPpm(o), doubt: areaDoubt(o), loc: locKind(o), deals, land: land?.d[landDistrict(o) ?? -1], rules: rulesLine(o, ar), why: rulesWhy(o, ar), today });
}

const WORD: Record<Mark, [string, string]> = { ok: ['سليم', 'Clear'], ask: ['تأكد منه', 'Confirm'], none: ['ناقص', 'Missing'], info: ['للعلم', 'Note'] };
const PILL: Record<Mark, string> = { ok: 'ok', ask: 'wait', none: 'no', info: '' };

export default function AdStudy({ study, ar, open }: { study: Check[]; ar: boolean; open?: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const n = tally(study), qs = questions(study);
  const sum = T(`${n.ok} سليم · ${n.ask} للتأكد · ${n.none} ناقص`, `${n.ok} clear · ${n.ask} to confirm · ${n.none} missing`);
  const body = (
    <>
      <ul className="astudy">{study.map((c) => (
        <li key={c.k}><div><b>{c.t}</b><span className={`pill ${PILL[c.s]}`}>{WORD[c.s][ar ? 0 : 1]}</span></div>
          <p className="note">{c.d}{c.url && <> <a href={c.url} target="_blank" rel="noreferrer">{T('صفحة التحقق ↗', 'Check page ↗')}</a></>}</p></li>))}</ul>
      {qs.length > 0 && <div className="ofacts"><h4>{T('اسأل المعلن', 'Ask the advertiser')}</h4><ol className="aqs">{qs.map((q) => <li key={q}>{q}</li>)}</ol></div>}
      <p className="note muted">{T('لا نعطي درجة رقمية: كل بند يوضح ما وجدناه ومن أين. «ضمن المعتاد» يعني بين ربع الصفقات المشابهة الأدنى وربعها الأعلى (الحي نفسه، مساحة ±25%، آخر 24 شهراً، صكوك وزارة العدل). ليس تقييماً معتمداً ولا نصيحة استثمارية.', 'There is no number score: each item says what was found and from where. "Usual range" means between the lowest and highest quarter of similar deals (same district, area ±25%, last 24 months, Ministry of Justice deeds). Not a certified valuation or investment advice.')}</p>
    </>
  );
  const title = T('دراسة جودة الإعلان', 'Ad quality study');
  return open ? <div className="ofacts"><h4>{title} · {sum}</h4>{body}</div>
    : <details className="fdet"><summary>{title}<span className="asum">{sum}</span></summary>{body}</details>;
}

/** The ad's details as rows of label and value. No advertiser name or phone number. */
function detailRows(o: Offer, ar: boolean, study: Check[], district: string | null): [string, string][] {
  const T = (a: string, e: string) => (ar ? a : e);
  const pt = PTYPES.find((x) => x.k === o.ptype), ppm = offerPpm(o), f = adFeatures(`${o.title}\n${o.notes ?? ''}`), k = locKind(o), n = tally(study);
  const DIR: Record<string, string> = { 'شمالية': 'north', 'جنوبية': 'south', 'شرقية': 'east', 'غربية': 'west' };
  const widths = [...new Set([...(o.street_w ? [Number(o.street_w)] : []), ...f.widths])];
  const rows: [string, string | null][] = [
    [T('العنوان', 'Title'), noPhones(o.title)],
    [T('النوع', 'Type'), pt ? (ar ? pt.ar : pt.en) : null],
    [T('الحي', 'District'), district ? district.replace(/^حي\s+/, '') : null],
    [T('السعر المطلوب', 'Asking price'), o.price_sar ? T(`${n0(o.price_sar)} ر.س`, `SAR ${n0(o.price_sar)}`) : null],
    [T('المساحة', 'Area'), o.area_m2 ? (areaDoubt(o) ? areaText(o, ar) : T(`${areaText(o, ar)} م²`, `${areaText(o, ar)} m²`)) : null],
    [T('سعر المتر', 'Price per m²'), ppm ? T(`${n0(ppm)} ر.س`, `SAR ${n0(ppm)}`) : null],
    [T('موقع الأرض', 'Position'), o.ptype === 'land' && o.gp ? posName(o.gp, ar) : null],
    [T('عرض الشارع', 'Street width'), widths.length ? widths.map((w) => `${w} ${T('م', 'm')}`).join(T(' و ', ' & ')) : null],
    [T('الواجهة', 'Facade'), f.facade.length ? f.facade.map((d) => (ar ? d : DIR[d])).join(T(' و ', ' & ')) : null],
    [T('الأضلاع', 'Sides'), o.ptype === 'land' && f.dims ? `${f.dims[0]} × ${f.dims[1]} ${T('م', 'm')}` : null],
    [T('المخطط', 'Plan'), f.plan], [T('رقم القطعة', 'Plot no.'), f.plot ?? o.fix ?? null],
    [T('الاستخدام', 'Use'), o.land_use ?? null],
    [T('ملاحظة على الأرقام', 'Note on figures'), figureNotes(o, ar).join(' ') || null],
    [T('دقة الموقع', 'Location accuracy'), locNote(o, ar).replace(/^(?:الموقع|Location): /, '')],
    [T('الخريطة', 'Map'), (k === 'pin' || k === 'manual') && o.lat != null && o.lng != null ? `https://www.google.com/maps?q=${o.lat},${o.lng}` : null],
    [T('رابط الإعلان', 'Ad link'), o.source_url],
    [T('آخر ظهور', 'Last seen'), o.seen_at?.slice(0, 10) ?? null],
    [T('خلاصة الدراسة', 'Study summary'), T(`${n.ok} سليم، ${n.ask} للتأكد، ${n.none} ناقص`, `${n.ok} clear, ${n.ask} to confirm, ${n.none} missing`)],
    ...study.map((c): [string, string] => [`${c.t} (${WORD[c.s][ar ? 0 : 1]})`, c.d]),
    ...questions(study).map((q, i): [string, string] => [T(`سؤال للمعلن ${i + 1}`, `Question ${i + 1}`), q]),
    [T('تنبيه', 'Note'), T('السعر مطلوب من المعلن وليس صفقة، والدراسة ليست تقييماً معتمداً.', 'The price is an asking price, not a deal, and the study is not a certified valuation.')],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}

export function TakeDetails({ o, ar, study, district }: { o: Offer; ar: boolean; study: Check[]; district: string | null }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [done, setDone] = useState<'' | 'copy' | 'fail'>('');
  const rows = detailRows(o, ar, study, district), text = rows.map(([a, b]) => `${a}: ${b}`).join('\n');
  const copy = async () => { try { await navigator.clipboard.writeText(text); setDone('copy'); } catch { setDone('fail'); } };
  const share = () => { void navigator.share({ title: noPhones(o.title), text }).catch(() => { /* closed without sharing */ }); };
  const file = () => {
    const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `offer-${o.id.slice(0, 8)}.csv`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  return (
    <div className="ofacts take">
      <h4>{T('تفاصيل الإعلان مع دراسته', 'The ad\'s details with its study')}</h4>
      <div className="fact tk">
        <button className="btn" onClick={copy}>{done === 'copy' ? T('نُسخت ✓', 'Copied ✓') : T('نسخ', 'Copy')}</button>
        {typeof navigator !== 'undefined' && !!navigator.share && <button className="btn ghost" onClick={share}>{T('مشاركة', 'Share')}</button>}
        <button className="btn ghost" onClick={file}>{T('ملف Excel', 'Excel file')}</button>
      </div>
      {done === 'fail' && <p className="note err">{T('منع المتصفح النسخ. حدد النص أدناه وانسخه.', 'The browser blocked copying. Select the text below and copy it.')}</p>}
      <pre dir="auto">{text}</pre>
      <p className="note muted">{T('بدون اسم المعلن ورقمه.', 'Without the advertiser\'s name or number.')}{titleOnly(o) ? T(' وصف الإعلان وصوره في صفحته الأصلية.', ' The description and photos are on the ad\'s own page.') : ''}</p>
    </div>
  );
}
