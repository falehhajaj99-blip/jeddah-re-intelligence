'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { DistrictScore } from '@/lib/db';
import More from '@/components/More';
import { FACTORS, THREE_WEIGHTS, START_WEIGHTS, factorsUsed, rankRanges, scoreOf, type Factor, type Weights } from '@/lib/score';

/** ranks by score, highest first; equal scores share a rank */
const rankBy = (list: DistrictScore[], of: (d: DistrictScore) => number | null) => {
  const v = list.map(of).filter((x): x is number => x != null);
  return new Map(list.map((d) => { const s = of(d); return [d.id, s == null ? null : 1 + v.filter((x) => x > s).length] as const; }));
};

export default function OppClient({ data, ar, initial, cur: P, prev: PP, grade }: { data: DistrictScore[]; ar: boolean; initial?: number; cur: string; prev: string; grade: string }) {
  const [w, setW] = useState<Weights>(START_WEIGHTS);
  const [sel, setSel] = useState<number | undefined>(initial);
  const tot = FACTORS.reduce((t, k) => t + w[k], 0) || 1;
  const old = w.i === 0 && w.g === 0;
  const ranked = useMemo(() => data.filter((d) => d.ranked).map((d) => ({ d, s: scoreOf(d, w), n: factorsUsed(d, w) })).sort((a, b) => b.s - a.s), [data, w]);
  const none = data.filter((d) => !d.ranked);
  const range = useMemo(() => rankRanges(data.filter((d) => d.ranked)), [data]);
  const span = (id: number) => { const r = range.get(id); return !r ? '–' : r.lo === r.hi ? `${r.lo}` : `${r.lo}–${r.hi}`; };
  const blank = none.find((d) => d.id === sel);
  const cur = blank ? undefined : ranked.find((r) => r.d.id === sel) ?? ranked[0];
  const was = rankBy(data, (d) => d.score_old), now = rankBy(data, (d) => d.score);
  const compare = [...data].sort((a, b) => (now.get(a.id) ?? 999) - (now.get(b.id) ?? 999) || (was.get(a.id) ?? 999) - (was.get(b.id) ?? 999));
  const first = data.find((d) => was.get(d.id) === 1);
  const name = (d: DistrictScore) => (ar ? d.name_ar : d.name_en ?? d.name_ar);
  const dims: [Factor, string, string][] = [
    ['m', ar ? 'زخم السعر' : 'Price momentum', ar ? `تغير سعر المتر لنفس النوع وفئة المساحة، ${P} مقابل ${PP}` : `SAR/m² change for the same type and size band, ${P} vs ${PP}`],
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
  const bulk = (d: DistrictScore) => (d.bulk_n > 0 ? (ar ? `${num(d.bulk_n)} صفقة بسعر واحد (${num(d.bulk_rate)} ر.س للمتر) فُصلت عن الدرجة` : `${num(d.bulk_n)} deals at one price (SAR ${num(d.bulk_rate)} per m²) left out of the score`) : '');
  const why = (d: DistrictScore) => (d.name_ar === 'خارج حدود الاحياء' ? (ar ? 'تصنيف في ملفات الوزارة، وليس حياً' : 'A label in the Ministry files, not a district')
    : Math.min(d.priced_cur, d.priced_prev) < 50 ? (ar ? `الصفقات المقارنة ${num(d.priced_cur)} هذه السنة و${num(d.priced_prev)} قبلها، والحد الأدنى 50 في كل سنة` : `${num(d.priced_cur)} comparable deals this year and ${num(d.priced_prev)} before; 50 needed in each`)
    : ar ? 'لا توجد صفقات متشابهة كافية بين السنتين' : 'Not enough matching deals between the two years');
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
        <p className="note" style={{ flex: '1 1 200px', margin: 0 }}>{ar ? 'الأوزان تُطبَّع إلى 100%. الافتراضي أوزان متساوية. إذا لم يتوفر عامل لحي، يُحسب بمتوسط عوامله الأخرى وبحد أقصى 50، فلا يرفع النقص درجته.' : 'Weights normalise to 100%. Default is equal weight. A factor a district lacks counts as the average of its others, 50 at most, so a gap never lifts its score.'}</p>
        <div className="pills sm">
          <button type="button" aria-pressed={!old} onClick={() => setW(START_WEIGHTS)}>{ar ? '5 عوامل' : '5 factors'}</button>
          <button type="button" aria-pressed={old} onClick={() => setW(THREE_WEIGHTS)}>{ar ? '3 عوامل، بلا الإيجار والموقع' : '3 factors, no rent or location'}</button>
        </div>
      </div></More>
      <More id="o-before" title={ar ? 'الترتيب قبل التعديل وبعده' : 'Ranking before and after the change'} hint={first ? (ar ? `${name(first)}: من ${was.get(first.id)} إلى ${now.get(first.id) ?? 'بلا درجة'}` : `${name(first)}: ${was.get(first.id)} to ${now.get(first.id) ?? 'no score'}`) : ''}>
        <p className="note" style={{ margin: 0 }}>{ar ? 'ما تغيّر: فُصل البيع الجماعي بسعر واحد، وصار تغير السعر يقارن نفس النوع وفئة المساحة، واشترطنا 50 صفقة مقارنة في كل سنة، ولم يعد العامل الناقص يرفع الدرجة. الأوزان متساوية في العمودين.' : 'What changed: bulk sales at one price are separated, price change compares the same type and size band, 50 comparable deals are needed in each year, and a missing factor no longer lifts a score. Equal weights in both columns.'}</p>
        <div className="scroll"><table className="t"><thead><tr><th>{ar ? 'الحي' : 'District'}</th><th className="num">{ar ? 'الترتيب قبل' : 'Rank before'}</th><th className="num">{ar ? 'بعد' : 'After'}</th><th className="num">{ar ? 'الدرجة قبل' : 'Score before'}</th><th className="num">{ar ? 'بعد' : 'After'}</th></tr></thead>
          <tbody>{compare.map((d) => <tr key={d.id}><td>{name(d)}</td><td className="num">{was.get(d.id) ?? '–'}</td><td className="num"><b>{now.get(d.id) ?? '–'}</b></td><td className="num">{d.score_old ?? '–'}</td><td className="num"><b>{d.score ?? '–'}</b></td></tr>)}</tbody></table></div>
      </More>
      {none.length > 0 && <More id="o-none" title={ar ? 'أحياء بلا درجة' : 'Districts without a score'} hint={`${none.length}`}>
        <div className="scroll"><table className="t"><tbody>{none.map((d) => <tr key={d.id}><td><Link href={`/transactions?district=${d.id}`}>{name(d)}</Link></td><td>{why(d)}{d.bulk_n > 0 && <><br /><span className="note">{bulk(d)}</span></>}</td></tr>)}</tbody></table></div>
      </More>}</div>
      <div className="row">
        <section className="card" style={{ flex: '999 1 460px' }}>
          <div className="scroll">
            <table className="t"><thead><tr><th>#</th><th>{ar ? 'الحي' : 'District'}</th><th style={{ width: '40%' }}>{ar ? 'الدرجة' : 'Score'}</th><th className="num">{ar ? 'من 100' : 'Of 100'}</th><th className="num" title={ar ? 'أفضل وأضعف ترتيب للحي عند تغيير الأوزان بـ11 طريقة' : 'Best and worst rank over 11 ways to set the weights'}>{ar ? 'مدى الترتيب' : 'Rank range'}</th></tr></thead>
              <tbody>{ranked.map((r, i) => (
                <tr key={r.d.id} style={{ background: r.d.id === cur?.d.id ? 'var(--teal-l)' : undefined, cursor: 'pointer' }} onClick={() => setSel(r.d.id)}>
                  <td>{i + 1}</td><td><button onClick={() => setSel(r.d.id)} style={{ all: 'unset', cursor: 'pointer', fontWeight: 500 }}>{name(r.d)}</button>{r.d.bulk_n > 0 && <div className="note">{bulk(r.d)}</div>}</td>
                  <td><div className="bar"><span style={{ width: `${r.s}%` }} /></div></td><td className="num">{r.s}</td><td className="num"><bdi dir="ltr">{span(r.d.id)}</bdi></td>
                </tr>))}</tbody></table>
          </div>
        </section>
        {blank && (
          <aside className="card" style={{ flex: '1 1 300px' }}>
            <div><div className="eyebrow">{ar ? 'بلا درجة' : 'No score'}</div><h2 style={{ fontSize: 20 }}>{name(blank)}</h2></div>
            <p style={{ margin: 0 }}>{why(blank)}.{blank.bulk_n > 0 && ` ${bulk(blank)}.`}</p>
            <Link className="btn ghost" href={`/transactions?district=${blank.id}`}>{ar ? 'الصفقات' : 'Comparables'}</Link>
          </aside>
        )}
        {cur && (
          <aside className="card" style={{ flex: '1 1 300px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><div className="eyebrow">{ar ? 'تفصيل الدرجة' : 'Score breakdown'}</div><h2 style={{ fontSize: 20 }}>{name(cur.d)}</h2></div><span style={{ fontSize: 34, fontWeight: 600, color: 'var(--teal)' }}>{cur.s}</span></div>
            {cur.d.bulk_n > 0 && <p className="note" style={{ margin: 0 }}>{bulk(cur.d)}. {ar ? 'يدخل في الدرجة' : 'The score uses'} {num(cur.d.deals_adj)} {ar ? `صفقة من ${num(cur.d.deals_cur)}.` : `of ${num(cur.d.deals_cur)} deals.`}</p>}
            <p className="note" style={{ margin: 0 }}>{ar ? `العوامل المتوفرة: ${cur.n} من ${FACTORS.filter((k) => w[k] > 0).length}. مدى ترتيبه عند تغيير الأوزان: ` : `Factors available: ${cur.n} of ${FACTORS.filter((k) => w[k] > 0).length}. Rank range as weights change: `}<bdi dir="ltr">{span(cur.d.id)}</bdi>.</p>
            {dims.map(([k, l, src]) => { const p = pv(k, cur.d); return (
              <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4, opacity: w[k] ? 1 : 0.45 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{l}</span><span className="num">{p == null ? '–' : `P${p}`}</span></div>
                {p != null && <div className="bar"><span style={{ width: `${p}%` }} /></div>}
                <details className="fdet"><summary>{p == null ? (ar ? 'لماذا لا توجد درجة؟' : 'Why is there no score?') : k === 'g' ? (ar ? 'المسافات' : 'Distances') : raw(k, cur.d)}</summary>
                  <span className="note">{p == null ? missing(k, cur.d) : <>{src}: {raw(k, cur.d)} · {from(k, cur.d)}</>}</span></details>
              </div>
            ); })}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn" href={`/feasibility?land=${Math.round(cur.d.med_cur)}&did=${cur.d.id}`}>{ar ? 'تشغيل الجدوى' : 'Run feasibility'}</Link>
              <Link className="btn ghost" href={`/transactions?district=${cur.d.id}`}>{ar ? 'الصفقات' : 'Comparables'}</Link>
            </div>
            <details className="fdet"><summary>{ar ? 'عوامل لم تُحتسب بعد' : 'Not yet scored · data pending'}</summary>
            {pending.map(([a, b]) => <div key={a} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, gap: 8 }}><span>{a}</span><span style={{ color: 'var(--amber)' }}>{b}</span></div>)}
            <p className="note">{ar ? `P = الترتيب المئوي بين ${ranked.length} حياً لها صفقات كافية، من أعلى 60 حياً قيمةً في ${P}. الدرجة نسبية وليست تقييماً أو توصية.` : `P = percentile among the ${ranked.length} districts with enough deals, out of the 60 highest-value in ${P}. Relative attractiveness, not a valuation or recommendation.`}</p>
            </details>
          </aside>
        )}
      </div>
    </>
  );
}
