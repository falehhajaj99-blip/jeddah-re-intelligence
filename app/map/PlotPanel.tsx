'use client';
import { useMemo, useState } from 'react';
import { ZONES, plotRules, type ZoneKey } from '@/lib/zoning';
import { n0 } from '@/lib/format';

export type PlotPick = { lng: number; lat: number; district: string | null; med: number | null };

const DOC = 'وثيقة أنظمة وضوابط البناء للمخطط المحلي لمحافظة جدة، أمانة محافظة جدة 1447هـ/2025م';
const DOC_EN = 'Jeddah Local Plan Building Regulations, Jeddah Municipality, 1447H/2025';

/** Plot check: the person picks the zone code (from the Local Plan Atlas) and enters area and street width;
 *  the panel shows what the general rules allow, each line with its article. */
export default function PlotPanel({ pick, ar, onClose, onOffer, init }: {
  pick: PlotPick; ar: boolean; onClose: () => void; onOffer?: (z: { zone: ZoneKey; area: number | null; streetW: number | null }) => void;
  init?: { zone?: ZoneKey; area?: number | null; streetW?: number | null };
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const L = (x: { ar: string; en: string }) => (ar ? x.ar : x.en);
  const [zone, setZone] = useState<ZoneKey>(init?.zone ?? 'sa');
  const [area, setArea] = useState(init?.area ? String(init.area) : '');
  const [sw, setSw] = useState(init?.streetW ? String(init.streetW) : '');
  const a = Number(area.replace(/[,،\s]/g, '')); const w = Number(sw.replace(/[,،\s]/g, ''));
  const r = useMemo(() => (a > 0 ? plotRules(zone, a, w > 0 ? w : null) : null), [zone, a, w]);
  const gmaps = `https://www.google.com/maps?q=${pick.lat.toFixed(6)},${pick.lng.toFixed(6)}`;

  return (
    <div className="ppanel" role="dialog" aria-label={T('فحص قطعة أرض', 'Plot check')}>
      <button className="x" onClick={onClose} aria-label={T('إغلاق', 'Close')}>×</button>
      <div className="fchip"><i />{T('نظام البناء المصرح به', 'Permitted building system')}</div>
      <h3>{pick.district ?? T('موقع مختار', 'Selected spot')}</h3>
      <div className="pcoord" dir="ltr">{pick.lat.toFixed(5)}, {pick.lng.toFixed(5)} · <a href={gmaps} target="_blank" rel="noreferrer">Google Maps ↗</a></div>

      <label className="pf"><span>{T('نطاق الاستعمال في أطلس المخطط المحلي', 'Land-use zone in the Local Plan Atlas')}</span>
        <select value={zone} onChange={(e) => setZone(e.target.value as ZoneKey)}>
          {ZONES.map((z) => <option key={z.k} value={z.k}>{z.code} · {ar ? z.ar : z.en}</option>)}
        </select>
      </label>
      <p className="note pz">{T('المنصة لا تعرف نطاق كل قطعة تلقائياً، لأن أطلس المخطط المحلي غير منشور كبيانات مفتوحة. تحقق منه في ', 'The platform can\u2019t tell each plot\u2019s zone by itself, because the Local Plan Atlas isn\u2019t published as open data. Check it on ')}
        <a href="https://balady.gov.sa/ar/services/urban-maps" target="_blank" rel="noreferrer">{T('الخرائط الحضرية (بلدي)', 'Balady Urban Maps')}</a>{T(' أو خريطة أمانة جدة.', ' or Jeddah Municipality\u2019s map.')}</p>
      <div className="prow">
        <label className="pf"><span>{T('مساحة الأرض م²', 'Plot area m²')}</span><input inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} placeholder="1,000" dir="ltr" /></label>
        <label className="pf"><span>{T('عرض الشارع م', 'Street width m')}</span><input inputMode="decimal" value={sw} onChange={(e) => setSw(e.target.value)} placeholder="20" dir="ltr" /></label>
      </div>

      {!r ? <p className="note">{T('أدخل مساحة الأرض لعرض النظام.', 'Enter the plot area to see the rules.')}</p> : (
        <>
          {r.floors != null && (
            <div className="pgrid">
              <span><b>{r.floors}</b>{T('طوابق', 'floors')}</span>
              <span><b>{r.coverage}%</b>{T('نسبة البناء', 'coverage')}</span>
              <span><b>{r.far ?? '–'}</b>{T('معامل مسطح البناء', 'FAR')}</span>
              <span><b>{r.gfa != null ? n0(r.gfa) : '–'}</b>{T('م² مسطحات', 'm² built')}</span>
            </div>
          )}
          <ul className="plist">
            {r.floorsText && <li>{L(r.floorsText)}</li>}
            {r.coverageUpper != null && r.coverageUpper !== r.coverage && <li>{T(`الطوابق المتكررة حتى ${r.coverageUpper}% من مساحة الأرض.`, `Repeated floors up to ${r.coverageUpper}% of the plot.`)}</li>}
            {r.far != null && r.gfa != null && <li>{T(`المسطحات القصوى = ${r.far} × ${n0(a)} م² = ${n0(r.gfa)} م².`, `Max built area = ${r.far} × ${n0(a)} m² = ${n0(r.gfa)} m².`)}</li>}
            {r.gfaNote && <li>{L(r.gfaNote)} ≈ {n0(r.gfa)} {T('م²', 'm²')}</li>}
            {r.annex && <li>{L(r.annex)}</li>}
          </ul>
          {r.setbacks.length > 0 && <><div className="ph">{T('الارتدادات', 'Setbacks')}</div><ul className="plist">{r.setbacks.map((s, i) => <li key={i}>{L(s)}</li>)}</ul></>}
          {L(r.parking) && <><div className="ph">{T('مواقف السيارات', 'Parking')}</div><ul className="plist"><li>{L(r.parking)}</li></ul></>}
          {r.notes.length > 0 && <><div className="ph">{T('ملاحظات', 'Notes')}</div><ul className="plist">{r.notes.map((s, i) => <li key={i}>{L(s)}</li>)}</ul></>}
          {pick.med != null && r.gfa != null && (
            <p className="note">{T(`للمقارنة: وسيط سعر المتر لصفقات الحي (كل الأنواع) ${n0(pick.med)} ر.س/م²، أي نحو ${n0(Math.round(pick.med * a / Math.max(r.gfa, 1)))} ر.س لكل م² مسطحات مسموحة.`, `For comparison: the district's median deal price (all types) is ${n0(pick.med)} SAR/m², about ${n0(Math.round(pick.med * a / Math.max(r.gfa, 1)))} SAR per permitted m² of floor area.`)}</p>
          )}
        </>
      )}
      <a className="src src-moj" href="/data" title={DOC}><i aria-hidden="true" />{T(`المصدر: ${DOC}`, `Source: ${DOC_EN}`)}{r?.refs.length ? ` · ${r.refs.join(' · ')}` : ''}</a>
      <p className="note pz">{T('استرشادي فقط وليس إفادة رسمية. الجداول الخاصة ببعض الشوارع واللوحات التنظيمية وأنظمة المخططات المعتمدة تُقدَّم عليه.', 'Guidance only, not an official statement. Street-specific tables, Atlas panels and approved-plan rules take precedence.')}</p>
      {onOffer && <button className="btn" onClick={() => onOffer({ zone, area: a > 0 ? a : null, streetW: w > 0 ? w : null })}>{T('أضف عرضاً على هذا الموقع', 'Add an offer at this spot')}</button>}
    </div>
  );
}
