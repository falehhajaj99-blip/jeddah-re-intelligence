'use client';
import { axisLabel, FAR_AREA, TOWER_GUIDE, guessZone, plotRules, ZONES, type AxisKey, type ZoneKey } from '@/lib/zoning';
import { n0 } from '@/lib/format';
import type { Offer } from './Offers';

const zname = (k: ZoneKey, ar: boolean) => { const z = ZONES.find((x) => x.k === k)!; return `${z.code} · ${ar ? z.ar : z.en}`; };

/** One line: floors · coverage · FAR · max built area, for a land offer. */
export function rulesLine(o: Offer, ar: boolean): string | null {
  if (o.ptype !== 'land' || !o.area_m2) return null;
  const zone = (o.zone as ZoneKey | null) ?? (o.gz as ZoneKey | null | undefined) ?? guessZone(o).zone;
  const r = plotRules(zone, o.area_m2, o.street_w, o.gx as AxisKey | null | undefined);
  if (!r.ok) return null;
  const fl = r.floorsMax && r.floorsMax !== r.floors ? `${r.floors}–${r.floorsMax}` : `${r.floors ?? '–'}`;
  return ar ? `${fl} طوابق · بناء ${r.coverage ?? '–'}% · معامل ${r.far ?? '–'}${r.gfa ? ` · ${n0(r.gfa)} م²` : ''}`
    : `${fl} floors · ${r.coverage ?? '–'}% · FAR ${r.far ?? '–'}${r.gfa ? ` · ${n0(r.gfa)} m²` : ''}`;
}

/** Building rules block for a land offer (zone from the person if set, else an estimate). */
export default function OfferRules({ o, ar }: { o: Offer; ar: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  if (o.ptype !== 'land') return null;
  if (!o.area_m2) return <p className="note">{T('نظام البناء: الإعلان بلا مساحة، فلا يمكن حساب المسطحات.', 'Building rules: the ad has no area, so built area cannot be worked out.')}</p>;
  const set = o.zone as ZoneKey | null;
  const g = set ? null : guessZone(o);
  const zone = set ?? g!.zone;
  const ax = o.gx as AxisKey | null | undefined;
  const r = plotRules(zone, o.area_m2, o.street_w, ax);
  const alt = g?.alt ? plotRules(g.alt, o.area_m2, o.street_w) : null;
  return (
    <div className="orules">
      <h4>{T('نظام البناء المصرح به', 'Permitted building rules')} <span className="muted">· {ax && g?.ax ? axisLabel(ax, ar) : zname(zone, ar)}{g ? T(' (تقدير)', ' (estimate)') : ''}</span></h4>
      {r.ok ? (
        <div className="pgrid">
          {r.floorsMax === null ? <span><b>{T('بلا حد', 'No cap')}</b>{T(`أقصى الطوابق (${r.floors} بنسبة ${r.coverage}%)`, `max floors (${r.floors} at ${r.coverage}%)`)}</span>
            : <span><b>{r.floorsMax && r.floorsMax !== r.floors ? `${r.floors}–${r.floorsMax}` : r.floors}</b>{T('طوابق', 'floors')}</span>}
          <span><b>{r.coverage}%</b>{T('نسبة البناء', 'coverage')}</span>
          <span><b>{r.far ?? '–'}</b>{T('معامل مسطح البناء', 'FAR')}</span>
          <span><b>{r.gfa != null ? n0(r.gfa) : '–'}</b>{r.far != null ? T('م² محسوبة في المعامل', 'm² counted in FAR') : T('م² مسطحات', 'm² built')}</span>
        </div>
      ) : <p className="note">{r.notes.map((n) => (ar ? n.ar : n.en)).join(' ')}</p>}
      {r.ok && r.far != null && <p className="note">{T(`المسطحات = المعامل ${r.far} × المساحة ${n0(o.area_m2)} م²`, `Built area = FAR ${r.far} × area ${n0(o.area_m2)} m²`)}{o.price_sar && r.gfa ? T(` · سعر متر المسطحات ${n0(Math.round(o.price_sar / r.gfa))} ر.س`, ` · land cost per built m² ${n0(Math.round(o.price_sar / r.gfa))} SAR`) : ''}</p>}
      {r.ok && r.far != null && r.gfa != null && <p className="note">{ar ? FAR_AREA.ar : FAR_AREA.en}{r.floorsMax === null ? ` ${ar ? TOWER_GUIDE.ar : TOWER_GUIDE.en}` : ''}</p>}
      {g && <p className="note">{ar ? g.why.ar : g.why.en}</p>}
      {alt?.ok && g?.alt && <p className="note">{T('البديل', 'Alternative')}: {zname(g.alt, ar)} = {alt.floors} {T('طوابق', 'floors')} · {alt.coverage}% · {T('معامل', 'FAR')} {alt.far ?? '–'}{alt.gfa ? ` · ${n0(alt.gfa)} ${T('م²', 'm²')}` : ''}</p>}
      {r.setbacks.length > 0 && <p className="note">{T('الارتدادات', 'Setbacks')}: {r.setbacks.map((s) => (ar ? s.ar : s.en)).join(' ')}</p>}
      <p className="note muted">{T('المصدر: أنظمة وضوابط البناء، المخطط المحلي لمدينة جدة 1447هـ', 'Source: Jeddah Local Plan building regulations 1447 AH')}{r.refs.length ? ` · ${r.refs.join('، ')}` : ''}. {T('للاسترشاد فقط؛ النطاق الرسمي للقطعة لدى الأمانة وفي خرائط بلدي.', 'Guidance only; the plot\u2019s official zone is in the Balady urban atlas.')}</p>
    </div>
  );
}
