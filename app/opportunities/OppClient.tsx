'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { DistrictScore } from '@/lib/db';
import More from '@/components/More';
import { FACTORS, OLD_WEIGHTS, START_WEIGHTS, factorsUsed, scoreOf, type Factor, type Weights } from '@/lib/score';

export default function OppClient({ data, ar, initial, cur: P, prev: PP, grade }: { data: DistrictScore[]; ar: boolean; initial?: number; cur: string; prev: string; grade: string }) {
  const [w, setW] = useState<Weights>(START_WEIGHTS);
  const [sel, setSel] = useState<number | undefined>(initial);
  const tot = FACTORS.reduce((t, k) => t + w[k], 0) || 1;
  const old = w.i === 0 && w.g === 0;
  const ranked = useMemo(() => data.map((d) => ({ d, s: scoreOf(d, w), n: factorsUsed(d, w) })).sort((a, b) => b.s - a.s), [data, w]);
  const cur = ranked.find((r) => r.d.id === sel) ?? ranked[0];
  const name = (d: DistrictScore) => (ar ? d.name_ar : d.name_en ?? d.name_ar);
  const dims: [Factor, string, string][] = [
    ['m', ar ? 'زخم السعر' : 'Price momentum', ar ? `تغير وسيط ر.س/م² ${P} مقابل ${PP}` : `Median SAR/m² ${P} vs ${PP}`],
    ['l', ar ? 'السيولة' : 'Liquidity', ar ? `عدد الصفقات للربع، ${P}` : `Deals per quarter, ${P}`],
    ['a', ar ? 'اتجاه النشاط' : 'Activity trend', ar ? `الصفقات للربع ${P} مقابل ${PP}` : `Deals per quarter ${P} vs ${PP}`],
    ['i', ar ? 'عائد الإيجار' : 'Rental yield', ar ? 'إيجار متر الشقة سنوياً ÷ سعر بيع المتر' : 'Yearly apartment rent per m² ÷ sale price per m²'],
    ['g', ar ? 'الموقع والوصول' : 'Location and access', ar ? 'المسافة إلى البحر والطريق السريع والمستشفى والمول' : 'Distance to the sea, a motorway, a hospital and a mall'],
  ];
  const pending = ar
    ? [['إمكانات التطوير', 'تنقصه خرائط المخطط المحلي'], ['مخاطر العرض', 'لا توجد بيانات كافية لكل حي']]
    : [['Development potential', 'Local plan maps missing'], ['Supply risk', 'Not enough data per district']];
  const pv = (k: Factor, d: DistrictScore) => ({ m: d.p_mom, l: d.p_liq, a: d.p_act, i: d.p_inc, g: d.p_loc })[k];
  const km = (x: number | null) => (x == null ? '–' : `${x < 10 ? x.toFixed(1) : Math.round(x)} ${ar ? 'كم' : 'km'}`);
  const num = (x: number | null) => (x == null ? '–' : Math.round(x).toLocaleString('en-US'));
  const raw = (k: Factor, d: DistrictScore) => (k === 'm' ? `${(d.price_mom * 100).toFixed(1)}%` : k === 'l' ? `${Math.round(d.dpq_cur)}` : k === 'a' ? `${(d.activity_chg * 100).toFixed(1)}%`
    : k === 'i' ? `${((d.gross_yield ?? 0) * 100).toFixed(1)}%`
    : ar ? `البحر ${km(d.sea_km)}، طريق سريع ${km(d.road_km)}، مستشفى ${km(d.hospital_km)}، مول ${km(d.mall_km)}` : `sea ${km(d.sea_km)}, motorway ${km(d.road_km)}, hospital ${km(d.hospital_km)}, mall ${km(d.mall_km)}`);
  const rq = (x: string | null) => (x ? x.replace(/^(\d{4})-Q(\d)$/, ar ? 'الربع $2 من $1' : 'Q$2 $1') : '');
  const from = (k: Factor, d: DistrictScore) => (k === 'g' ? (ar ? 'Overture Maps، مسافات مستقيمة من المنطقة العمرانية' : 'Overture Maps, straight-line from the built-up area')
    : k === 'i' ? (ar ? `متوسط إيجار الشقة ${num(d.rent_year)} ر.س سنوياً و${num(d.rent_m2)} للمتر (${num(d.rent_n)} صفقة إيجار، ${rq(d.rent_from)} إلى ${rq(d.rent_to)}، الهيئة العامة للعقار). وسيط بيع المتر ${num(d.apt_med)} ر.س (${num(d.apt_n)} صفقة بيع بمساحة شقة، وزارة العدل). العائد إجمالي قبل المصاريف والشواغر.` : `Average apartment rent SAR ${num(d.rent_year)} a year, ${num(d.rent_m2)} per m² (${num(d.rent_n)} rent deals, ${rq(d.rent_from)} to ${rq(d.rent_to)}, REGA). Median sale SAR ${num(d.apt_med)} per m² (${num(d.apt_n)} apartment-size deeds, MoJ). Gross, before costs and vacancy.`)
    : ar ? `وزارة العدل، درجة ${grade}` : `MoJ deeds, Grade ${grade}`);
  const missing = (k: Factor, d: DistrictScore) => (k === 'g' ? (ar ? 'غير متوفر: لا توجد حدود مؤكدة لهذا الحي.' : 'Not available: no confirmed boundary for this district.')
    : d.rent_year == null ? (ar ? 'غير متوفر: لا توجد صفقات إيجار شقق كافية لهذا الحي.' : 'Not available: not enough apartment rent deals in this district.')
    : ar ? `غير متوفر: عدد صفقات بيع الشقق ${num(d.apt_n ?? 0)}، ونحتاج 50 على الأقل لحساب العائد. متوسط إيجار الشقة ${num(d.rent_year)} ر.س سنوياً (${num(d.rent_n)} صفقة إيجار، الهيئة العامة للعقار).` : `Not available: ${num(d.apt_n ?? 0)} apartment sales, 50 needed for a yield. Average apartment rent SAR ${num(d.rent_year)} a year (${num(d.rent_n)} rent deals, REGA).`);
  return (
    <>
      <div className="mores"><More id="o-weights" title={ar ? 'غيّر أهمية كل عامل' : 'Change how much each factor counts'} hint={old ? (ar ? '3 عوامل' : '3 factors') : (ar ? '5 عوامل' : '5 factors')}><div className="weights">
        {dims.map(([k, l]) => (
          <label key={k} className="f" style={{ flex: '1 1 180px' }}>
            <span>{l} · {Math.round((w[k] / tot) * 100)}%</span>
            <input type="range" min={0} max={3} step={0.5} value={w[k]} onChange={(e) => setW({ ...w, [k]: Number(e.target.value) })} />
          </label>
        ))}
        <p className="note" style={{ flex: '1 1 200px', margin: 0 }}>{ar ? 'الأوزان تُطبَّع إلى 100%. الافتراضي أوزان متساوية. إذا لم يتوفر عامل لحي، تُحسب درجته من العوامل المتوفرة.' : 'Weights normalise to 100%. Default is equal weight. When a factor is not available for a district, its score uses the others.'}</p>
        <div className="pills sm">
          <button type="button" aria-pressed={!old} onClick={() => setW(START_WEIGHTS)}>{ar ? '5 عوامل' : '5 factors'}</button>
          <button type="button" aria-pressed={old} onClick={() => setW(OLD_WEIGHTS)}>{ar ? 'الدرجة السابقة (3 عوامل)' : 'Previous score (3 factors)'}</button>
        </div>
      </div></More></div>
      <div className="row">
        <section className="card" style={{ flex: '999 1 520px' }}>
          <div className="scroll">
            <table className="t"><thead><tr><th>#</th><th>{ar ? 'الحي' : 'District'}</th><th style={{ width: '40%' }}>{ar ? 'الدرجة' : 'Score'}</th><th className="num">{ar ? 'من 100' : 'Of 100'}</th><th className="num" title={ar ? 'عدد العوامل المتوفرة لهذا الحي' : 'Factors available for this district'}>{ar ? 'العوامل' : 'Factors'}</th></tr></thead>
              <tbody>{ranked.map((r, i) => (
                <tr key={r.d.id} style={{ background: r.d.id === cur?.d.id ? 'var(--teal-l)' : undefined, cursor: 'pointer' }} onClick={() => setSel(r.d.id)}>
                  <td>{i + 1}</td><td><button onClick={() => setSel(r.d.id)} style={{ all: 'unset', cursor: 'pointer', fontWeight: 500 }}>{name(r.d)}</button></td>
                  <td><div className="bar"><span style={{ width: `${r.s}%` }} /></div></td><td className="num">{r.s}</td><td className="num"><bdi dir="ltr">{r.n}/{FACTORS.filter((k) => w[k] > 0).length}</bdi></td>
                </tr>))}</tbody></table>
          </div>
        </section>
        {cur && (
          <aside className="card" style={{ flex: '1 1 320px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><div className="eyebrow">{ar ? 'تفصيل الدرجة' : 'Score breakdown'}</div><h2 style={{ fontSize: 20 }}>{name(cur.d)}</h2></div><span style={{ fontSize: 34, fontWeight: 600, color: 'var(--teal)' }}>{cur.s}</span></div>
            {dims.map(([k, l, src]) => { const p = pv(k, cur.d); return (
              <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4, opacity: w[k] ? 1 : 0.45 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{l}</span><span className="num">{p == null ? '–' : `P${p}`}</span></div>
                {p != null && <div className="bar"><span style={{ width: `${p}%` }} /></div>}
                <details className="fdet"><summary>{p == null ? (ar ? 'لماذا لا توجد درجة؟' : 'Why is there no score?') : k === 'g' ? (ar ? 'المسافات' : 'Distances') : raw(k, cur.d)}</summary>
                  <span className="note">{p == null ? missing(k, cur.d) : <>{src}: {raw(k, cur.d)} · {from(k, cur.d)}</>}</span></details>
              </div>
            ); })}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn" href={`/feasibility?land=${Math.round(cur.d.med_cur)}&d=${encodeURIComponent(name(cur.d))}`}>{ar ? 'تشغيل الجدوى' : 'Run feasibility'}</Link>
              <Link className="btn ghost" href={`/transactions?district=${cur.d.id}`}>{ar ? 'الصفقات' : 'Comparables'}</Link>
            </div>
            <details className="fdet"><summary>{ar ? 'عوامل لم تُحتسب بعد' : 'Not yet scored · data pending'}</summary>
            {pending.map(([a, b]) => <div key={a} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, gap: 8 }}><span>{a}</span><span style={{ color: 'var(--amber)' }}>{b}</span></div>)}
            <p className="note">{ar ? `P = الترتيب المئوي بين أعلى 60 حياً قيمةً في ${P}. الدرجة نسبية وليست تقييماً أو توصية.` : `P = percentile among the 60 highest-value districts in ${P}. Relative attractiveness, not a valuation or recommendation.`}</p>
            </details>
          </aside>
        )}
      </div>
    </>
  );
}
