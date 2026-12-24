'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { DistrictScore } from '@/lib/db';

export default function OppClient({ data, ar, initial, cur: P, prev: PP, grade }: { data: DistrictScore[]; ar: boolean; initial?: number; cur: string; prev: string; grade: string }) {
  const [w, setW] = useState({ m: 1, l: 1, a: 1 });
  const [sel, setSel] = useState<number | undefined>(initial);
  const tot = w.m + w.l + w.a || 1;
  const ranked = useMemo(() => data.map((d) => ({ d, s: Math.round((d.p_mom * w.m + d.p_liq * w.l + d.p_act * w.a) / tot) })).sort((a, b) => b.s - a.s), [data, w, tot]);
  const cur = ranked.find((r) => r.d.id === sel) ?? ranked[0];
  const name = (d: DistrictScore) => (ar ? d.name_ar : d.name_en ?? d.name_ar);
  const dims: [keyof typeof w, string, string][] = [
    ['m', ar ? 'زخم السعر' : 'Price momentum', ar ? `تغير وسيط ر.س/م² ${P} مقابل ${PP}` : `Median SAR/m² ${P} vs ${PP}`],
    ['l', ar ? 'السيولة' : 'Liquidity', ar ? `عدد الصفقات للربع، ${P}` : `Deals per quarter, ${P}`],
    ['a', ar ? 'اتجاه النشاط' : 'Activity trend', ar ? `الصفقات للربع ${P} مقابل ${PP}` : `Deals per quarter ${P} vs ${PP}`],
  ];
  const pending = ar
    ? [['إمكانات الدخل', 'الإيجارات: إيجار (يتطلب شراكة)'], ['إمكانات التطوير', 'نظام البناء: الأمانة'], ['الموقع والوصول', 'OpenStreetMap والعنوان الوطني'], ['مخاطر العرض', 'وافي وصور الأقمار الصناعية']]
    : [['Income potential', 'Rents: Ejar (partnership needed)'], ['Development potential', 'Zoning and FAR: municipality'], ['Location and access', 'OpenStreetMap and National Address'], ['Supply risk', 'Wafi and satellite change']];
  const pv = (k: 'm' | 'l' | 'a', d: DistrictScore) => (k === 'm' ? d.p_mom : k === 'l' ? d.p_liq : d.p_act);
  const raw = (k: 'm' | 'l' | 'a', d: DistrictScore) => k === 'm' ? `${(d.price_mom * 100).toFixed(1)}%` : k === 'l' ? `${Math.round(d.dpq_cur)}` : `${(d.activity_chg * 100).toFixed(1)}%`;
  return (
    <>
      <section className="card" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24, alignItems: 'center' }}>
        {dims.map(([k, l]) => (
          <label key={k} className="f" style={{ flex: '1 1 180px' }}>
            <span>{l} · {Math.round((w[k] / tot) * 100)}%</span>
            <input type="range" min={0} max={3} step={0.5} value={w[k]} onChange={(e) => setW({ ...w, [k]: Number(e.target.value) })} style={{ accentColor: '#D4AF61', padding: 0, minHeight: 24 }} />
          </label>
        ))}
        <p className="note" style={{ flex: '1 1 200px', margin: 0 }}>{ar ? 'الأوزان تُطبَّع إلى 100%. الافتراضي أوزان متساوية.' : 'Weights normalise to 100%. Default is equal weight.'}</p>
      </section>
      <div className="row">
        <section className="card" style={{ flex: '999 1 520px' }}>
          <div className="scroll">
            <table className="t"><thead><tr><th>#</th><th>{ar ? 'الحي' : 'District'}</th><th style={{ width: '40%' }}>{ar ? 'الدرجة' : 'Score'}</th><th className="num">{ar ? 'القيمة' : 'Value'}</th></tr></thead>
              <tbody>{ranked.map((r, i) => (
                <tr key={r.d.id} style={{ background: r.d.id === cur?.d.id ? 'rgba(212,175,97,.14)' : undefined, cursor: 'pointer' }} onClick={() => setSel(r.d.id)}>
                  <td>{i + 1}</td><td><button onClick={() => setSel(r.d.id)} style={{ all: 'unset', cursor: 'pointer', fontWeight: 500 }}>{name(r.d)}</button></td>
                  <td><div className="bar"><span style={{ width: `${r.s}%` }} /></div></td><td className="num">{r.s}</td>
                </tr>))}</tbody></table>
          </div>
        </section>
        {cur && (
          <aside className="card" style={{ flex: '1 1 320px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><div className="eyebrow">{ar ? 'تفصيل الدرجة' : 'Score breakdown'}</div><h2 style={{ fontSize: 20 }}>{name(cur.d)}</h2></div><span style={{ fontSize: 34, fontWeight: 600, color: '#D4AF61', fontFamily: 'IBM Plex Mono, monospace' }}>{cur.s}</span></div>
            {dims.map(([k, l, src]) => (
              <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{l}</span><span style={{ fontFamily: 'IBM Plex Mono, monospace' }}>P{pv(k, cur.d)}</span></div>
                <div className="bar"><span style={{ width: `${pv(k, cur.d)}%` }} /></div>
                <span className="note">{src}: {raw(k, cur.d)} · {ar ? `وزارة العدل، درجة ${grade}` : `MoJ deeds, Grade ${grade}`}</span>
              </div>
            ))}
            <div className="eyebrow" style={{ marginTop: 6 }}>{ar ? 'عوامل لم تُحتسب بعد' : 'Not yet scored · data pending'}</div>
            {pending.map(([a, b]) => <div key={a} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, gap: 8 }}><span>{a}</span><span style={{ color: '#D4AF61' }}>{b}</span></div>)}
            <p className="note">{ar ? `P = الترتيب المئوي بين أعلى 60 حياً قيمةً في ${P}. الدرجة نسبية وليست تقييماً أو توصية.` : `P = percentile among the 60 highest-value districts in ${P}. Relative attractiveness, not a valuation or recommendation.`}</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn" href={`/feasibility?land=${Math.round(cur.d.med_cur)}&d=${encodeURIComponent(name(cur.d))}`}>{ar ? 'تشغيل الجدوى' : 'Run feasibility'}</Link>
              <Link className="btn ghost" href={`/transactions?district=${cur.d.id}`}>{ar ? 'الصفقات' : 'Comparables'}</Link>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
