'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { sb } from '@/lib/supabaseClient';
import { ZONES, type ZoneKey } from '@/lib/zoning';
import { n0 } from '@/lib/format';

export type Offer = {
  id: string; kind: 'sale' | 'investment'; title: string; price_sar: number | null; area_m2: number | null;
  zone: string | null; street_w: number | null; district_id: number | null; lng: number; lat: number;
  source_url: string | null; contact: string | null; notes: string | null; status: 'open' | 'closed'; created_at: string;
};

/** Internal offers live under the signed-in person's organisation (row-level security: members only). */
export function useOffers() {
  const [session, setSession] = useState<Session | null>(null);
  const [org, setOrg] = useState<string | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [err, setErr] = useState('');
  useEffect(() => {
    sb().auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb().auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  const load = useCallback(async (o: string) => {
    const { data, error } = await sb().from('offers').select('*').eq('org_id', o).order('created_at', { ascending: false });
    if (error) setErr(error.message); else setOffers((data ?? []) as Offer[]);
  }, []);
  useEffect(() => {
    if (!session) { setOrg(null); setOffers([]); return; }
    sb().rpc('ensure_workspace').then(({ data, error }) => { if (error) setErr(error.message); else { setOrg(data as string); load(data as string); } });
  }, [session, load]);
  const add = async (o: Omit<Offer, 'id' | 'created_at' | 'status'>) => {
    if (!org) return 'not signed in';
    const { error } = await sb().from('offers').insert({ ...o, org_id: org });
    if (error) return error.message;
    await sb().from('activity_log').insert({ org_id: org, action: `Added offer: ${o.title}`, user_id: session!.user.id });
    await load(org); return '';
  };
  const setStatus = async (id: string, status: 'open' | 'closed') => { await sb().from('offers').update({ status }).eq('id', id); if (org) await load(org); };
  const remove = async (id: string) => { await sb().from('offers').delete().eq('id', id); if (org) await load(org); };
  return { signedIn: !!session, org, offers, err, add, setStatus, remove };
}

export function OfferForm({ ar, at, district, districtId, init, onSave, onClose }: {
  ar: boolean; at: { lng: number; lat: number }; district: string | null; districtId: number | null;
  init?: { zone?: ZoneKey; area?: number | null; streetW?: number | null };
  onSave: (o: Omit<Offer, 'id' | 'created_at' | 'status'>) => Promise<string>; onClose: () => void;
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [f, setF] = useState({ kind: 'sale', title: '', price: '', area: init?.area ? String(init.area) : '', zone: init?.zone ?? '', sw: init?.streetW ? String(init.streetW) : '', url: '', contact: '', notes: '' });
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const num = (s: string) => { const v = Number(s.replace(/[,،\s]/g, '')); return v > 0 ? v : null; };
  const price = num(f.price), area = num(f.area);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((o) => ({ ...o, [k]: e.target.value }));
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg('');
    if (!f.title.trim()) { setMsg(T('اكتب عنواناً للعرض.', 'Give the offer a title.')); return; }
    if (f.url && !/^https?:\/\//.test(f.url)) { setMsg(T('رابط المصدر يجب أن يبدأ بـ https://', 'The source link must start with https://')); return; }
    setBusy(true);
    const err = await onSave({ kind: f.kind as Offer['kind'], title: f.title.trim(), price_sar: price, area_m2: area, zone: f.zone || null, street_w: num(f.sw),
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
      <p className="note pz">{T('العروض داخلية: يراها أعضاء مؤسستك فقط. أدخلها يدوياً واحفظ رابط المصدر.', 'Offers are internal: only your organisation\u2019s members see them. Enter them by hand and keep the source link.')}</p>
    </form>
  );
}

export function OfferCard({ o, ar, med, onClose, onStatus, onRemove, onCheck }: {
  o: Offer; ar: boolean; med: number | null; onClose: () => void; onStatus: (s: 'open' | 'closed') => void; onRemove: () => void; onCheck: () => void;
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const ppm = o.price_sar && o.area_m2 ? Math.round(o.price_sar / o.area_m2) : null;
  const diff = ppm && med ? (ppm / med - 1) * 100 : null;
  const z = ZONES.find((x) => x.k === o.zone);
  return (
    <div className="ppanel" role="dialog" aria-label={o.title}>
      <button className="x" onClick={onClose} aria-label={T('إغلاق', 'Close')}>×</button>
      <div className="fchip off"><i />{o.kind === 'sale' ? T('عرض للبيع', 'For sale') : T('فرصة استثمارية', 'Investment offer')}{o.status === 'closed' ? T(' · مغلق', ' · closed') : ''}</div>
      <h3>{o.title}</h3>
      <div className="pgrid">
        <span><b>{o.price_sar ? (o.price_sar / 1e6).toFixed(2) : '–'}</b>{T('مليون ر.س', 'SAR m')}</span>
        <span><b>{o.area_m2 ? n0(o.area_m2) : '–'}</b>{T('م²', 'm²')}</span>
        <span><b>{ppm ? n0(ppm) : '–'}</b>{T('ر.س/م²', 'SAR/m²')}</span>
        <span><b dir="ltr">{diff == null ? '–' : `${diff >= 0 ? '+' : ''}${diff.toFixed(0)}%`}</b>{T('عن وسيط الحي', 'vs district median')}</span>
      </div>
      {diff != null && <p className="note">{T(`وسيط سعر المتر لصفقات الحي المسجلة ${n0(med)} ر.س/م² (كل الأنواع، صكوك وزارة العدل).`, `District median for recorded deals is ${n0(med)} SAR/m² (all types, MoJ deeds).`)}</p>}
      <ul className="plist">
        {z && <li>{T('النطاق', 'Zone')}: {z.code} · {ar ? z.ar : z.en}{o.street_w ? T(` · شارع ${o.street_w} م`, ` · ${o.street_w} m street`) : ''}</li>}
        {o.contact && <li>{T('التواصل', 'Contact')}: {o.contact}</li>}
        {o.notes && <li>{o.notes}</li>}
        <li className="muted">{T('أُضيف', 'Added')} <bdi dir="ltr">{o.created_at.slice(0, 10)}</bdi></li>
      </ul>
      {o.source_url && <a className="src src-asm" href={o.source_url} target="_blank" rel="noreferrer"><i aria-hidden="true" />{T('المصدر: إعلان خارجي (سعر مطلوب، وليس صفقة مسجلة) ↗', 'Source: external ad (asking price, not a recorded deal) ↗')}</a>}
      <div className="fact">
        <button className="btn" onClick={onCheck}>{T('نظام البناء هنا', 'Building rules here')}</button>
        <button className="btn ghost" onClick={() => onStatus(o.status === 'open' ? 'closed' : 'open')}>{o.status === 'open' ? T('إغلاق العرض', 'Mark closed') : T('إعادة فتح', 'Reopen')}</button>
        <button className="btn ghost" onClick={() => { if (window.confirm(T('حذف هذا العرض؟', 'Delete this offer?'))) onRemove(); }}>{T('حذف', 'Delete')}</button>
      </div>
    </div>
  );
}
