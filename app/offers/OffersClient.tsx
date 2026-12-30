'use client';
import AdPicture from '@/components/AdPicture';
import LandPrices, { useLand } from '@/components/LandPrices';
import { compareWith, landDistrict, posName } from '@/lib/landPrices';
import { ProjectList } from '@/app/map/Projects';
import Link from 'next/link';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { sb } from '@/lib/supabaseClient';
import { useOffers, factsLine, locKind, offerPpm, areaDoubt, areaText, figureNotes, locNote, type Offer } from '@/app/map/Offers';
import { ZONES } from '@/lib/zoning';
import { n0 } from '@/lib/format';
import Src from '@/components/Src';
import More from '@/components/More';
import { findDistricts, normDistrict, titleNames } from '@/lib/districtName';
import PasteOffer from './PasteOffer';
import { rulesLine } from '@/app/map/OfferRules';
import { PTYPES } from '@/lib/listing';

type D = { id: number; ar: string; en: string; med: number | null; cx: number | null; cy: number | null };
const fold = (s: string) => s.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const num = (s: string) => { const v = Number(s.replace(/[,،\s]/g, '')); return s.trim() && v >= 0 ? v : null; };

/** The platforms an offer is advertised on; anything not imported was added by the team. */
const PLATFORMS: Record<string, [string, string]> = { aqar: ['عقار', 'Aqar'], bayut: ['بيوت', 'Bayut'], team: ['إضافة الفريق', 'Added by the team'] };
const srcOf = (s: string | null | undefined) => (!s || s === 'manual' ? 'team' : s);
const srcsOf = (o: Offer) => (o.alt ? [srcOf(o.source), o.alt[0]] : [srcOf(o.source)]);
/** The ad's links, the chosen platform's first. */
const linksOf = (o: Offer, first: string) => ([[srcOf(o.source), o.source_url], ...(o.alt ? [o.alt] : [])] as [string, string | null][])
  .filter((x): x is [string, string] => !!x[1]).sort((a, b) => Number(b[0] === first) - Number(a[0] === first));

export default function OffersClient({ ar, districts, per }: { ar: boolean; districts: D[]; per: string }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const off = useOffers(), land = useLand();
  const byId = useMemo(() => new Map(districts.map((d) => [d.id, d])), [districts]);
  const dn = (id: number | null) => { const d = id ? byId.get(id) : null; return d ? (ar ? d.ar : d.en) : T('غير محدد', 'Not set'); };
  const mapMed = (o: Offer) => (o.map_district_id ? byId.get(o.map_district_id)?.med ?? null : null);
  // suggestions: districts that have ads, with how many
  const sugg = useMemo(() => {
    const n = new Map<number, number>();
    for (const o of off.offers) { const id = o.map_district_id ?? o.district_id; if (id) n.set(id, (n.get(id) ?? 0) + 1); }
    return districts.filter((d) => n.has(d.id)).map((d) => ({ d, n: n.get(d.id)! })).sort((a, b) => b.n - a.n);
  }, [off.offers, districts]);
  const pname = (s: string) => (PLATFORMS[s] ? T(...PLATFORMS[s]) : s);
  // the platforms that have ads now, with how many; a new platform shows up here by itself
  const srcs = useMemo(() => {
    const n = new Map<string, number>();
    for (const o of off.offers) for (const s of srcsOf(o)) n.set(s, (n.get(s) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]);
  }, [off.offers]);
  const [f, setF] = useState({ src: '', text: '', kind: '', status: 'open', ptype: '', zone: '', district: '', pmin: '', pmax: '', amin: '', amax: '', smin: '', smax: '', sort: 'new' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((o) => ({ ...o, [k]: e.target.value }));
  const [shown, setShown] = useState(40);
  useEffect(() => { setShown(40); }, [f]);
  // words inside the ad text are looked up in the database, so the page does not carry 16,000 texts
  const [textErr, setTextErr] = useState(false);
  const [hits, setHits] = useState<{ q: string; ids: Set<string> } | null>(null);
  const tq = f.text.trim();
  useEffect(() => {
    setTextErr(false);
    if (tq.length < 2 || /^(https?:\/\/\S+|\d{7,})$/.test(tq)) { setHits(null); return; }
    let live = true;
    const t = setTimeout(async () => {
      let r = await sb().rpc('search_offers', { q: tq });
      if (r.error && live) r = await sb().rpc('search_offers', { q: tq });
      if (!live) return;
      setTextErr(!!r.error); setHits({ q: tq, ids: new Set((r.data as string[] | null) ?? []) });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [tq]);
  const df = useDeferredValue(f); // typing stays instant while the list catches up
  const titles = useMemo(() => new Map(off.offers.map((o) => { const d = o.district_id ? byId.get(o.district_id) : null; return [o.id, fold(`${o.title} ${o.contact ?? ''} ${d ? `${d.ar} ${d.en}` : ''}`)]; })), [off.offers, byId]);
  // ?district=<id> from the map's district offer count; the analyst page also sends the type and the area range
  useEffect(() => {
    const u = new URLSearchParams(window.location.search), id = Number(u.get('district')), d = id ? byId.get(id) : null;
    const type = PTYPES.find((x) => x.k === u.get('ptype'))?.k, area = (k: string) => (/^\d+$/.test(u.get(k) ?? '') ? u.get(k)! : '');
    if (d || type) setF((o) => ({ ...o, district: d ? (ar ? d.ar : d.en) : o.district, ptype: type ?? o.ptype, amin: area('amin') || o.amin, amax: area('amax') || o.amax }));
  }, [byId, ar]);
  const reset = () => setF({ src: '', text: '', kind: '', status: 'open', ptype: '', zone: '', district: '', pmin: '', pmax: '', amin: '', amax: '', smin: '', smax: '', sort: 'new' });

  const { rows, inDistrict } = useMemo(() => {
    const f = df;
    const ppm = (o: Offer) => offerPpm(o);
    const inR = (v: number | null, lo: string, hi: string) => {
      const a = num(lo), b = num(hi);
      if (a == null && b == null) return true;
      if (v == null) return false;
      return (a == null || v >= a) && (b == null || v <= b);
    };
    // an ad number, or a pasted ad link, finds that one ad
    const adNo = f.text.match(/\d{7,}/)?.[0] ?? '';
    const words = fold(f.text).split(/\s+/).filter(Boolean), dq = normDistrict(f.district);
    const dIds = new Set(findDistricts(f.district, districts).map((d) => d.id));
    const pass = (o: Offer) => {
      if (f.src && !srcsOf(o).includes(f.src)) return false;
      if (f.kind && o.kind !== f.kind) return false;
      if (f.status && o.status !== f.status) return false;
      if (f.zone && o.zone !== f.zone) return false;
      if (f.ptype && o.ptype !== f.ptype) return false;
      // every word must appear in the ad or its district name, in any order
      if (adNo && /^(https?:\/\/\S+|\d+)$/.test(f.text.trim())) { if (!o.source_url?.includes(adNo) && !o.alt?.[1]?.includes(adNo)) return false; }
      else if (words.length && !hits?.ids.has(o.id)) { const t = titles.get(o.id) ?? ''; if (!words.every((w) => t.includes(w))) return false; }
      return inR(o.price_sar, f.pmin, f.pmax) && inR(areaDoubt(o) ? null : o.area_m2, f.amin, f.amax) && inR(ppm(o), f.smin, f.smax);
    };
    // the district the ad names, the one its pin stands in on the map, or the one in its title
    const inDist = (o: Offer) => !dq || (o.district_id != null && dIds.has(o.district_id)) || (o.map_district_id != null && dIds.has(o.map_district_id)) || titleNames(o.title, f.district);
    const here = off.offers.filter(inDist);
    const out = here.filter(pass);
    const key: Record<string, (o: Offer) => number> = {
      new: (o) => -Date.parse(o.created_at), pa: (o) => o.price_sar ?? Infinity, pd: (o) => -(o.price_sar ?? -Infinity),
      sa: (o) => ppm(o) ?? Infinity, aa: (o) => (areaDoubt(o) ? Infinity : -(o.area_m2 ?? -Infinity)),
      vs: (o) => { const m = compareWith(o, (o.district_id ? byId.get(o.district_id)?.med : null) ?? mapMed(o), land).med; const p = ppm(o); return p && m ? p / m : Infinity; },
    };
    const k = key[f.sort]; // one key per ad, not one per comparison
    return { rows: out.map((o) => ({ o, v: k(o) })).sort((a, b) => (a.v < b.v ? -1 : a.v > b.v ? 1 : 0)).map((x) => x.o), inDistrict: dq ? here.length : 0 };
  }, [off.offers, df, byId, districts, hits, titles, land]);

  const total = off.offers.length;
  const extra = [f.kind, f.status !== 'open' ? 'x' : '', f.zone, f.pmin || f.pmax, f.amin || f.amax, f.smin || f.smax].filter(Boolean).length;
  return (
    <>
      <section className="card fbar">
        <div className="fgrid main">
          <div className="ffield fwide">
            <span className="flab">{T('بحث', 'Search')}</span>
            <input value={f.text} onChange={set('text')} placeholder={T('كلمة من الإعلان أو الحي أو رقم الإعلان', 'A word from the ad, or a district')} />
          </div>
          <div className="ffield">
            <span className="flab">{T('الحي', 'District')}</span>
            <input value={f.district} onChange={set('district')} list="offer-districts" placeholder={T('مثال: الروضة', 'e.g. Al Rawdah')} />
            <datalist id="offer-districts">{sugg.map(({ d, n }) => <option key={d.id} value={ar ? d.ar : d.en}>{T(`${n0(n)} عرض`, `${n0(n)} offers`)}</option>)}</datalist>
          </div>
          <div className="ffield">
            <span className="flab">{T('نوع العقار', 'Property type')}</span>
            <select value={f.ptype} onChange={set('ptype')}><option value="">{T('كل الأنواع', 'All types')}</option>{PTYPES.map((x) => <option key={x.k} value={x.k}>{ar ? x.ar : x.en}</option>)}</select>
          </div>
          <div className="ffield">
            <span className="flab">{T('الترتيب', 'Sort')}</span>
            <select value={f.sort} onChange={set('sort')}>
              <option value="new">{T('الأحدث', 'Newest')}</option>
              <option value="pa">{T('السعر: الأقل أولاً', 'Price: low first')}</option>
              <option value="pd">{T('السعر: الأعلى أولاً', 'Price: high first')}</option>
              <option value="sa">{T('سعر المتر: الأقل أولاً', 'SAR/m²: low first')}</option>
              <option value="vs">{T('الأرخص مقارنة بوسيط الحي', 'Cheapest vs district median')}</option>
              <option value="aa">{T('المساحة: الأكبر أولاً', 'Area: largest first')}</option>
            </select>
          </div>
        </div>
        {srcs.length > 1 && <div className="ffield">
          <span className="flab">{T('المنصة', 'Platform')}</span>
          <div className="pills">
            <button type="button" aria-pressed={!f.src} onClick={() => setF((o) => ({ ...o, src: '' }))}>{T('الكل', 'All')}</button>
            {srcs.map(([s, n]) => <button key={s} type="button" aria-pressed={f.src === s} onClick={() => setF((o) => ({ ...o, src: s }))}>{pname(s)}{off.loaded && <> <bdi>{n0(n)}</bdi></>}</button>)}
          </div>
        </div>}
        <More id="of-filters" title={T('فلاتر أكثر', 'More filters')} hint={extra ? T(`${extra} مفعّلة`, `${extra} on`) : T('السعر والمساحة', 'Price and area')}>
          <div className="fgrid adv">
          <div className="ffield">
            <span className="flab">{T('السعر المطلوب ر.س', 'Asking price SAR')}</span>
            <div className="pair"><input inputMode="numeric" dir="ltr" placeholder={T('من', 'Min')} value={f.pmin} onChange={set('pmin')} /><span>–</span><input inputMode="numeric" dir="ltr" placeholder={T('إلى', 'Max')} value={f.pmax} onChange={set('pmax')} /></div>
          </div>
          <div className="ffield">
            <span className="flab">{T('المساحة م²', 'Area m²')}</span>
            <div className="pair"><input inputMode="numeric" dir="ltr" placeholder={T('من', 'Min')} value={f.amin} onChange={set('amin')} /><span>–</span><input inputMode="numeric" dir="ltr" placeholder={T('إلى', 'Max')} value={f.amax} onChange={set('amax')} /></div>
          </div>
          <div className="ffield">
            <span className="flab">{T('سعر المتر ر.س/م²', 'SAR/m²')}</span>
            <div className="pair"><input inputMode="numeric" dir="ltr" placeholder={T('من', 'Min')} value={f.smin} onChange={set('smin')} /><span>–</span><input inputMode="numeric" dir="ltr" placeholder={T('إلى', 'Max')} value={f.smax} onChange={set('smax')} /></div>
          </div>
          <div className="ffield">
            <span className="flab">{T('نوع العرض', 'Offer type')}</span>
            <div className="pills">
              {[['', T('الكل', 'All')], ['sale', T('للبيع', 'For sale')], ['investment', T('استثمارية', 'Investment')]].map(([k, l]) => <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => setF((o) => ({ ...o, kind: k }))}>{l}</button>)}
            </div>
          </div>
          <div className="ffield">
            <span className="flab">{T('الحالة', 'Status')}</span>
            <div className="pills">
              {[['open', T('مفتوح', 'Open')], ['closed', T('مغلق', 'Closed')], ['', T('الكل', 'All')]].map(([k, l]) => <button key={k} type="button" aria-pressed={f.status === k} onClick={() => setF((o) => ({ ...o, status: k }))}>{l}</button>)}
            </div>
          </div>
          <div className="ffield">
            <span className="flab">{T('النطاق', 'Zone')}</span>
            <select value={f.zone} onChange={set('zone')}><option value="">{T('كل النطاقات', 'All zones')}</option>{ZONES.map((z) => <option key={z.k} value={z.k}>{z.code} · {ar ? z.ar : z.en}</option>)}</select>
          </div>
          </div>
        </More>
        {(extra > 0 || f.src || f.text || f.district || f.ptype) && <div className="fact"><button type="button" className="btn ghost" onClick={reset}>{T('مسح الفلاتر', 'Clear filters')}</button></div>}
      </section>

      <div className="mores">
        <ProjectList ar={ar} />
        <More id="of-add" title={T('أضف عرضاً', 'Add an offer')} hint={T('الصق إعلاناً أو حدده على الخريطة', 'Paste an ad or use the map')}>
          <PasteOffer ar={ar} districts={districts} onSave={off.add} />
          <div className="fact"><Link className="btn ghost" href="/map">{T('+ إضافة عرض من الخريطة', '+ Add an offer on the map')}</Link></div>
        </More>
      </div>

      <section className="card">
        <h2>{T(`النتائج: ${n0(rows.length)} من ${n0(total)} عرض`, `Results: ${n0(rows.length)} of ${n0(total)} offers`)}</h2>
        {textErr && <p className="note err">{T('تعذّر البحث داخل نص الإعلانات الآن، فالنتائج من العناوين وأسماء الأحياء فقط. أعد كتابة الكلمة للمحاولة.', 'The ad texts could not be searched just now, so these results come from titles and districts only. Type the word again to retry.')}</p>}
        {off.err && <p className="note err">{off.err}</p>}
        {!off.loaded && <p className="muted">{total ? T('تظهر أحدث العروض أولاً، ويكتمل تحميل الباقي خلال ثوانٍ…', 'Newest offers shown first; the rest load in a few seconds…') : T('جارٍ التحميل…', 'Loading…')}</p>}
        {!off.loaded && !total ? null
          : total === 0 ? (
            <div className="warnbox" style={{ padding: 14 }}>
              <p>{T('لا توجد عروض بعد. أضف أول عرض من الخريطة: اضغط "عرض +" ثم موقع الأرض، أو من نافذة "فحص قطعة".', 'No offers yet. Add the first one on the map: press "Offer +" then tap the plot, or from the "Plot check" panel.')}</p>
              <Link className="btn" href="/map">{T('افتح الخريطة', 'Open the map')}</Link>
            </div>
          ) : rows.length === 0 ? (!off.loaded ? <p className="muted">{T('جارٍ البحث في بقية العروض…', 'Searching the remaining offers…')}</p> : (
            <div className="warnbox" style={{ padding: 14 }}>
              <p>{f.district && inDistrict > 0
                ? T(`لا نتيجة بهذه الفلاتر، لكن في ${f.district} ${n0(inDistrict)} عرض.`, `Nothing matches these filters, but ${f.district} has ${n0(inDistrict)} offers.`)
                : f.district ? T(`لا توجد عروض في "${f.district}". تأكد من الاسم أو اختر من القائمة المقترحة.`, `No offers in "${f.district}". Check the name or pick one from the suggestions.`)
                : T('لا توجد عروض تطابق الفلاتر.', 'No offers match these filters.')}</p>
              <button type="button" className="btn" onClick={() => { const d = inDistrict > 0 ? f.district : ''; reset(); setF((o) => ({ ...o, district: d })); }}>{f.district && inDistrict > 0 ? T('اعرض كل عروض الحي', 'Show all offers there') : T('مسح الفلاتر', 'Clear filters')}</button>
            </div>
          ))
          : (
            <div>
              <ul className="ocs">{rows.slice(0, shown).map((o) => {
                const ppm = offerPpm(o);
                const cmp = compareWith(o, (o.district_id ? byId.get(o.district_id)?.med : null) ?? mapMed(o), land), med = cmp.med;
                const diff = ppm && med ? (ppm / med - 1) * 100 : null;
                const z = ZONES.find((x) => x.k === o.zone);
                const pt = PTYPES.find((y) => y.k === o.ptype);
                const fl = factsLine(o, ar), rl = rulesLine(o, ar), notes = figureNotes(o, ar);
                return (
                  <li key={o.id} className="oc">
                    <AdPicture o={o} ar={ar} />
                    <div className="och">
                      <b className="oct">{o.title}</b>
                      <span className="ocp">{o.price_sar ? n0(o.price_sar) : '–'} <small>{T('ر.س', 'SAR')}</small></span>
                    </div>
                    <div className="ocm">
                      <span>{dn(o.district_id)}</span>
                      {pt && <span>{(ar ? pt.ar : pt.en).split(' (')[0]}</span>}
                      <span className={areaDoubt(o) ? 'muted' : ''}>{areaText(o, ar)}{areaDoubt(o) || !o.area_m2 ? '' : T(' م²', ' m²')}</span>
                      {ppm ? <span>{n0(ppm)} {T('ر.س/م²', 'SAR/m²')}</span> : null}
                      {o.status === 'closed' && <span>{T('مغلق', 'Closed')}</span>}
                    </div>
                    {diff != null && <span className={`ocd ${diff <= 0 ? 'good' : 'high'}`}><bdi dir="ltr">{`${diff >= 0 ? '+' : ''}${diff.toFixed(0)}%`}</bdi> {cmp.kind === 'land' ? T('عن وسيط صفقات أراضي الحي', 'vs district land deals') : T('عن وسيط الحي', 'vs district median')}</span>}
                    {cmp.kind === 'front' && <span className="ocd">{T(`${posName(o.gp!, true)}: لا تُقارن بوسيط الحي`, `${posName(o.gp!, false)}: not compared with the district median`)}</span>}
                    <div className="oca">
                      {linksOf(o, f.src).map(([p, url], i) => <a key={p} className={i ? 'btn ghost' : 'btn'} href={url} target="_blank" rel="noreferrer">{i ? T(`وفي ${pname(p)} ↗`, `Also on ${pname(p)} ↗`) : p === 'team' ? T('فتح الإعلان ↗', 'Open ad ↗') : T(`فتح الإعلان في ${pname(p)} ↗`, `Open ad on ${pname(p)} ↗`)}</a>)}
                      {(locKind(o) === 'pin' || locKind(o) === 'manual')
                        ? <Link className="btn ghost" href={`/map?mode=offers&offer=${o.id}`}>{T('على الخريطة', 'On map')}</Link>
                        : <Link className="btn ghost" href={`/map?mode=offers&locate=${o.id}`}>{T('حدد الموقع', 'Pin on map')}</Link>}
                    </div>
                    <details className="fdet"><summary>{T('التفاصيل', 'Details')}</summary>
                      <dl className="ocl">
                        <div><dt>{T('العرض', 'Offer')}</dt><dd>{o.kind === 'sale' ? T('للبيع', 'For sale') : T('استثمارية', 'Investment')}</dd></div>
                        <div><dt>{T('تاريخ الإضافة', 'Added')}</dt><dd><bdi dir="ltr">{o.created_at.slice(0, 10)}</bdi></dd></div>
                        <div><dt>{T('النطاق', 'Zone')}</dt><dd>{z ? z.code : '–'}{o.street_w ? ` · ${T(`شارع ${o.street_w} م`, `${o.street_w} m st`)}` : ''}</dd></div>
                        <div><dt>{T('المساحة م²', 'Area m²')}</dt><dd>{areaText(o, ar)}</dd></div>
                        <div><dt>{T('ر.س/م²', 'SAR/m²')}</dt><dd>{ppm ? n0(ppm) : '–'}</dd></div>
                        <div><dt>{cmp.kind === 'land' ? T('وسيط صفقات أراضي الحي ر.س/م²', 'District land-deal median SAR/m²') : T('وسيط الحي ر.س/م²', 'District median SAR/m²')}</dt><dd>{med ? n0(med) : '–'}</dd></div>
                        {o.contact && <div><dt>{T('التواصل', 'Contact')}</dt><dd>{o.contact}</dd></div>}
                        {o.land_use && <div><dt>{T('الاستخدام', 'Use')}</dt><dd>{o.land_use}</dd></div>}
                        {o.repeats ? <div><dt>{T('التكرار', 'Repeats')}</dt><dd>{T(`نُشر ${o.repeats} مرات`, `posted ${o.repeats} times`)}</dd></div> : null}
                      </dl>
                      {o.ptype === 'land' && <LandPrices land={land} did={landDistrict(o)} at={o.gp ?? null} ar={ar} />}
                      {o.source && <p className="note">{locNote(o, ar)}</p>}
                      {notes.map((x) => <p key={x} className="note">{x}</p>)}
                      {fl && <div className="rl">{fl}</div>}
                      {rl && <div className="rl"><i>{T('نظام البناء (تقدير): ', 'Building rules (estimate): ')}</i>{rl}</div>}
                      {o.source_url && <a className="src src-asm" href={o.source_url} target="_blank" rel="noreferrer"><i aria-hidden="true" />{o.source === 'aqar' ? T(`المصدر: إعلان في عقار، آخر ظهور ${o.seen_at?.slice(0, 10) ?? ''} ↗`, `Source: Aqar ad, last seen ${o.seen_at?.slice(0, 10) ?? ''} ↗`) : T(`المصدر: إعلان في ${pname(srcOf(o.source))} ↗`, `Source: ad on ${pname(srcOf(o.source))} ↗`)}</a>}
                      <div className="oca">
                        <Link className="btn ghost" href={`/report/${o.id}`} prefetch={false}>{T('تقرير', 'Report')}</Link>
                        <button type="button" className="btn ghost" onClick={() => off.setStatus(o.id, o.status === 'open' ? 'closed' : 'open')}>{o.status === 'open' ? T('إغلاق', 'Close') : T('إعادة فتح', 'Reopen')}</button>
                        <button type="button" className="btn ghost danger" onClick={() => { if (window.confirm(T('حذف هذا العرض؟', 'Delete this offer?'))) off.remove(o.id); }}>{T('حذف', 'Delete')}</button>
                      </div>
                    </details>
                  </li>
                );
              })}</ul>
              {rows.length > shown && <div className="fact" style={{ marginTop: 10 }}><button type="button" className="btn ghost" onClick={() => setShown((v) => v + 40)}>{T(`عرض المزيد (${n0(rows.length - shown)} متبقية)`, `Show more (${n0(rows.length - shown)} left)`)}</button></div>}
            </div>
          )}
        <details className="fdet"><summary>{T('كيف حُسبت الأرقام وما الذي استُبعد؟', 'How are figures worked out, and what is left out?')}</summary>
        {off.hidden && (() => { const h = off.hidden, bad = h.sold + h.rent + h.other_city + h.bad_price + h.broker, unsure = h.area_unsure ?? 0; return h.duplicate + bad + unsure > 0 ? (
          <p className="note">{T(`استُبعد ${n0(h.duplicate)} إعلاناً مكرراً (النوع والسعر والمساحة نفسها في الحي الواحد)، و${n0(bad)} إعلاناً غير صالح: ${n0(h.sold)} مباع، ${n0(h.rent)} عنوانه للإيجار، ${n0(h.bad_price)} بسعر مستحيل، ${n0(h.broker)} طلب تسويق للوسطاء فقط، ${n0(h.other_city)} خارج جدة. وأُخفي ${n0(unsure)} إعلاناً (مع نسخها المكررة) لأن مساحتها غير مؤكدة، ويعود كل إعلان عند تأكيد مساحته.`,
            `Left out: ${n0(h.duplicate)} repeated ads (same type, price and area in one district) and ${n0(bad)} invalid ones: ${n0(h.sold)} sold, ${n0(h.rent)} titled for rent, ${n0(h.bad_price)} with an impossible price, ${n0(h.broker)} requests open to brokers only, ${n0(h.other_city)} outside Jeddah. Another ${n0(unsure)} (repeats included) are hidden because their area is unconfirmed; each returns once it is confirmed.`)}</p>
        ) : null; })()}
        <p className="note">{T(
          `ر.س/م² = السعر المطلوب ÷ المساحة. "عن وسيط الحي" = (ر.س/م² للعرض ÷ وسيط سعر المتر لصفقات الحي المسجلة ${per}) − 1، لكل أنواع العقار.`,
          `SAR/m² = asking price ÷ area. "vs district median" = (offer SAR/m² ÷ median SAR/m² of the district's recorded deals, ${per}) − 1, all property types.`)}</p>
        <p className="note">{T('الصورة أعلى كل عرض صورة جوية لمكان دبوس المعلن، وقد تسبق البناء الجديد؛ ورسم القطعة من أبعاد الإعلان فقط. صور المعلن نفسها داخل الإعلان الأصلي. المصدر: Esri, Vantor, Earthstar Geographics.', 'The picture on each offer shows the advertiser’s pin from the air and can be older than a new building; the plot drawing uses only the sides in the ad. The advertiser’s own photos are in the original ad. Imagery: Esri, Vantor, Earthstar Geographics.')}</p>
        <Src k="calc" ar={ar} how={T('وسيط الحي فقط؛ أسعار العروض مطلوبة من المعلنين وليست صفقات', 'district median only; offer prices are asking prices, not deals')} />
        </details>
      </section>
    </>
  );
}
