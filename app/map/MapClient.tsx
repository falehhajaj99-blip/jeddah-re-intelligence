'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { DistrictScore } from '@/lib/db';
import { TILES } from '@/lib/tiles';

type Metric = 'med' | 'mom' | 'liq' | 'score';
const RAMP = ['#E6F1EF', '#B9DAD5', '#7DBAB3', '#2F8F88', '#0B5A5A'];

export default function MapClient({ data, ar }: { data: DistrictScore[]; ar: boolean }) {
  const tiles = data.filter((d) => TILES[d.name_ar]);
  const [metric, setMetric] = useState<Metric>('med');
  const [sel, setSel] = useState<number>(tiles.find((d) => d.name_en === 'Al Yaqout')?.id ?? tiles[0]?.id);
  const score = (d: DistrictScore) => Math.round((d.p_mom + d.p_liq + d.p_act) / 3);
  const val = (d: DistrictScore) => metric === 'med' ? d.med25 : metric === 'mom' ? d.price_mom : metric === 'liq' ? d.dpq25 : score(d);
  const vals = tiles.map(val).sort((a, b) => a - b);
  const bucket = (v: number) => Math.min(4, Math.floor((vals.filter((x) => x < v).length / vals.length) * 5));
  const fmt = (d: DistrictScore) => metric === 'med' ? Math.round(d.med25).toLocaleString('en-US') : metric === 'mom' ? `${d.price_mom > 0 ? '+' : ''}${(d.price_mom * 100).toFixed(1)}%` : metric === 'liq' ? Math.round(d.dpq25).toString() : score(d).toString();
  const s = tiles.find((d) => d.id === sel);
  const name = (d: DistrictScore) => (ar ? d.name_ar : d.name_en ?? d.name_ar);
  const M: [Metric, string][] = [['med', ar ? 'الوسيط ر.س/م²' : 'Median SAR/m²'], ['mom', ar ? 'تغير السعر' : 'Price change'], ['liq', ar ? 'السيولة' : 'Liquidity'], ['score', ar ? 'درجة الفرصة' : 'Opportunity score']];
  return (
    <div className="row">
      <section className="card" style={{ flex: '999 1 600px' }}>
        <div className="seg" role="group" aria-label="Metric">{M.map(([k, l]) => <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)}>{l}</button>)}</div>
        <div dir="ltr" style={{ display: 'grid', gridTemplateColumns: '28px repeat(6, minmax(0,1fr))', gridTemplateRows: 'repeat(8, 74px)', gap: 6 }}>
          <div style={{ gridColumn: 1, gridRow: '1 / span 8', background: '#DCE9F0', borderRadius: 6, writingMode: 'vertical-rl', fontSize: 10, color: '#3D5A70', display: 'flex', alignItems: 'center', justifyContent: 'center', letterSpacing: 2 }}>{ar ? 'البحر الأحمر' : 'RED SEA'}</div>
          {tiles.map((d) => {
            const [c, r] = TILES[d.name_ar]; const b = bucket(val(d)); const on = d.id === sel;
            return (
              <button key={d.id} onClick={() => setSel(d.id)} aria-pressed={on}
                style={{ gridColumn: c + 1, gridRow: r, background: RAMP[b], color: b >= 3 ? '#fff' : '#13202F', border: on ? '2px solid #C27A1A' : '1px solid rgba(0,0,0,.06)', borderRadius: 6, textAlign: 'start', padding: '6px 8px', cursor: 'pointer', font: 'inherit', fontSize: 11.5, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: 0 }}>
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>{name(d)}</span>
                <span style={{ fontFamily: 'IBM Plex Mono, monospace' }}>{fmt(d)}</span>
              </button>
            );
          })}
        </div>
        <p className="note">{ar ? 'تخطيط تقريبي للأحياء الـ 28 الأعلى قيمة؛ الحدود الحقيقية تُرقمن في المرحلة الثانية (OpenStreetMap و PostGIS).' : 'Schematic layout of the 28 highest-value districts. Real boundaries are digitised in Phase 02 (OpenStreetMap and PostGIS).'}</p>
      </section>
      {s && (
        <aside className="card" style={{ flex: '1 1 280px' }}>
          <div className="eyebrow">{ar ? 'الحي المحدد' : 'Selected district'}</div>
          <h2 style={{ fontSize: 22 }}>{name(s)}</h2>
          <div className="grid4" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="kpi"><div className="l">{ar ? 'الوسيط 2025' : 'Median 2025'}</div><div className="v" style={{ fontSize: 20 }}>{Math.round(s.med25).toLocaleString('en-US')}</div></div>
            <div className="kpi"><div className="l">{ar ? 'مقابل 2024' : 'vs 2024'}</div><div className={`v ${s.price_mom >= 0 ? 'pos' : 'neg'}`} style={{ fontSize: 20 }}>{(s.price_mom * 100).toFixed(1)}%</div></div>
            <div className="kpi"><div className="l">{ar ? 'صفقات 2025' : 'Deals 2025'}</div><div className="v" style={{ fontSize: 20 }}>{s.deals25}</div></div>
            <div className="kpi"><div className="l">{ar ? 'درجة الفرصة' : 'Score'}</div><div className="v" style={{ fontSize: 20 }}>{score(s)}</div></div>
          </div>
          <p className="note">{ar ? `تغير النشاط ${(s.activity_chg * 100).toFixed(1)}% للربع مقارنة بـ 2024. الثقة متوسطة: 3 من 7 أبعاد.` : `Activity ${(s.activity_chg * 100).toFixed(1)}% per quarter vs 2024. Confidence medium: 3 of 7 dimensions.`}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn" href={`/transactions?district=${s.id}`}>{ar ? 'الصفقات المقارنة' : 'Comparables'}</Link>
            <Link className="btn ghost" href={`/opportunities?d=${s.id}`}>{ar ? 'تفاصيل الدرجة' : 'Score breakdown'}</Link>
          </div>
        </aside>
      )}
    </div>
  );
}
