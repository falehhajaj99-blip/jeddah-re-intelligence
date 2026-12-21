'use client';
import { useState } from 'react';
import { parseListing, PTYPES, normName, type PType } from '@/lib/listing';
import { ZONES } from '@/lib/zoning';
import { n0 } from '@/lib/format';
import type { Offer } from '@/app/map/Offers';

type D = { id: number; ar: string; en: string; med: number | null; cx: number | null; cy: number | null };

/** Paste an ad's link and text; the fields are read from the text and shown for checking before saving. */
export default function PasteOffer({ ar, districts, onSave }: { ar: boolean; districts: D[]; onSave: (o: Omit<Offer, 'id' | 'created_at' | 'status'>) => Promise<string> }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [raw, setRaw] = useState('');
  const [url, setUrl] = useState('');
  const [f, setF] = useState<null | { title: string; kind: string; ptype: string; price: string; area: string; dist: string; zone: string; sw: string; contact: string; notes: string; fromPpm: boolean; found: string[] }>(null);
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const dname = (d: D) => (ar ? d.ar : d.en);
  const num = (s: string) => { const v = Number(s.replace(/[,،٬\s]/g, '')); return v > 0 ? v : null; };

  function read() {
    setMsg('');
    if (!raw.trim()) { setMsg(T('الصق نص الإعلان أولاً.', 'Paste the ad text first.')); return; }
    const p = parseListing(`${url}\n${raw}`, districts);
    const d = p.district ? districts.find((x) => x.id === p.district) : null;
    const found = [p.price && T('السعر', 'price'), p.area && T('المساحة', 'area'), p.ptype && T('النوع', 'type'), d && T('الحي', 'district'), p.streetW && T('عرض الشارع', 'street width')].filter(Boolean) as string[];
    setF({ title: p.title, kind: p.kind, ptype: p.ptype ?? '', price: p.price ? String(p.price) : '', area: p.area ? String(p.area) : '', dist: d ? dname(d) : '', zone: '', sw: p.streetW ? String(p.streetW) : '', contact: '', notes: '', fromPpm: p.priceFromPpm, found });
    if (!url && p.url) setUrl(p.url);
  }
  const findD = (s: string) => { const k = normName(s); return k ? districts.find((d) => normName(d.ar) === k || normName(d.en) === k) ?? null : null; };

  async function save() {
    if (!f) return; setMsg('');
    const d = findD(f.dist);
    if (!f.title.trim()) { setMsg(T('اكتب عنواناً للعرض.', 'Give the offer a title.')); return; }
    if (!d || d.cx == null || d.cy == null) { setMsg(T('اختر الحي من القائمة: نحتاجه لوضع العرض على الخريطة ومقارنته بوسيط الحي.', 'Pick the district from the list: it places the offer on the map and compares it with the district median.')); return; }
    if (url && !/^https?:\/\//.test(url)) { setMsg(T('رابط الإعلان يجب أن يبدأ بـ https://', 'The ad link must start with https://')); return; }
    setBusy(true);
    const err = await onSave({ kind: f.kind as Offer['kind'], ptype: (f.ptype || null) as PType | null, title: f.title.trim().slice(0, 200), price_sar: num(f.price), area_m2: num(f.area),
      zone: f.zone || null, street_w: num(f.sw), district_id: d.id, lng: d.cx, lat: d.cy, loc_approx: true, source_url: url || null, contact: f.contact || null, notes: f.notes || null });
    setBusy(false);
    if (err) setMsg(err); else { setF(null); setRaw(''); setUrl(''); setMsg(T('تم حفظ العرض.', 'Offer saved.')); }
  }

  const price = f ? num(f.price) : null, area = f ? num(f.area) : null;
  const d = f ? findD(f.dist) : null;
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((o) => (o ? { ...o, [k]: e.target.value } : o));
  return (
    <section className="card paste">
      <h2>{T('لصق إعلان', 'Paste an ad')}</h2>
      <p className="note">{T('افتح الإعلان في عقار أو أي موقع، انسخ رابطه ونصّه والصقهما هنا. المنصة تقرأ السعر والمساحة والنوع والحي وعرض الشارع، وأنت تراجعها قبل الحفظ.', 'Open the ad on Aqar or any site, copy its link and text, and paste them here. The platform reads price, area, type, district and street width; you check them before saving.')}</p>
      <div className="prow">
        <label className="pf"><span>{T('رابط الإعلان', 'Ad link')}</span><input dir="ltr" value={url} onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://sa.aqar.fm/…" /></label>
      </div>
      <label className="pf"><span>{T('نص الإعلان', 'Ad text')}</span><textarea rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={T('مثال: أرض للبيع في حي الروضة، المساحة 900 م²، السعر 2,700,000 ريال، على شارع 20 م', 'e.g. Land for sale in Al Rawdah, 900 m², SAR 2,700,000, on a 20 m street')} /></label>
      <div className="fact"><button type="button" className="btn" onClick={read}>{T('اقرأ الإعلان', 'Read the ad')}</button></div>

      {f && (
        <div className="pastef">
          <p className="note">{f.found.length ? T(`قرأتُ من النص: ${f.found.join('، ')}. راجع كل خانة قبل الحفظ.`, `Read from the text: ${f.found.join(', ')}. Check every field before saving.`) : T('لم أجد أرقاماً واضحة في النص. عبّئ الخانات يدوياً.', 'No clear figures found in the text. Fill the fields by hand.')}</p>
          <div className="pills sm">
            <button type="button" aria-pressed={f.kind === 'sale'} onClick={() => setF({ ...f, kind: 'sale' })}>{T('للبيع', 'For sale')}</button>
            <button type="button" aria-pressed={f.kind === 'investment'} onClick={() => setF({ ...f, kind: 'investment' })}>{T('فرصة استثمارية', 'Investment')}</button>
          </div>
          <label className="pf"><span>{T('العنوان', 'Title')}</span><input value={f.title} onChange={set('title')} maxLength={200} /></label>
          <div className="prow">
            <label className="pf"><span>{T('نوع العقار', 'Property type')}</span><select value={f.ptype} onChange={set('ptype')}><option value="">{T('غير محدد', 'Not set')}</option>{PTYPES.map((x) => <option key={x.k} value={x.k}>{ar ? x.ar : x.en}</option>)}</select></label>
            <label className="pf"><span>{T('الحي', 'District')}</span><input value={f.dist} onChange={set('dist')} list="offer-districts" className={d ? '' : 'bad'} /></label>
          </div>
          <div className="prow">
            <label className="pf"><span>{T('السعر ر.س', 'Price SAR')}</span><input inputMode="decimal" dir="ltr" value={f.price} onChange={set('price')} /></label>
            <label className="pf"><span>{T('المساحة م²', 'Area m²')}</span><input inputMode="decimal" dir="ltr" value={f.area} onChange={set('area')} /></label>
          </div>
          {price && area ? <p className="note">{f.fromPpm ? T(`السعر محسوب: سعر المتر في الإعلان × المساحة. `, 'Price calculated: the ad\u2019s price per m² × area. ') : ''}{T(`= ${n0(Math.round(price / area))} ر.س/م² (السعر ÷ المساحة)`, `= ${n0(Math.round(price / area))} SAR/m² (price ÷ area)`)}{d?.med ? T(` · وسيط صفقات الحي ${n0(d.med)} ر.س/م²`, ` · district deals median ${n0(d.med)} SAR/m²`) : ''}</p> : null}
          <div className="prow">
            <label className="pf"><span>{T('النطاق', 'Zone')}</span><select value={f.zone} onChange={set('zone')}><option value="">{T('غير معروف', 'Unknown')}</option>{ZONES.map((z) => <option key={z.k} value={z.k}>{z.code} · {ar ? z.ar : z.en}</option>)}</select></label>
            <label className="pf"><span>{T('عرض الشارع م', 'Street width m')}</span><input inputMode="decimal" dir="ltr" value={f.sw} onChange={set('sw')} /></label>
          </div>
          <label className="pf"><span>{T('الوسيط أو المالك', 'Broker or owner')}</span><input value={f.contact} onChange={set('contact')} /></label>
          <label className="pf"><span>{T('ملاحظات', 'Notes')}</span><input value={f.notes} onChange={set('notes')} /></label>
          <p className="note">{T('الموقع على الخريطة سيكون تقريبياً (نقطة داخل الحي) لأن الإعلانات لا تعطي إحداثيات القطعة.', 'The map location will be approximate (a point inside the district) because ads do not give plot coordinates.')}</p>
          <div className="fact">
            <button type="button" className="btn" disabled={busy} onClick={save}>{busy ? T('جارٍ الحفظ…', 'Saving…') : T('حفظ العرض', 'Save offer')}</button>
            <button type="button" className="btn ghost" onClick={() => setF(null)}>{T('إلغاء', 'Cancel')}</button>
          </div>
        </div>
      )}
      {msg && <p className={`note${/تم|saved/i.test(msg) ? '' : ' err'}`}>{msg}</p>}
    </section>
  );
}
