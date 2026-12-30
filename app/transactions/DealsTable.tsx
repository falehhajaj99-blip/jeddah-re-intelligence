'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Deed } from '@/lib/db';
import { dealPath, officialFile, quarterOf } from '@/lib/mojFiles';

const SUPA = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const H = KEY ? { apikey: KEY, Authorization: `Bearer ${KEY}` } : undefined;

const n0 = (v: number | null | undefined) => (v == null || !isFinite(v) ? '–' : Math.round(v).toLocaleString('en-US'));
const ppsmOf = (d: Deed) => (d.area_m2 > 0 ? d.price_sar / d.area_m2 : null);

export default function DealsTable({ rows: first, total, query, ar }: { rows: Deed[]; total: number; query: string; ar: boolean }) {
  const [rows, setRows] = useState(first); const [more, setMore] = useState<'' | 'busy' | 'err'>('');
  const loadMore = async () => {
    setMore('busy');
    try {
      const r = await fetch(`${SUPA}/rest/v1/${query}&offset=${rows.length}`, { headers: H }); if (!r.ok) throw new Error();
      const next: Deed[] = await r.json(); setRows((x) => [...x, ...next.filter((d) => !x.some((y) => y.ref === d.ref))]); setMore('');
    } catch { setMore('err'); }
  };
  // a link to one deal (its full reference number) opens that deal's card at once
  const [open, setOpen] = useState<Deed | null>(first.length === 1 && query.includes(`ref=like.${first[0].ref}*`) ? first[0] : null);
  const T = (a: string, e: string) => (ar ? a : e);
  const cls: Record<string, string> = { residential: T('سكني', 'Residential'), commercial: T('تجاري', 'Commercial'), agricultural: T('زراعي', 'Agricultural'), other: T('أخرى', 'Other') };
  const dn = (d: Deed) => (d.districts ? (ar ? d.districts.name_ar : d.districts.name_en ?? d.districts.name_ar) : '–');
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);

  return (
    <>
      <div className="scroll">
        <table className="t deals">
          <thead><tr><th>{T('التاريخ', 'Date')}</th><th>{T('الحي', 'District')}</th><th>{T('التصنيف', 'Class')}</th><th className="num">{T('المساحة م²', 'Area m²')}</th><th className="num">{T('السعر ر.س', 'Price SAR')}</th><th className="num">{T('ر.س/م²', 'SAR/m²')}</th><th>{T('المرجع', 'Reference')}</th><th aria-label={T('تفاصيل', 'Details')} /></tr></thead>
          <tbody>{rows.map((r) => {
            const p = ppsmOf(r); const multi = (r.property_count ?? 1) > 1;
            return (
              <tr key={r.ref} className={r.is_valid_for_pricing ? '' : 'flagged'} onClick={() => setOpen(r)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(r)}>
                <td style={{ whiteSpace: 'nowrap' }}><bdi dir="ltr">{r.deal_date}</bdi></td>
                <td>{dn(r)}</td>
                <td className="cl">{cls[r.property_class]}{r.property_type ? ` · ${r.property_type}` : ''}{multi && <span className="pill tiny">{r.property_count} {T('عقارات', 'units')}</span>}</td>
                <td className="num" data-l={T('المساحة م²', 'Area m²')}>{n0(r.area_m2)}</td>
                <td className="num" data-l={T('السعر ر.س', 'Price SAR')}>{n0(r.price_sar)}</td>
                <td className="num" data-l={T('ر.س/م²', 'SAR/m²')}>{n0(p)}{!r.is_valid_for_pricing && <span className="pill tiny no" title={T('خارج الإحصاءات', 'Left out of statistics')}>!</span>}</td>
                <td className="dref" data-l={T('المرجع الرسمي', 'Official reference')}><a href={officialFile(r.deal_date)} target="_blank" rel="noopener noreferrer" title={T('ملف وزارة العدل لهذا الربع', 'The Ministry of Justice file for this quarter')} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}><bdi dir="ltr">{r.ref}</bdi> <span aria-hidden="true">↗</span></a></td>
                <td className="chev">›</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      {rows.length < total && <div className="morerow">
        <button className="btn ghost" onClick={loadMore} disabled={more === 'busy'}>{more === 'busy' ? T('جارٍ التحميل…', 'Loading…') : T(`عرض المزيد (${n0(rows.length)} من ${n0(total)})`, `Show more (${n0(rows.length)} of ${n0(total)})`)}</button>
        {more === 'err' && <span className="note err">{T('تعذّر التحميل، حاول مرة أخرى.', 'Could not load, try again.')}</span>}
      </div>}
      {open && <DealSheet d={open} ar={ar} cls={cls} dn={dn(open)} onClose={() => setOpen(null)} />}
    </>
  );
}

type Comp = { n: number; med: number | null; p25: number | null; p75: number | null; rank: number | null; dmed: number | null };

function DealSheet({ d, ar, cls, dn, onClose }: { d: Deed; ar: boolean; cls: Record<string, string>; dn: string; onClose: () => void }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const p = ppsmOf(d); const units = d.property_count ?? 1;
  const [c, setC] = useState<Comp | null>(null);

  useEffect(() => {
    setC(null);
    if (!SUPA || !H || !d.district_id) return;
    const dt = new Date(d.deal_date); const a = new Date(dt); a.setMonth(a.getMonth() - 12); const b = new Date(dt); b.setMonth(b.getMonth() + 12);
    const lo = Math.round(d.area_m2 * 0.5), hi = Math.round(d.area_m2 * 1.5);
    const iso = (x: Date) => x.toISOString().slice(0, 10);
    const url = `${SUPA}/rest/v1/rpc/deed_stats?p_districts={${d.district_id}}&p_classes={${d.property_class}}&p_amin=${lo}&p_amax=${hi}&p_from=${iso(a)}&p_to=${iso(b)}${p != null ? `&p_rank=${p}` : ''}`;
    Promise.all([
      fetch(url, { headers: H }).then((r) => (r.ok ? r.json() : [])),
      fetch(`${SUPA}/rest/v1/district_year_stats?select=yr,median_ppsm&district_id=eq.${d.district_id}&yr=eq.${dt.getFullYear()}`, { headers: H }).then((r) => (r.ok ? r.json() : [])),
    ]).then(([[c0], ys]: [{ n_valid: number; median: number | null; p25: number | null; p75: number | null; below: number }[], { median_ppsm: number }[]]) => {
      const n = c0?.n_valid ?? 0;
      setC({ n, med: c0?.median ?? null, p25: c0?.p25 ?? null, p75: c0?.p75 ?? null, rank: p != null && n ? Math.round((c0.below / n) * 100) : null, dmed: ys[0]?.median_ppsm ?? null });
    }).catch(() => setC({ n: 0, med: null, p25: null, p75: null, rank: null, dmed: null }));
  }, [d, p]);

  const vsMed = c?.med && p ? p / c.med - 1 : null;
  const reason = d.quality_flag === 'outlier_area_price'
    ? T('السعر أو المساحة غير منطقيين (مثلاً سعر المتر أقل من 100 أو أعلى من 60,000 ر.س)، لذا لا يدخل في الإحصاءات.', 'Price or area looks implausible (for example under SAR 100 or over 60,000 per m²), so it is left out of statistics.')
    : d.quality_flag === 'multi_property'
      ? T('صك لعدة عقارات بسعر متر غير منطقي، لذا لا يدخل في الإحصاءات.', 'Multi-property deed with an implausible price per m², so it is left out of statistics.')
      : null;

  return (
    <div className="dback" onClick={onClose}>
      <aside className="dsheet" role="dialog" aria-modal="true" aria-label={T('تفاصيل الصفقة', 'Deal details')} onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="mph">
          <div>
            <div className="eyebrow">{T('صفقة', 'Deal')} · <bdi dir="ltr">{d.deal_date}</bdi></div>
            <h2>{dn} · {cls[d.property_class]}{d.property_type ? ` · ${d.property_type}` : ''}</h2>
          </div>
          <button className="x" onClick={onClose} aria-label={T('إغلاق', 'Close')}>×</button>
        </div>

        <div className="kgrid">
          <div className="k"><div className="l">{T('السعر', 'Price')}</div><div className="v">{n0(d.price_sar)}</div><div className="u">{T('ر.س', 'SAR')}</div></div>
          <div className="k"><div className="l">{T('المساحة', 'Area')}</div><div className="v">{n0(d.area_m2)}</div><div className="u">{T('م²', 'm²')}</div></div>
          <div className="k hl"><div className="l">{T('سعر المتر', 'Price per m²')}</div><div className="v">{n0(p)}</div><div className="u">{T('ر.س/م²', 'SAR/m²')}</div></div>
        </div>
        <div className="calc" dir="ltr">{n0(d.price_sar)} ÷ {n0(d.area_m2)} m² = <b>{n0(p)}</b> SAR/m²</div>
        {units > 1 && (
          <p className="note">{T(`الصك يشمل ${units} عقارات بمساحة إجمالية ${n0(d.area_m2)} م². المتوسط لكل عقار: ${n0(d.area_m2 / units)} م² و ${n0(d.price_sar / units)} ر.س.`, `The deed covers ${units} properties totalling ${n0(d.area_m2)} m². Average per property: ${n0(d.area_m2 / units)} m² and SAR ${n0(d.price_sar / units)}.`)}</p>
        )}
        {reason && <div className="alert" style={{ padding: '10px 12px' }}>{reason}</div>}

        <section className="dsec">
          <h3>{T('مقارنة بصفقات مشابهة', 'Against similar deals')}</h3>
          <p className="note">{T(`نفس الحي والتصنيف، مساحة ${n0(d.area_m2 * 0.5)}–${n0(d.area_m2 * 1.5)} م²، خلال 12 شهراً قبل وبعد الصفقة.`, `Same district and class, ${n0(d.area_m2 * 0.5)}–${n0(d.area_m2 * 1.5)} m², within 12 months either side.`)}</p>
          {c == null ? <div className="skel" style={{ height: 90 }} /> : c.n < 3 ? <p className="note">{T('لا توجد صفقات مشابهة كافية للمقارنة.', 'Not enough similar deals to compare.')}</p> : (
            <>
              <div className="kgrid">
                <div className="k"><div className="l">{T('صفقات مشابهة', 'Similar deals')}</div><div className="v">{c.n}</div></div>
                <div className="k"><div className="l">{T('الوسيط', 'Median')}</div><div className="v">{n0(c.med)}</div><div className="u">{T('ر.س/م²', 'SAR/m²')}</div></div>
                <div className="k"><div className="l">{T('مقابل الوسيط', 'vs median')}</div><div className={`v ${(vsMed ?? 0) >= 0 ? 'pos' : 'neg'}`}><bdi dir="ltr">{vsMed == null ? '–' : `${vsMed > 0 ? '+' : ''}${(vsMed * 100).toFixed(1)}%`}</bdi></div></div>
              </div>
              {c.p25 != null && c.p75 != null && p != null && (
                <div className="range" dir="ltr">
                  {(() => {
                    const lo = Math.min(c.p25, p) * 0.9, hi = Math.max(c.p75, p) * 1.1; const x = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
                    return (<>
                      <div className="rtrack"><span className="riqr" style={{ left: x(c.p25), width: `calc(${x(c.p75)} - ${x(c.p25)})` }} /><span className="rmed" style={{ left: x(c.med!) }} /><span className="rdot" style={{ left: x(p) }} /></div>
                      <div className="rlab"><span style={{ left: x(c.p25) }}>{n0(c.p25)}</span><span style={{ left: x(c.p75) }}>{n0(c.p75)}</span></div>
                    </>);
                  })()}
                  <div className="note" dir={ar ? 'rtl' : 'ltr'}>{T(`الشريط: النطاق بين الربيع الأدنى والأعلى. الخط: الوسيط. النقطة: هذه الصفقة (أعلى من ${c.rank}% من الصفقات المشابهة).`, `Band: 25th–75th percentile. Line: median. Dot: this deal (above ${c.rank}% of similar deals).`)}</div>
                </div>
              )}
            </>
          )}
          {c?.dmed != null && <p className="note">{T(`وسيط الحي لكل الصفقات في ${d.deal_date.slice(0, 4)}: ${n0(c.dmed)} ر.س/م².`, `District median for all deals in ${d.deal_date.slice(0, 4)}: SAR ${n0(c.dmed)}/m².`)}</p>}
        </section>

        <section className="dsec">
          <h3>{T('الموقع والشوارع', 'Location and streets')}</h3>
          {d.district_id ? <MiniMap id={d.district_id} /> : <p className="note">–</p>}
          <details className="fdet"><summary>{T('لماذا لا يظهر موقع القطعة نفسها؟', 'Why is the plot itself not shown?')}</summary><p className="note">{T('الخريطة تُظهر حدود الحي وأسماء الشوارع فوق صور الأقمار الصناعية. بيانات وزارة العدل المفتوحة لا تحدد موقع القطعة داخل الحي ولا عدد الشوارع المطلة عليها أو عرضها؛ هذه المعلومات موجودة في الصك نفسه وفي السجل العقاري وتحتاج ترخيصاً للوصول إليها.', 'The map shows the district boundary and street names over satellite imagery. MoJ open data does not locate the plot inside the district or say how many streets it faces or their widths; that is on the deed itself and in the Real Estate Registry, which needs licensed access.')}</p></details>
          {(d.plan_no || d.plot_no) && <p className="note">{T('رقم المخطط', 'Plan no.')}: <b>{d.plan_no ?? '–'}</b> · {T('رقم القطعة', 'Plot no.')}: <b>{d.plot_no ?? '–'}</b></p>}
        </section>

        <DealRef d={d} ar={ar} />

        <details className="fdet"><summary>{T('بيانات السجل', 'Record')}</summary>
          <table className="t kv"><tbody>
            <tr><th>{T('رقم الصك المرجعي', 'MoJ reference')}</th><td className="mono">{d.ref}</td></tr>
            <tr><th>{T('عدد العقارات', 'Properties in deed')}</th><td>{units}</td></tr>
            <tr><th>{T('ملف المصدر', 'Source file')}</th><td className="mono">{d.source_file}</td></tr>
            <tr><th>{T('في الإحصاءات', 'In statistics')}</th><td>{d.is_valid_for_pricing ? T('نعم', 'Yes') : T('لا', 'No')}</td></tr>
          </tbody></table>
        </details>

        <div className="mact">
          {d.district_id && <Link className="btn" href={`/map?d=${d.district_id}`}>{T('الحي على الخريطة', 'District on map')}</Link>}
          {p != null && d.district_id && <Link className="btn ghost" href={`/feasibility?land=${Math.round(p)}&d=${d.district_id}`}>{T('جدوى بهذا السعر', 'Feasibility at this price')}</Link>}
        </div>
      </aside>
    </div>
  );
}

/** Where this deal can be checked: its number, the Ministry's own file, and a lasting link to this card. */
function DealRef({ d, ar }: { d: Deed; ar: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [done, setDone] = useState<'' | 'ref' | 'link'>('');
  const copy = (k: 'ref' | 'link', text: string) => { navigator.clipboard?.writeText(text).then(() => setDone(k), () => {}); };
  return (
    <section className="dsec">
      <h3>{T('مرجع الصفقة', 'Deal reference')}</h3>
      <p className="dref-n"><span>{T('الرقم المرجعي لدى وزارة العدل', 'Ministry of Justice reference')}</span> <b className="mono" dir="ltr">{d.ref}</b></p>
      <div className="mact">
        <a className="btn" href={officialFile(d.deal_date)} target="_blank" rel="noopener noreferrer">{T('الملف الرسمي', 'Official file')} <bdi dir="ltr">{quarterOf(d.deal_date)}</bdi> ↗</a>
        <button className="btn ghost" onClick={() => copy('ref', d.ref)}>{done === 'ref' ? T('نُسخ الرقم', 'Number copied') : T('نسخ الرقم', 'Copy number')}</button>
        <button className="btn ghost" onClick={() => copy('link', location.origin + dealPath(d))}>{done === 'link' ? T('نُسخ الرابط', 'Link copied') : T('نسخ رابط الصفقة', 'Copy deal link')}</button>
      </div>
      <p className="note">{T('الوزارة تنشر ملفاً لكل ربع سنة وليس صفحة لكل صفقة: حمّل الملف وابحث فيه عن الرقم. سجل الصفقات في البورصة العقارية لا يفتح إلا بتسجيل الدخول عبر النفاذ الوطني.', 'The Ministry publishes one file per quarter, not a page per deal: download the file and search it for the number. Deal records on the Real Estate Market platform open only after a Nafath sign-in.')}</p>
    </section>
  );
}

function MiniMap({ id }: { id: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import('maplibre-gl').Map | null = null; let dead = false;
    (async () => {
      if (!SUPA || !H) return;
      const [ml, f] = await Promise.all([import('maplibre-gl'), fetch(`${SUPA}/rest/v1/rpc/district_geom?p_id=${id}`, { headers: H }).then((r) => (r.ok ? r.json() : null))]);
      if (dead || !box.current || !f?.geometry) return;
      ml.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      const cs: number[][] = JSON.stringify(f.geometry.coordinates).match(/-?\d+\.\d+,-?\d+\.\d+/g)!.map((s) => s.split(',').map(Number));
      const b: [number, number, number, number] = [Math.min(...cs.map((c) => c[0])), Math.min(...cs.map((c) => c[1])), Math.max(...cs.map((c) => c[0])), Math.max(...cs.map((c) => c[1]))];
      map = new ml.Map({
        container: box.current, bounds: b, fitBoundsOptions: { padding: 24 }, attributionControl: { compact: true },
        style: { version: 8, sources: {
          sat: { type: 'raster', tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar' },
          roads: { type: 'raster', tiles: [`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
          lbl: { type: 'raster', tiles: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
          d: { type: 'geojson', data: f },
        }, layers: [
          { id: 'sat', type: 'raster', source: 'sat' },
          { id: 'fill', type: 'fill', source: 'd', paint: { 'fill-color': '#1E7D46', 'fill-opacity': 0.12 } },
          { id: 'roads', type: 'raster', source: 'roads' },
          { id: 'lbl', type: 'raster', source: 'lbl' },
          { id: 'line', type: 'line', source: 'd', paint: { 'line-color': '#1E7D46', 'line-width': 3 } },
        ] },
      });
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
    })();
    return () => { dead = true; map?.remove(); };
  }, [id]);
  return <div ref={box} className="minimap" dir="ltr" />;
}
