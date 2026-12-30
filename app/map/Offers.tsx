'use client';
import { atlasCode } from '@/lib/atlasZones';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabaseClient';
import { ZONES, type ZoneKey } from '@/lib/zoning';
import { n0 } from '@/lib/format';
import { PTYPES, adFeatures, type PType } from '@/lib/listing';
import { invalidReason, type HideReason } from '@/lib/cleanOffers';
import type { AreaSrc } from '@/lib/adFacts';
import { enrich, readFeed, type Feed } from '@/lib/offersFeed';
import { refreshOffers } from '@/app/offers/actions';
import { compareWith, landDistrict, posName, type Pos } from '@/lib/landPrices';
import LandPrices, { useLand } from '@/components/LandPrices';
import OfferRules from './OfferRules';
import SimilarDeals from './SimilarDeals';
import AdStudy, { TakeDetails, useStudy } from './AdStudy';

export type Offer = {
  id: string; kind: 'sale' | 'investment'; title: string; price_sar: number | null; area_m2: number | null;
  zone: string | null; street_w: number | null; district_id: number | null; lng: number | null; lat: number | null;
  source_url: string | null; contact: string | null; notes: string | null; status: 'open' | 'closed'; created_at: string;
  ptype?: PType | null; map_district_id?: number | null; loc_approx?: boolean; loc_kind?: 'pin' | 'street' | 'district' | 'manual' | null; source?: string | null; land_use?: string | null; seen_at?: string | null;
  /** set when matching ads (same type, price, area and spot) were folded into this one */
  repeats?: number; alt?: [string, string | null] | null;
  /** price or area as typed in the ad, when the ad's own text corrects it or it cannot be right */
  price_ad?: number | null; area_ad?: number | null; area_bad?: boolean | null; price_bad?: boolean; loc_sure?: boolean | null; area_src?: AreaSrc | null; dim?: [number, number] | null; loc_doubt?: string | null;
  /** the unit is sold before it is finished (lib/offPlan.ts) */
  op?: number | null;
  /** units the ad's text lists with a price each, on the server only */
  units?: [number, number][];
  /** the plot's number, when the licence data in the ad names it and the pin was moved onto it */
  fix?: string | null;
  /** facts read from the ad text on the server, so lists do not need the text */
  feat?: { w: number | null; f: string[]; s: number | null; c: boolean } | null; gz?: string | null; gx?: string | null;
  /** what the Local Plan Atlas shows at the pin (lib/atlasZones.ts) */
  ga?: number | null;
  /** on the sea or Corniche, on a main street, behind one, or inside the district (commercial or residential); null without a confirmed pin */
  gp?: Pos | null; lite?: boolean;
};

/** Advertisers sometimes type the project's land area into a unit ad (e.g. a 9,582 m² "apartment" for SAR 548k).
 *  Such an area is shown with a warning and no SAR/m² is computed from it. */
export function areaDoubt(o: Pick<Offer, 'ptype' | 'price_sar' | 'area_m2' | 'area_bad' | 'source'>): boolean {
  if (!o.area_m2) return false;
  if (o.source === 'aqar' || o.source === 'bayut') return !!o.area_bad; // checked on the server with the ad's text (lib/adCheck.ts)
  if (o.ptype === 'apartment' || o.ptype === 'floor') {
    if (o.area_m2 > 1000) return true;
    if (o.price_sar && o.price_sar / o.area_m2 < 800) return true;
  }
  if ((o.ptype === 'building' || o.ptype === 'commercial') && o.price_sar && o.price_sar / o.area_m2 > 60000) return true;
  if (o.ptype === 'villa' && (o.area_m2 > 5000 || (o.price_sar && o.price_sar / o.area_m2 < 300))) return true;
  return false;
}
export const offerPpm = (o: Parameters<typeof areaDoubt>[0]) => (o.price_sar && o.area_m2 && !areaDoubt(o) ? Math.round(o.price_sar / o.area_m2) : null);

/** An area to print: a figure that cannot be right is never shown as if it were. */
export const areaText = (o: Offer, ar: boolean) => (!o.area_m2 ? '–' : areaDoubt(o) ? (ar ? 'غير مؤكدة' : 'unconfirmed') : `${o.area_src === 'twin' || o.area_src === 'list' ? '≈ ' : ''}${n0(o.area_m2)}`);
/** Says when a figure comes from the ad's text, or why the typed one is not used. */
export function figureNotes(o: Offer, ar: boolean): string[] {
  const out: string[] = [];
  if (o.area_ad && areaDoubt(o)) out.push(ar ? `كتب المعلن المساحة ${n0(o.area_ad)} م²، ولا تناسب السعر ونوع العقار (غالباً مساحة أرض المشروع)، فلا نستخدمها.${o.source === 'bayut' ? ' قد يذكر وصف الإعلان مساحة الوحدة نفسها، فافتح الإعلان للتأكد.' : ''}` : `The advertiser typed ${n0(o.area_ad)} m², which does not fit the price and type (usually the project's land), so it is not used.${o.source === 'bayut' ? ' The description may give the unit\'s own area: open the ad to check.' : ''}`);
  else if (o.area_ad && o.area_src === 'twin') out.push(ar ? `المساحة ${n0(o.area_m2)} م² من إعلان في عقار بالسعر نفسه وفي المكان نفسه، والأرجح أنه للشقة نفسها. خانة المساحة هنا تذكر ${n0(o.area_ad)} م²، وغالباً هي مساحة الأرض.` : `Area ${n0(o.area_m2)} m² is from an Aqar ad with the same price at the same spot, most likely the same flat. The area field here says ${n0(o.area_ad)} m², usually the land.`);
  else if (o.area_ad && (o.area_src === 'read' || o.area_src === 'list')) out.push(ar ? `المساحة ${n0(o.area_m2)} م² من ${o.area_src === 'read' ? 'وصف الإعلان في بيوت' : 'قائمة وحدات المشروع في إعلان آخر له'}. خانة المساحة تذكر ${n0(o.area_ad)} م²، وهي مساحة الأرض.` : `Area ${n0(o.area_m2)} m² is from ${o.area_src === 'read' ? 'the ad\'s description on Bayut' : 'the project\'s unit list in another of its ads'}. The area field says ${n0(o.area_ad)} m², which is the land.`);
  else if (o.area_ad) out.push(ar ? `المساحة ${n0(o.area_m2)} م² من نص الإعلان؛ خانة المساحة فيه تذكر ${n0(o.area_ad)} م².` : `Area ${n0(o.area_m2)} m² is from the ad's text; its area field says ${n0(o.area_ad)} m².`);
  if (o.price_ad) out.push(ar ? `السعر ${n0(o.price_sar)} من نص الإعلان؛ خانة السعر فيه تذكر ${n0(o.price_ad)}.` : `Price ${n0(o.price_sar)} is from the ad's text; its price field says ${n0(o.price_ad)}.`);
  return out;
}

type Store = { offers: Offer[]; hidden: Record<HideReason, number> | null; loaded: boolean; err: string };
// kept while the app is open, so moving between the map and the lists does not load everything again
let store: Store = { offers: [], hidden: null, loaded: false, err: '' };
let loading: Promise<void> | null = null;
const subs = new Set<(s: Store) => void>();
const put = (s: Partial<Store>) => { store = { ...store, ...s }; subs.forEach((f) => f(store)); };

/** The Atlas zone under a pin; the offer still works when it can't be read. */
const zoneAt = async (lng: number, lat: number) => { try { return (await import('@/lib/atlas')).atlasAt(lng, lat).then((h) => atlasCode(h) || null, () => null); } catch { return null; } };

/** The position needs the coast line, so it is loaded only when the team's own pins have to be placed. */
const placed = async (row: Offer): Promise<Offer> => { const o = enrich({ ...row, ga: row.ptype === 'land' && row.lng != null && row.lat != null && (row.loc_kind === 'pin' || row.loc_kind === 'manual') ? await zoneAt(row.lng, row.lat) : null }); return { ...o, gp: (await import('@/lib/position')).positionOf(o) }; };

/** The checked list (/api/offers) plus, read live, whatever the team added, pinned or closed. */
async function loadOffers() {
  try {
    const [res, mine] = await Promise.all([fetch('/api/offers'), sb().from('offers').select('*').is('org_id', null).is('gone', null).or('source.is.null,loc_kind.eq.manual,status.eq.closed').limit(1000)]);
    if (!res.ok) throw new Error(String(res.status));
    const feed = (await new Response(res.body!.pipeThrough(new DecompressionStream('gzip'))).json()) as Feed;
    const m = new Map(readFeed(feed).map((o) => [o.id, o]));
    for (const o of (mine.data ?? []) as Offer[]) { const x = await placed(o); if (invalidReason(x) !== 'area_unsure') m.set(o.id, { ...x, repeats: m.get(o.id)?.repeats, alt: m.get(o.id)?.alt }); }
    put({ offers: [...m.values()], hidden: feed.hidden, loaded: true, err: '' });
  } catch (e) { put({ loaded: true, err: e instanceof Error ? e.message : String(e) }); }
}

/** Offers are open to everyone using the platform (internal use, no sign-in): rows with org_id null. */
export function useOffers() {
  const [s, setS] = useState<Store>(store);
  useEffect(() => {
    subs.add(setS); setS(store);
    if (!store.loaded || store.err) loading ??= loadOffers().finally(() => { loading = null; });
    return () => { subs.delete(setS); };
  }, []);
  const patch = (id: string, x: Partial<Offer>) => put({ offers: store.offers.map((o) => (o.id === id ? { ...o, ...x } : o)) });
  const add = async (o: Omit<Offer, 'id' | 'created_at' | 'status'>) => {
    const { data, error } = await sb().from('offers').insert(o).select('*').single();
    if (error) return error.message;
    const row = await placed(data as Offer); put({ offers: [row, ...store.offers] }); void refreshOffers(); return '';
  };
  const setStatus = async (id: string, status: 'open' | 'closed') => {
    const { error } = await sb().from('offers').update({ status }).eq('id', id);
    if (error) put({ err: error.message }); else { patch(id, { status }); void refreshOffers(); }
  };
  /** Pin an offer by hand at the exact spot (kept through later imports). */
  const setLoc = async (id: string, lng: number, lat: number) => {
    const { error } = await sb().from('offers').update({ lng, lat, loc_kind: 'manual', loc_approx: false }).eq('id', id);
    if (!error) { const was = store.offers.find((o) => o.id === id); const at = { lng, lat, loc_kind: 'manual' as const, loc_approx: false, ...(was?.ptype === 'land' ? { gx: (await import('@/lib/axes')).offerAxis({ ...was, lng, lat }), ga: await zoneAt(lng, lat), gz: null } : {}) };
      patch(id, was ? { ...at, gp: (await import('@/lib/position')).positionOf({ ...was, ...at }) } : at); void refreshOffers(); }
    return error?.message ?? '';
  };
  const remove = async (id: string) => {
    const { error } = await sb().from('offers').delete().eq('id', id);
    if (error) put({ err: error.message }); else { put({ offers: store.offers.filter((o) => o.id !== id) }); void refreshOffers(); }
  };
  return { ...s, add, setStatus, setLoc, remove };
}

/** One offer with its ad text, read when its card opens. */
function useFull(o: Offer): Offer {
  const [x, setX] = useState<{ id: string; notes: string | null; contact: string | null } | null>(null);
  useEffect(() => {
    if (!o.lite) return; let live = true;
    sb().from('offers').select('id,notes,contact').eq('id', o.id).single().then(({ data }) => { if (live && data) setX(data as { id: string; notes: string | null; contact: string | null }); });
    return () => { live = false; };
  }, [o.id, o.lite]);
  return x?.id === o.id ? { ...o, notes: x.notes, contact: x.contact } : o;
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

export function OfferCard({ o: base, ar, med, onClose, onStatus, onRemove, onCheck, onLocate, readOnly, district }: {
  o: Offer; ar: boolean; med: number | null; district?: string | null; onClose: () => void; onStatus: (s: 'open' | 'closed') => void; onRemove: () => void; onCheck: () => void; onLocate?: () => void; readOnly?: boolean;
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const o = useFull(base);
  const ppm = offerPpm(o);
  const land = useLand(); const cmp = compareWith(o, med, land);
  const study = useStudy(o, ar, land); const [take, setTake] = useState(false);
  const diff = ppm && cmp.med ? (ppm / cmp.med - 1) * 100 : null;
  const z = ZONES.find((x) => x.k === o.zone);
  return (
    <div className="ppanel" role="dialog" aria-label={o.title}>
      <button className="x" onClick={onClose} aria-label={T('إغلاق', 'Close')}>×</button>
      <div className="fchip off"><i />{o.kind === 'sale' ? T('عرض للبيع', 'For sale') : T('فرصة استثمارية', 'Investment offer')}{o.status === 'closed' ? T(' · مغلق', ' · closed') : ''}</div>
      <h3>{o.title}</h3>
      <div className="pgrid">
        <span><b>{o.price_sar ? (o.price_sar / 1e6).toFixed(2) : '–'}</b>{T('مليون ر.س', 'SAR m')}</span>
        <span><b style={areaDoubt(o) ? { fontSize: 13 } : undefined}>{areaText(o, ar)}</b>{areaDoubt(o) ? T('المساحة', 'area') : T('م²', 'm²')}</span>
        <span><b>{ppm ? n0(ppm) : '–'}</b>{T('ر.س/م²', 'SAR/m²')}</span>
        {cmp.kind === 'front' ? <span><b style={{ fontSize: 13 }}>{posName(o.gp!, ar)}</b>{T('موقع الأرض', 'position')}</span>
          : <span><b dir="ltr">{diff == null ? '–' : `${diff >= 0 ? '+' : ''}${diff.toFixed(0)}%`}</b>{cmp.kind === 'all' ? T('عن وسيط الحي', 'vs district median') : T('عن صفقات أراضي الحي', 'vs district land deals')}</span>}
      </div>
      <div className="fact two">
        {o.source_url && <a className="btn" href={o.source_url} target="_blank" rel="noreferrer">{T('فتح الإعلان ↗', 'Open ad ↗')}</a>}
        <button className="btn ghost" aria-expanded={take} onClick={() => setTake((v) => !v)}>{T('أخذ التفاصيل', 'Take details')}</button>
        {!readOnly && (locKind(o) === 'pin' || locKind(o) === 'manual') && <a className="btn ghost" href={`/falcon?o=${o.id}`}>{T('طِر إليه مع الصقر', 'Fly there')}</a>}
        <a className="btn ghost" href={`/report/${o.id}`} target="_blank" rel="noreferrer">{T('تقرير صفحة واحدة', 'One-page report')}</a>
      </div>
      {take && <TakeDetails o={o} ar={ar} study={study} district={district ?? null} />}
      {figureNotes(o, ar).map((x) => <p key={x} className="note">{x}</p>)}
      <AdStudy study={study} ar={ar} />
      <details className="fdet"><summary>{T('مقارنة السعر بالصفقات', 'Price against recorded deals')}</summary>
      {o.ptype === 'land' && <LandPrices land={land} did={landDistrict(o)} at={o.gp ?? null} ar={ar} />}
      {o.ptype !== 'land' && o.gp === 's' && <p className="note">{T('العقار قريب من البحر، ووسيط الحي يخلطه بالعقارات الداخلية، فلا تعتمد على النسبة وحدها.', 'This property is near the sea and the district median mixes it with inland ones, so do not rely on the percentage alone.')}</p>}
      {diff != null && cmp.kind === 'all' && <p className="note">{T(`وسيط سعر المتر لصفقات الحي المسجلة ${n0(med)} ر.س/م² (كل الأنواع، صكوك وزارة العدل).`, `District median for recorded deals is ${n0(med)} SAR/m² (all types, MoJ deeds).`)}</p>}
      <SimilarDeals o={o} ar={ar} />
      </details>
      <details className="fdet"><summary>{T('مواصفات العقار', 'Property details')}</summary>
      <OfferFacts o={o} ar={ar} />
      <ul className="plist">
        {o.ptype && <li>{T('نوع العقار', 'Property type')}: {(() => { const x = PTYPES.find((y) => y.k === o.ptype); return x ? (ar ? x.ar : x.en) : o.ptype; })()}</li>}
        <li className="muted">{locNote(o, ar)}</li>
        {z && <li>{T('النطاق', 'Zone')}: {z.code} · {ar ? z.ar : z.en}{o.street_w ? T(` · شارع ${o.street_w} م`, ` · ${o.street_w} m street`) : ''}</li>}
        {o.repeats ? <li>{T(`نُشر ${o.repeats} مرات بالنوع والسعر والمساحة نفسها في الحي، ونعرضه مرة واحدة (قد تكون وحدات متطابقة في مشروع واحد)`, `Posted ${o.repeats} times with the same type, price and area in this district; shown once (these may be identical units in one project)`)}</li> : null}
        {o.contact && <li>{T('التواصل', 'Contact')}: {o.contact}</li>}
        {o.notes && <li className="onotes" dir="auto">{o.notes}</li>}
        <li className="muted">{T('أُضيف', 'Added')} <bdi dir="ltr">{o.created_at.slice(0, 10)}</bdi></li>
      </ul>
      </details>
      <details className="fdet"><summary>{T('نظام البناء', 'Building rules')}</summary>
      <OfferRules o={o} ar={ar} />
        <button className="btn ghost" onClick={onCheck}>{T('نظام البناء هنا', 'Building rules here')}</button>
      </details>
      {o.source_url && <a className="src src-asm" href={o.source_url} target="_blank" rel="noreferrer"><i aria-hidden="true" />{T('المصدر: إعلان خارجي (سعر مطلوب، وليس صفقة مسجلة) ↗', 'Source: external ad (asking price, not a recorded deal) ↗')}</a>}
      {!readOnly && <details className="fdet"><summary>{T('إدارة العرض', 'Manage this offer')}</summary>
      <div className="fact">
        {onLocate && <button className="btn ghost" onClick={onLocate}>{locKind(o) === 'pin' || locKind(o) === 'manual' ? T('تعديل الموقع', 'Move pin') : T('حدد الموقع بدقة', 'Pin exact spot')}</button>}
        <button className="btn ghost" onClick={() => onStatus(o.status === 'open' ? 'closed' : 'open')}>{o.status === 'open' ? T('إغلاق العرض', 'Mark closed') : T('إعادة فتح', 'Reopen')}</button>
        <button className="btn ghost" onClick={() => { if (window.confirm(T('حذف هذا العرض؟', 'Delete this offer?'))) onRemove(); }}>{T('حذف', 'Delete')}</button>
      </div>
      </details>}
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
  const a = o.feat ? null : adFeatures(`${o.title ?? ''}\n${o.notes ?? ''}`);
  const f = a ? { facade: a.facade, streets: a.streets, corner: a.corner, w: a.widths[0] ?? null } : { facade: o.feat!.f, streets: o.feat!.s, corner: o.feat!.c, w: o.feat!.w };
  const w = o.street_w ? Number(o.street_w) : f.w;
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
  if (o.loc_doubt) return ar ? `الموقع: نص الإعلان يذكر حي ${o.loc_doubt} بينما دبوسه في حي آخر بعيد عنه، لذلك لا يظهر على الخريطة حتى يتأكد` : `Location: the ad's text names ${o.loc_doubt} but its pin is in another district far from it, so it is not on the map until confirmed`;
  if (o.fix) return ar ? `الموقع: القطعة رقم ${o.fix} المذكورة في بيانات ترخيص المشروع، حددناها تقديرياً بأبعادها وشارعها. دبوس المعلن كان بعيداً عنها أو على طرفها` : `Location: plot ${o.fix}, named in the project's licence data and placed by its size and street (an estimate). The advertiser's pin was off it or at its edge`;
  if (k === 'pin' && o.loc_sure) return ar ? 'الموقع: أكده المعلن في الإعلان (علامة "موقع دقيق" في عقار)' : 'Location: confirmed by the advertiser (Aqar\'s "exact location" mark)';
  if (k === 'pin') return ar ? 'الموقع: النقطة التي حددها المعلن في الإعلان' : 'Location: the pin the advertiser set in the ad';
  if (k === 'street') return ar ? 'الموقع: على الشارع المذكور في الإعلان داخل الحي (موقع القطعة على الشارع غير معلن)' : 'Location: on the street the ad names, inside the district (plot position on the street not given)';
  if (k === 'district') return ar ? 'الموقع: لا توجد نقطة مؤكدة في الإعلان، لذلك لا يظهر على الخريطة' : 'Location: the ad has no confirmed pin, so it is not shown on the map';
  return ar ? 'الموقع: حدده فريق المنصة يدوياً' : 'Location: placed by hand by the team';
}
