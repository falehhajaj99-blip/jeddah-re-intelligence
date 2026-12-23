'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabaseClient';
import { ZONES, type ZoneKey } from '@/lib/zoning';
import { n0 } from '@/lib/format';
import { PTYPES, adFeatures, type PType } from '@/lib/listing';
import { cleanOffers, type HideReason } from '@/lib/cleanOffers';
import OfferRules from './OfferRules';
import SimilarDeals from './SimilarDeals';

export type Offer = {
  id: string; kind: 'sale' | 'investment'; title: string; price_sar: number | null; area_m2: number | null;
  zone: string | null; street_w: number | null; district_id: number | null; lng: number | null; lat: number | null;
  source_url: string | null; contact: string | null; notes: string | null; status: 'open' | 'closed'; created_at: string;
  ptype?: PType | null; map_district_id?: number | null; loc_approx?: boolean; loc_kind?: 'pin' | 'street' | 'district' | 'manual' | null; source?: string | null; land_use?: string | null; seen_at?: string | null;
  /** set when matching ads (same type, price, area and spot) were folded into this one */
  repeats?: number;
};

/** Advertisers sometimes type the project's land area into a unit ad (e.g. a 9,582 m² "apartment" for SAR 548k).
 *  Such an area is shown with a warning and no SAR/m² is computed from it. */
export function areaDoubt(o: Pick<Offer, 'ptype' | 'price_sar' | 'area_m2'>): boolean {
  if (!o.area_m2) return false;
  if (o.ptype === 'apartment' || o.ptype === 'floor') {
    if (o.area_m2 > 1000) return true;
    if (o.price_sar && o.price_sar / o.area_m2 < 800) return true;
  }
  if ((o.ptype === 'building' || o.ptype === 'commercial') && o.price_sar && o.price_sar / o.area_m2 > 60000) return true;
  if (o.ptype === 'villa' && (o.area_m2 > 5000 || (o.price_sar && o.price_sar / o.area_m2 < 300))) return true;
  return false;
}
export const offerPpm = (o: Pick<Offer, 'ptype' | 'price_sar' | 'area_m2'>) => (o.price_sar && o.area_m2 && !areaDoubt(o) ? Math.round(o.price_sar / o.area_m2) : null);

/** Offers are open to everyone using the platform (internal use, no sign-in): rows with org_id null. */
export function useOffers() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [err, setErr] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [hidden, setHidden] = useState<Record<HideReason, number> | null>(null);
  const load = useCallback(async () => {
    // the API returns at most 1,000 rows per request, so read in pages
    const all: Offer[] = []; setErr('');
    const page = (from: number) => sb().from('offers').select('*').is('org_id', null).is('gone', null).order('created_at', { ascending: false }).order('id').range(from, from + 999);
    // six pages at a time; rows are kept in order, and reading stops at the first short page
    read: for (let from = 0; from < 60000; from += 6000) {
      const got = await Promise.all([0, 1, 2, 3, 4, 5].map((i) => page(from + i * 1000)));
      for (const { data, error } of got) {
        if (error) { setErr(error.message); break read; }
        all.push(...((data ?? []) as Offer[]));
        if (!data || data.length < 1000) break read;
      }
      if (from === 0) setOffers((o) => (o.length ? o : cleanOffers(all).shown)); // show the newest ads at once, the rest follow
    }
    const c = cleanOffers(all);
    setOffers(c.shown); setHidden(c.hidden);
    setLoaded(true);
  }, []);
  useEffect(() => { load(); }, [load]);
  const add = async (o: Omit<Offer, 'id' | 'created_at' | 'status'>) => {
    const { error } = await sb().from('offers').insert(o);
    if (error) return error.message;
    await load(); return '';
  };
  const setStatus = async (id: string, status: 'open' | 'closed') => { await sb().from('offers').update({ status }).eq('id', id); await load(); };
  /** Pin an offer by hand at the exact spot (kept through later imports). */
  const setLoc = async (id: string, lng: number, lat: number) => {
    const { error } = await sb().from('offers').update({ lng, lat, loc_kind: 'manual', loc_approx: false }).eq('id', id);
    await load(); return error?.message ?? '';
  };
  const remove = async (id: string) => { await sb().from('offers').delete().eq('id', id); await load(); };
  return { offers, hidden, err, loaded, add, setStatus, setLoc, remove, reload: load };
}

export function OfferForm({ ar, at, district, districtId, init, onSave, onClose }: {
  ar: boolean; at: { lng: number; lat: number }; district: string | null; districtId: number | null;
  init?: { zone?: ZoneKey; area?: number | null; streetW?: number | null };
  onSave: (o: Omit<Offer, 'id' | 'created_at' | 'status'>) => Promise<string>; onClose: () => void;
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [f, setF] = useState({ kind: 'sale', ptype: init?.zone ? 'land' : '', title: '', price: '', area: init?.area ? String(init.area) : '', zone: init?.zone ?? '', sw: init?.streetW ? String(init.streetW) : '', url: '', contact: '', notes: '' });
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const num = (s: string) => { const v = Number(s.replace(/[,،\s]/g, '')); return v > 0 ? v : null; };
  const price = num(f.price), area = num(f.area);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((o) => ({ ...o, [k]: e.target.value }));
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg('');
    if (!f.title.trim()) { setMsg(T('اكتب عنواناً للعرض.', 'Give the offer a title.')); return; }
    if (f.url && !/^https?:\/\//.test(f.url)) { setMsg(T('رابط المصدر يجب أن يبدأ بـ https://', 'The source link must start with https://')); return; }
    setBusy(true);
    const err = await onSave({ kind: f.kind as Offer['kind'], ptype: (f.ptype || null) as PType | null, title: f.title.trim(), price_sar: price, area_m2: area, zone: f.zone || null, street_w: num(f.sw),
      district_id: districtId, lng: at.lng, lat: at.lat, source_url: f.url || null, contact: f.contact || null, notes: f.notes || null });
    setBusy(false);
    if (err) setMsg(err); else onClose();
  }
  return (
    <form className="ppanel" onSubmit={save} aria-label={T('إضافة عرض', 'Add offer')}>
      <button type="button" className="x" onClick={onClose} aria-label={T('إغلاق', 'Close')}>×</button>
      <div className="fchip off"><i />{T('عرض داخلي', 'Internal offer')}</div>
      <h3>{T('إضافة عرض', 'Add an offer')}{district ? ` · ${district}` : ''}</h3>
      <div className="pcoord" dir="ltr">{at.lat.toFixed(5)}, {at.lng.toFixed(5)}</div>
      <div className="pills sm">
        <button type="button" aria-pressed={f.kind === 'sale'} onClick={() => setF((o) => ({ ...o, kind: 'sale' }))}>{T('للبيع', 'For sale')}</button>
        <button type="button" aria-pressed={f.kind === 'investment'} onClick={() => setF((o) => ({ ...o, kind: 'investment' }))}>{T('فرصة استثمارية', 'Investment')}</button>
      </div>
      <label className="pf"><span>{T('نوع العقار', 'Property type')}</span><select value={f.ptype} onChange={set('ptype')}><option value="">{T('غير محدد', 'Not set')}</option>{PTYPES.map((x) => <option key={x.k} value={x.k}>{ar ? x.ar : x.en}</option>)}</select></label>
      <label className="pf"><span>{T('العنوان', 'Title')}</span><input value={f.title} onChange={set('title')} placeholder={T('أرض سكنية على شارع 20', 'Residential plot on a 20 m street')} maxLength={200} /></label>
      <div className="prow">
        <label className="pf"><span>{T('السعر المطلوب ر.س', 'Asking price SAR')}</span><input inputMode="decimal" dir="ltr" value={f.price} onChange={set('price')} /></label>
        <label className="pf"><span>{T('المساحة م²', 'Area m²')}</span><input inputMode="decimal" dir="ltr" value={f.area} onChange={set('area')} /></label>
      </div>
      {price && area ? <p className="note">{T(`= ${n0(Math.round(price / area))} ر.س/م² (السعر ÷ المساحة)`, `= ${n0(Math.round(price / area))} SAR/m² (price ÷ area)`)}</p> : null}
      <div className="prow">
        <label className="pf"><span>{T('النطاق', 'Zone')}</span><select value={f.zone} onChange={set('zone')}><option value="">{T('غير معروف', 'Unknown')}</option>{ZONES.map((z) => <option key={z.k} value={z.k}>{z.code} · {ar ? z.ar : z.en}</option>)}</select></label>
        <label className="pf"><span>{T('عرض الشارع م', 'Street width m')}</span><input inputMode="decimal" dir="ltr" value={f.sw} onChange={set('sw')} /></label>
      </div>
      <label className="pf"><span>{T('رابط المصدر (إعلان عقار أو غيره)', 'Source link (Aqar ad or other)')}</span><input dir="ltr" value={f.url} onChange={set('url')} placeholder="https://sa.aqar.fm/…" /></label>
      <label className="pf"><span>{T('الوسيط أو المالك للتواصل', 'Broker or owner contact')}</span><input value={f.contact} onChange={set('contact')} /></label>
      <label className="pf"><span>{T('ملاحظات', 'Notes')}</span><textarea rows={2} value={f.notes} onChange={set('notes')} /></label>
      {msg && <p className="note err">{msg}</p>}
      <button className="btn" disabled={busy}>{busy ? T('جارٍ الحفظ…', 'Saving…') : T('حفظ العرض', 'Save offer')}</button>
      <p className="note pz">{T('العروض داخلية لفريق المنصة (بدون تسجيل دخول). أدخلها يدوياً واحفظ رابط المصدر.', 'Offers are internal to the platform team (no sign-in). Enter them by hand and keep the source link.')}</p>
    </form>
  );
}

export function OfferCard({ o, ar, med, onClose, onStatus, onRemove, onCheck, onLocate }: {
  o: Offer; ar: boolean; med: number | null; onClose: () => void; onStatus: (s: 'open' | 'closed') => void; onRemove: () => void; onCheck: () => void; onLocate?: () => void;
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const ppm = offerPpm(o);
  const diff = ppm && med ? (ppm / med - 1) * 100 : null;
  const z = ZONES.find((x) => x.k === o.zone);
  return (
    <div className="ppanel" role="dialog" aria-label={o.title}>
      <button className="x" onClick={onClose} aria-label={T('إغلاق', 'Close')}>×</button>
      <div className="fchip off"><i />{o.kind === 'sale' ? T('عرض للبيع', 'For sale') : T('فرصة استثمارية', 'Investment offer')}{o.status === 'closed' ? T(' · مغلق', ' · closed') : ''}</div>
      <h3>{o.title}</h3>
      <div className="pgrid">
        <span><b>{o.price_sar ? (o.price_sar / 1e6).toFixed(2) : '–'}</b>{T('مليون ر.س', 'SAR m')}</span>
        <span><b>{o.area_m2 ? n0(o.area_m2) : '–'}</b>{T('م²', 'm²')}{areaDoubt(o) ? <em className="down" style={{ display: 'block', fontStyle: 'normal', fontSize: 11 }}>{T('مساحة غير منطقية في الإعلان', 'Implausible area in the ad')}</em> : null}</span>
        <span><b>{ppm ? n0(ppm) : '–'}</b>{T('ر.س/م²', 'SAR/m²')}</span>
        <span><b dir="ltr">{diff == null ? '–' : `${diff >= 0 ? '+' : ''}${diff.toFixed(0)}%`}</b>{T('عن وسيط الحي', 'vs district median')}</span>
      </div>
      {diff != null && <p className="note">{T(`وسيط سعر المتر لصفقات الحي المسجلة ${n0(med)} ر.س/م² (كل الأنواع، صكوك وزارة العدل).`, `District median for recorded deals is ${n0(med)} SAR/m² (all types, MoJ deeds).`)}</p>}
      <SimilarDeals o={o} ar={ar} />
      <OfferFacts o={o} ar={ar} />
      <OfferRules o={o} ar={ar} />
      <ul className="plist">
        {o.ptype && <li>{T('نوع العقار', 'Property type')}: {(() => { const x = PTYPES.find((y) => y.k === o.ptype); return x ? (ar ? x.ar : x.en) : o.ptype; })()}</li>}
        <li className="muted">{locNote(o, ar)}</li>
        {z && <li>{T('النطاق', 'Zone')}: {z.code} · {ar ? z.ar : z.en}{o.street_w ? T(` · شارع ${o.street_w} م`, ` · ${o.street_w} m street`) : ''}</li>}
        {o.repeats ? <li>{T(`نُشر ${o.repeats} مرات بالنوع والسعر والمساحة والموقع نفسها، ونعرضه مرة واحدة (قد تكون وحدات متطابقة في المبنى نفسه)`, `Posted ${o.repeats} times with the same type, price, area and spot; shown once (these may be identical units in one building)`)}</li> : null}
        {o.contact && <li>{T('التواصل', 'Contact')}: {o.contact}</li>}
        {o.notes && <li className="onotes" dir="auto">{o.notes}</li>}
        <li className="muted">{T('أُضيف', 'Added')} <bdi dir="ltr">{o.created_at.slice(0, 10)}</bdi></li>
      </ul>
      {o.source_url && <a className="src src-asm" href={o.source_url} target="_blank" rel="noreferrer"><i aria-hidden="true" />{T('المصدر: إعلان خارجي (سعر مطلوب، وليس صفقة مسجلة) ↗', 'Source: external ad (asking price, not a recorded deal) ↗')}</a>}
      <div className="fact">
        {o.source_url && <a className="btn" href={o.source_url} target="_blank" rel="noreferrer">{T('فتح الإعلان ↗', 'Open ad ↗')}</a>}
        <a className="btn" href={`/report/${o.id}`} target="_blank" rel="noreferrer">{T('تقرير صفحة واحدة', 'One-page report')}</a>
        {onLocate && <button className="btn" onClick={onLocate}>{locKind(o) === 'pin' || locKind(o) === 'manual' ? T('تعديل الموقع', 'Move pin') : T('حدد الموقع بدقة', 'Pin exact spot')}</button>}
        <button className="btn" onClick={onCheck}>{T('نظام البناء هنا', 'Building rules here')}</button>
        <button className="btn ghost" onClick={() => onStatus(o.status === 'open' ? 'closed' : 'open')}>{o.status === 'open' ? T('إغلاق العرض', 'Mark closed') : T('إعادة فتح', 'Reopen')}</button>
        <button className="btn ghost" onClick={() => { if (window.confirm(T('حذف هذا العرض؟', 'Delete this offer?'))) onRemove(); }}>{T('حذف', 'Delete')}</button>
      </div>
    </div>
  );
}

/** The plot's own details as the ad states them: street, facade, corner, dimensions, plan and plot, extras. */
export function OfferFacts({ o, ar }: { o: Offer; ar: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const f = adFeatures(`${o.title ?? ''}\n${o.notes ?? ''}`);
  const DIR: Record<string, string> = { 'شمالية': 'north', 'جنوبية': 'south', 'شرقية': 'east', 'غربية': 'west' };
  const widths = [...new Set([...(o.street_w ? [Number(o.street_w)] : []), ...f.widths])];
  const rows: [string, string][] = [];
  if (widths.length) rows.push([T('عرض الشارع', 'Street width'), widths.map((w) => `${w} ${T('م', 'm')}`).join(T(' و ', ' & '))]);
  if (f.facade.length) rows.push([T('الواجهة', 'Facade'), f.facade.map((d) => (ar ? d : DIR[d])).join(T(' و ', ' & '))]);
  if (f.streets || f.corner) rows.push([T('الشوارع', 'Streets'), [f.streets ? T(`على ${f.streets === 2 ? 'شارعين' : `${f.streets} شوارع`}`, `${f.streets} streets`) : '', f.corner ? T('زاوية', 'corner') : ''].filter(Boolean).join(' · ')]);
  if (f.dims) rows.push([T('الأضلاع', 'Dimensions'), `${f.dims[0]} × ${f.dims[1]} ${T('م', 'm')}`]);
  if (f.plan) rows.push([T('المخطط', 'Plan'), f.plan]);
  if (f.plot) rows.push([T('رقم القطعة', 'Plot no.'), f.plot]);
  if (o.land_use) rows.push([T('الاستخدام', 'Use'), o.land_use]);
  if (!rows.length && !f.extras.length) return null;
  return (
    <div className="ofacts">
      <h4>{T('مواصفات العقار حسب الإعلان', 'Property details, as the ad states')}</h4>
      {rows.length > 0 && <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd dir="auto">{v}</dd></div>)}</dl>}
      {f.extras.length > 0 && <div className="otags">{f.extras.map((x) => <span key={x.k}>{ar ? x.ar : x.en}</span>)}</div>}
      <p className="note muted">{T('مقروءة آلياً من نص الإعلان؛ تحقّق منها في الإعلان الأصلي.', 'Read automatically from the ad text; check against the original ad.')}</p>
    </div>
  );
}

/** Short one-line facts for lists: street · facade · corner. */
export function factsLine(o: Offer, ar: boolean): string {
  const f = adFeatures(`${o.title ?? ''}\n${o.notes ?? ''}`);
  const w = o.street_w ? Number(o.street_w) : f.widths[0];
  return [w ? (ar ? `شارع ${w} م` : `${w} m street`) : '', f.facade.length ? (ar ? `واجهة ${f.facade.join(' و ')}` : `${f.facade.length} facade`) : '',
    f.streets && f.streets > 1 ? (ar ? (f.streets === 2 ? 'شارعين' : `${f.streets} شوارع`) : `${f.streets} streets`) : '', f.corner ? (ar ? 'زاوية' : 'corner') : ''].filter(Boolean).join(' · ');
}

/** Where the dot comes from, in plain words. */
export function locKind(o: Offer): 'pin' | 'street' | 'district' | 'manual' {
  if (o.loc_kind) return o.loc_kind;
  if (!o.source) return o.loc_approx ? 'district' : 'manual';
  return o.source === 'bayut' || !o.loc_approx ? 'pin' : 'district';
}
export function locNote(o: Offer, ar: boolean): string {
  const k = locKind(o);
  if (k === 'pin') return ar ? 'الموقع: النقطة التي حددها المعلن في الإعلان' : 'Location: the pin the advertiser set in the ad';
  if (k === 'street') return ar ? 'الموقع: على الشارع المذكور في الإعلان داخل الحي (موقع القطعة على الشارع غير معلن)' : 'Location: on the street the ad names, inside the district (plot position on the street not given)';
  if (k === 'district') return ar ? 'الموقع: الإعلان لا يحدد الشارع ولا النقطة، فيظهر ضمن عدّاد الحي' : 'Location: the ad gives no street or pin, so it is counted at district level';
  return ar ? 'الموقع: حدده فريق المنصة يدوياً' : 'Location: placed by hand by the team';
}
