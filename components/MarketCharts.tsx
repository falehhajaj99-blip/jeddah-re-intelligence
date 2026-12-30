'use client';
import { useState } from 'react';
import Link from 'next/link';
import Src from './Src';
import More from './More';
import Fit from './Fit';

export type Overview = {
  from: string; quarters: string[]; n: number; year_quarters: Record<string, string[]>;
  class_year: { y: string; cls: string; deals: number; value_sar: number; median: number }[];
  ppsm_bands: { b: number; lbl: string; cls: string; deals: number }[];
  value_bands: { b: number; lbl: string; deals: number; value_sar: number }[];
  area_bands: { b: number; lbl: string; deals: number; median: number }[];
};
export type Mover = { id: number; name: string; med_prev: number; med_cur: number; deals_cur: number };

const C: Record<string, string> = { residential: '#1E7D46', commercial: '#D39A2C', agricultural: '#8E8E93' };
const n0 = (v: number) => Math.round(v).toLocaleString('en-US');
const p1 = (v: number) => (v > 0 && v < 0.0005 ? '<0.1%' : `${(v * 100).toFixed(1)}%`);
const sg = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

function Readout({ text, hint }: { text: string | null; hint: string }) {
  return <div className="note" style={{ minHeight: 20, margin: 0 }}>{text ?? hint}</div>;
}

export default function MarketCharts({ o, movers, ar, cur, prev, via }: { o: Overview; movers: Mover[]; ar: boolean; cur: string; prev: string; via?: string }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const clsName: Record<string, string> = { residential: T('سكني', 'Residential'), commercial: T('تجاري', 'Commercial'), agricultural: T('زراعي', 'Agricultural') };
  const hint = T('مرّر أو اضغط على أي عمود لعرض الأرقام', 'Hover or tap any bar for the figures');
  const period = `${cur} · ${n0(o.n)} ${T('صفقة', 'deals')}`;

  // A. class mix by year
  const [mixK, setMixK] = useState<'deals' | 'value_sar'>('value_sar');
  const [hA, setHA] = useState<string | null>(null);
  const years = [...new Set(o.class_year.map((r) => r.y))];
  const classes = ['residential', 'commercial', 'agricultural'];
  const yr = (y: string) => o.class_year.filter((r) => r.y === y);
  const H = 220;

  // B. price bands
  const [hB, setHB] = useState<number | null>(null);
  const bands = [...new Set(o.ppsm_bands.map((r) => r.b))].sort((a, b) => a - b);
  const bandLbl = (b: number) => o.ppsm_bands.find((r) => r.b === b)!.lbl;
  const kNum = (x: string) => n0(parseFloat(x) * (x.endsWith('k') ? 1000 : 1));
  const bandTxt = (l: string) => {
    if (l.startsWith('<')) return `${T('أقل من', 'Under')} ${kNum(l.slice(1))}`;
    if (l.endsWith('+')) return `${T('أكثر من', 'Over')} ${kNum(l.slice(0, -1))}`;
    const [a, b] = l.split('–'); return T(`من ${kNum(a + 'k')} إلى ${kNum(b)}`, `${kNum(a + 'k')} to ${kNum(b)}`);
  };
  const bandCls = (b: number, c: string) => o.ppsm_bands.find((r) => r.b === b && r.cls === c)?.deals ?? 0;
  const bandTot = (b: number) => o.ppsm_bands.filter((r) => r.b === b).reduce((s, r) => s + r.deals, 0);
  const maxB = Math.max(...bands.map(bandTot));
  const totB = o.ppsm_bands.reduce((s, r) => s + r.deals, 0);
  const modal = bands.reduce((a, b) => (bandTot(b) > bandTot(a) ? b : a));

  // C. deal size: share of deals vs share of value
  const [hC, setHC] = useState<number | null>(null);
  const vd = o.value_bands.reduce((s, r) => s + r.deals, 0), vv = o.value_bands.reduce((s, r) => s + r.value_sar, 0);
  const big = o.value_bands.filter((r) => r.b >= 6);
  const bigD = big.reduce((s, r) => s + r.deals, 0) / vd, bigV = big.reduce((s, r) => s + r.value_sar, 0) / vv;
  const maxC = Math.max(...o.value_bands.map((r) => Math.max(r.deals / vd, r.value_sar / vv)));

  // D. plot size
  const [hD, setHD] = useState<number | null>(null);
  const maxD = Math.max(...o.area_bands.map((r) => r.deals));
  const maxDm = Math.max(...o.area_bands.map((r) => r.median));
  const topMed = o.area_bands.reduce((a, b) => (b.median > a.median ? b : a));

  // E. movers
  const [hE, setHE] = useState<number | null>(null);
  const mv = movers.map((m) => ({ ...m, chg: m.med_cur / m.med_prev - 1 })).filter((m) => isFinite(m.chg)).sort((a, b) => b.chg - a.chg);
  const shown = [...mv.slice(0, 7), ...mv.slice(-7)];
  const maxE = Math.max(...shown.map((m) => Math.abs(m.chg)));
  const up = mv.filter((m) => m.chg > 0).length;

  return (
    <>
      
        <More id="h-mix" className="ch" title={T('توزيع السوق حسب التصنيف، سنوياً', 'Market mix by class, per year')} hint={T('سكني، تجاري، زراعي', 'Residential, commercial, agricultural')}>
          <div>
            <div className="seg" role="group">
              <button aria-pressed={mixK === 'value_sar'} onClick={() => setMixK('value_sar')}>{T('القيمة', 'Value')}</button>
              <button aria-pressed={mixK === 'deals'} onClick={() => setMixK('deals')}>{T('العدد', 'Deals')}</button>
            </div>
          </div>
          <div className="legend">{classes.map((c) => <span key={c}><i style={{ background: C[c] }} />{clsName[c]}</span>)}</div>
          <Fit>{(W) => { const bwA = W / years.length, slim = W < 420; return (<svg viewBox={`0 0 ${W} ${H + 22}`} style={{ direction: 'ltr' }} onMouseLeave={() => setHA(null)}>
            {years.map((y, i) => {
              const rs = yr(y); const tot = rs.reduce((s, r) => s + r[mixK], 0); let acc = 0;
              return (
                <g key={y} onMouseEnter={() => setHA(y)} onClick={() => setHA(y)}>
                  {classes.map((c) => {
                    const r = rs.find((x) => x.cls === c); if (!r) return null;
                    const h = (r[mixK] / tot) * (H - 22); const yy = H - acc - h; acc += h;
                    return (
                      <g key={c}>
                        <rect className="cbar grow" x={i * bwA + bwA * 0.14} y={yy} width={bwA * 0.72} height={Math.max(h, 0.5)} fill={C[c]} opacity={hA && hA !== y ? 0.45 : 1} style={{ animationDelay: `${i * 0.06}s` }} />
                        {h >= 15 && <text x={i * bwA + bwA / 2} y={yy + h / 2 + 4.5} fontSize={slim ? 11 : 13} fontWeight="700" textAnchor="middle" fill={c === 'residential' ? '#FFFFFF' : '#1C1C1E'}>{p1(r[mixK] / tot)}</text>}
                      </g>
                    );
                  })}
                  <text x={i * bwA + bwA / 2} y={14} fontSize={slim ? 11 : 13} fontWeight="600" textAnchor="middle" fill="#1C1C1E">{mixK === 'deals' ? n0(tot) : `${(tot / 1e9).toFixed(1)}${T(' مليار', 'bn')}`}</text>
                  <text x={i * bwA + bwA / 2} y={H + 16} fontSize="12" textAnchor="middle" fill="#636368">{y}{(o.year_quarters?.[y]?.length ?? 4) < 4 ? '*' : ''}</text>
                </g>
              );
            })}
          </svg>); }}</Fit>
          <Readout hint={hint} text={hA ? `${hA}: ` + yr(hA).map((r) => `${clsName[r.cls]} ${p1(r[mixK] / yr(hA).reduce((s, x) => s + x[mixK], 0))} (${mixK === 'deals' ? n0(r.deals) : (r.value_sar / 1e9).toFixed(1) + T(' مليار', 'bn')}، ${T('وسيط', 'median')} ${n0(r.median)})`).join(' · ') : null} />
          <div className="scroll" style={{ maxHeight: 'none' }}>
            <table className="t ctab">
              <thead><tr><th>{T('السنة', 'Year')}</th>{classes.map((c) => <th key={c} className="num">{clsName[c]}</th>)}<th className="num">{mixK === 'deals' ? T('الصفقات', 'Deals') : T('مليار ر.س', 'SAR bn')}</th></tr></thead>
              <tbody>{years.map((y) => { const rs = yr(y); const tot = rs.reduce((s2, r) => s2 + r[mixK], 0); return (
                <tr key={y}><th>{y}{(o.year_quarters?.[y]?.length ?? 4) < 4 ? '*' : ''}</th>{classes.map((c) => { const r = rs.find((x) => x.cls === c); return <td key={c} className="num"><bdi dir="ltr">{r ? p1(r[mixK] / tot) : '–'}</bdi></td>; })}<td className="num">{mixK === 'deals' ? n0(tot) : (tot / 1e9).toFixed(2)}</td></tr>
              ); })}</tbody>
            </table>
          </div>
          {years.includes('2023') && <p className="note">{T('الزراعي في 2023 ليس أراضي زراعية: ملف الوزارة للربع الأول من 2023 يصنف 1,261 شقة «زراعي»، وأبقينا التصنيف كما نُشر.', 'Agricultural in 2023 is not farmland: the Ministry file for Q1 2023 classes 1,261 apartments as agricultural, and the class is kept as published.')}</p>}
          <p className="note">{T('* سنة غير مكتملة: ', '* Incomplete year: ')}{years.filter((y) => (o.year_quarters?.[y]?.length ?? 4) < 4).map((y) => `${y} (${o.year_quarters?.[y]?.length} ${T('أرباع', 'quarters')})`).join(T('، ', ', '))}. {T('النسب تبقى صحيحة لأنها حصص داخل السنة. الوسيط بالريال لكل م².', 'Shares stay valid because they are within each year. Median in SAR/m².')}</p>
        <Src k="calc" ar={ar} via={via} /></More>

        <More id="h-ppsm" className="ch" title={T('توزيع أسعار المتر', 'Where prices per m² fall')} hint={T(`الأكثر تداولاً: ${bandLbl(modal)} ر.س/م²`, `Most traded: ${bandLbl(modal)} SAR/m²`)}>
          <div className="legend">{classes.map((c) => <span key={c}><i style={{ background: C[c] }} />{clsName[c]}</span>)}<span>{period}</span></div>
          <Fit>{(W) => { const bwB = W / bands.length, slim = W < 420; return (<svg viewBox={`0 0 ${W} ${H + 22}`} style={{ direction: 'ltr' }} onMouseLeave={() => setHB(null)}>
            {bands.map((b, i) => {
              let acc = 0;
              return (
                <g key={b} onMouseEnter={() => setHB(b)} onClick={() => setHB(b)}>
                  <rect x={i * bwB} y={0} width={bwB} height={H} fill="transparent" />
                  {classes.map((c) => {
                    const r = o.ppsm_bands.find((x) => x.b === b && x.cls === c); if (!r) return null;
                    const h = (r.deals / maxB) * (H - 40); const yy = H - acc - h; acc += h;
                    return <rect key={c} className="cbar grow" x={i * bwB + bwB * 0.12} y={yy} width={bwB * 0.76} height={h} fill={C[c]} rx="2" opacity={hB != null && hB !== b ? 0.45 : 1} style={{ animationDelay: `${i * 0.05}s` }} />;
                  })}
                  <text x={i * bwB + bwB / 2} y={H - (bandTot(b) / maxB) * (H - 40) - 19} fontSize={slim ? 11 : 13} fontWeight="700" textAnchor="middle" fill="#1C1C1E">{p1(bandTot(b) / totB)}</text>
                  <text x={i * bwB + bwB / 2} y={H - (bandTot(b) / maxB) * (H - 40) - 6} fontSize="12" textAnchor="middle" fill="#636368">{n0(bandTot(b))}</text>
                  <text x={i * bwB + bwB / 2} y={H + 16} fontSize="12" textAnchor="middle" fill="#636368">{bandLbl(b)}</text>
                </g>
              );
            })}
          </svg>); }}</Fit>
          <Readout hint={hint} text={hB != null ? `${bandLbl(hB)} ${T('ر.س/م²', 'SAR/m²')}: ${n0(bandTot(hB))} ${T('صفقة', 'deals')} (${p1(bandTot(hB) / totB)}) · ` + classes.map((c) => `${clsName[c]} ${n0(bandCls(hB, c))}`).join(' · ') : null} />
          <div className="scroll" style={{ maxHeight: 'none' }}>
            <table className="t ctab">
              <thead><tr><th>{T('ر.س/م²', 'SAR/m²')}</th>{classes.map((c) => <th key={c} className="num">{clsName[c]}</th>)}<th className="num">{T('الإجمالي', 'Total')}</th></tr></thead>
              <tbody>
                {bands.map((b) => (
                  <tr key={b}><th>{bandTxt(bandLbl(b))}</th>{classes.map((c) => <td key={c} className="num">{n0(bandCls(b, c))}</td>)}<td className="num"><b>{n0(bandTot(b))}</b></td></tr>
                ))}
                <tr><th>{T('الإجمالي', 'Total')}</th>{classes.map((c) => { const v = bands.reduce((s2, b) => s2 + bandCls(b, c), 0); return <td key={c} className="num"><b>{n0(v)}</b><br /><span className="muted"><bdi dir="ltr">{p1(v / totB)}</bdi></span></td>; })}<td className="num"><b>{n0(totB)}</b></td></tr>
              </tbody>
            </table>
          </div>
          <div className="insight">{T(`أكثر نطاق سعري تداولاً: ${bandLbl(modal)} ر.س/م² بنسبة ${p1(bandTot(modal) / totB)} من ${n0(totB)} صفقة.`, `Most traded band: ${bandLbl(modal)} SAR/m², ${p1(bandTot(modal) / totB)} of ${n0(totB)} deals.`)}</div>
        <Src k="calc" ar={ar} via={via} /></More>

        <More id="h-size" className="ch" title={T('حجم الصفقة: حصة العدد مقابل حصة القيمة', 'Deal size: share of deals vs share of value')} hint={T(`10 ملايين فأكثر: ${p1(bigV)} من القيمة`, `SAR 10m+: ${p1(bigV)} of value`)}>
          <div className="legend"><span><i style={{ background: '#A5D0B5' }} />{T('نسبة من عدد الصفقات', 'Share of deals')}</span><span><i style={{ background: '#1E7D46' }} />{T('نسبة من القيمة', 'Share of value')}</span><span>{period}</span></div>
          <Fit>{(W) => {  return (<svg viewBox={`0 0 ${W} ${o.value_bands.length * 30}`} style={{ direction: 'ltr' }} onMouseLeave={() => setHC(null)}>
            {o.value_bands.map((r, i) => {
              const y = i * 30; const L = 70, w = W - L - 50;
              return (
                <g key={r.b} onMouseEnter={() => setHC(r.b)} onClick={() => setHC(r.b)} opacity={hC != null && hC !== r.b ? 0.5 : 1}>
                  <rect x={0} y={y} width={W} height={30} fill="transparent" />
                  <text x={L - 8} y={y + 18} fontSize="12" textAnchor="end" fill="#636368">{r.lbl}</text>
                  <rect className="growx" x={L} y={y + 4} width={(r.deals / vd / maxC) * w} height={10} rx="2" fill="#A5D0B5" style={{ animationDelay: `${i * 0.05}s` }} />
                  <rect className="growx" x={L} y={y + 15} width={(r.value_sar / vv / maxC) * w} height={10} rx="2" fill="#1E7D46" style={{ animationDelay: `${i * 0.05 + 0.1}s` }} />
                  <text x={L + (r.deals / vd / maxC) * w + 5} y={y + 13} fontSize="12" fill="#636368">{p1(r.deals / vd)}</text>
                  <text x={L + (r.value_sar / vv / maxC) * w + 5} y={y + 25} fontSize="12" fontWeight="600" fill="#1C1C1E">{p1(r.value_sar / vv)}</text>
                </g>
              );
            })}
          </svg>); }}</Fit>
          <Readout hint={hint} text={hC != null ? (() => { const r = o.value_bands.find((x) => x.b === hC)!; return `${r.lbl} ${T('ر.س', 'SAR')}: ${n0(r.deals)} ${T('صفقة', 'deals')} (${p1(r.deals / vd)})، ${(r.value_sar / 1e9).toFixed(2)} ${T('مليار', 'bn')} (${p1(r.value_sar / vv)})`; })() : null} />
          <div className="insight">{T(`الصفقات ≥ 10 ملايين تمثل ${p1(bigD)} فقط من العدد لكنها ${p1(bigV)} من القيمة: هذا هو السوق المؤسسي.`, `Deals of SAR 10m+ are only ${p1(bigD)} of the count but ${p1(bigV)} of the value: that is the institutional market.`)}</div>
        <Src k="calc" ar={ar} via={via} /></More>

        <More id="h-area" className="ch" title={T('المساحة مقابل سعر المتر', 'Plot size vs price per m²')} hint={T(`الأعلى سعراً: ${topMed.lbl} م²`, `Highest: ${topMed.lbl} m²`)}>
          <div className="legend"><span><i style={{ background: '#C9E4D2' }} />{T('عدد الصفقات', 'Deals')}</span><span><i style={{ background: '#B87A10', borderRadius: 99 }} />{T('الوسيط ر.س/م²', 'Median SAR/m²')}</span><span>{period}</span></div>
          <Fit>{(W) => { const bwD = W / o.area_bands.length, slim = W < 420, sz = (l: string) => (slim ? l.replace(/,000/g, 'k') : l); return (<svg viewBox={`0 0 ${W} ${H + 22}`} style={{ direction: 'ltr' }} onMouseLeave={() => setHD(null)}>
            {o.area_bands.map((r, i) => (
              <g key={r.b} onMouseEnter={() => setHD(r.b)} onClick={() => setHD(r.b)}>
                <rect x={i * bwD} y={0} width={bwD} height={H} fill="transparent" />
                <rect className="cbar grow" x={i * bwD + bwD * 0.15} y={H - (r.deals / maxD) * (H - 30)} width={bwD * 0.7} height={(r.deals / maxD) * (H - 30)} rx="3" fill={hD === r.b ? '#A5D0B5' : '#C9E4D2'} style={{ animationDelay: `${i * 0.06}s` }} />
                <text x={i * bwD + bwD / 2} y={H - 6} fontSize="12" textAnchor="middle" fill="#1C1C1E">{n0(r.deals)}</text>
                <text x={i * bwD + bwD / 2} y={H + 16} fontSize="12" textAnchor="middle" fill="#636368">{sz(r.lbl)}</text>
              </g>
            ))}
            <path d={o.area_bands.map((r, i) => `${i ? 'L' : 'M'}${i * bwD + bwD / 2},${H - 20 - (r.median / maxDm) * (H - 50)}`).join('')} fill="none" stroke="#B87A10" strokeWidth="2.5" style={{ pointerEvents: 'none' }} />
            {o.area_bands.map((r, i) => <g key={'m' + r.b} style={{ pointerEvents: 'none' }}><circle cx={i * bwD + bwD / 2} cy={H - 20 - (r.median / maxDm) * (H - 50)} r="4" fill="#B87A10" stroke="#FFFFFF" strokeWidth="1.5" /><text x={i * bwD + bwD / 2} y={H - 30 - (r.median / maxDm) * (H - 50)} fontSize="12" textAnchor="middle" fill="#7A5000" fontWeight="600">{n0(r.median)}</text></g>)}
          </svg>); }}</Fit>
          <Readout hint={hint} text={hD != null ? (() => { const r = o.area_bands.find((x) => x.b === hD)!; return `${r.lbl} ${T('م²', 'm²')}: ${n0(r.deals)} ${T('صفقة', 'deals')}، ${T('الوسيط', 'median')} ${n0(r.median)} ${T('ر.س/م²', 'SAR/m²')}`; })() : null} />
          <div className="insight">{T(`أعلى سعر للمتر في فئة ${topMed.lbl} م² (${n0(topMed.median)} ر.س/م²). الوحدات الصغيرة غالباً شقق مبنية، والأراضي الكبيرة أرخص للمتر.`, `Highest price per m² is in the ${topMed.lbl} m² band (${n0(topMed.median)} SAR/m²). Small units are mostly built apartments; larger land is cheaper per m².`)}</div>
        <Src k="calc" ar={ar} via={via} /></More>

      <More id="h-movers" className="ch" title={T(`أكثر الأحياء ارتفاعاً وانخفاضاً في سعر المتر السكني، ${cur} مقابل ${prev}`, `Biggest risers and fallers in residential price per m², ${cur} vs ${prev}`)} hint={T(`${up} من ${mv.length} حياً ارتفع`, `${up} of ${mv.length} rose`)}>
        <Fit>{(W) => { const c = W / 2; return (<svg viewBox={`0 0 ${W} ${shown.length * 24 + 6}`} style={{ direction: 'ltr' }} onMouseLeave={() => setHE(null)}>
          <line x1={c} x2={c} y1={0} y2={shown.length * 24 + 6} stroke="#D1D1D6" />
          {shown.map((m, i) => {
            const w = (Math.abs(m.chg) / maxE) * (c - 62); const y = i * 24 + 3 + (i >= 7 ? 6 : 0); const pos = m.chg >= 0;
            return (
              <g key={m.id} onMouseEnter={() => setHE(m.id)} onClick={() => setHE(m.id)} opacity={hE != null && hE !== m.id ? 0.5 : 1}>
                <rect x={0} y={y} width={W} height={22} fill="transparent" />
                <rect className={pos ? 'growx' : ''} x={pos ? c : c - w} y={y + 4} width={w} height={14} rx="3" fill={pos ? '#1E7D46' : '#C23B22'} style={{ animationDelay: `${i * 0.03}s` }} />
                <text x={pos ? c - 8 : c + 8} y={y + 15} fontSize="12.5" textAnchor={pos ? 'end' : 'start'} fill="#1C1C1E">{m.name}</text>
                <text x={pos ? c + 4 + w : c - 4 - w} y={y + 15} fontSize="12" textAnchor={pos ? 'start' : 'end'} fill={pos ? '#1E7D46' : '#C23B22'} fontWeight="600">{sg(m.chg)}</text>
              </g>
            );
          })}
        </svg>); }}</Fit>
        <Readout hint={hint} text={hE != null ? (() => { const m = mv.find((x) => x.id === hE)!; return `${m.name}: ${n0(m.med_prev)} → ${n0(m.med_cur)} ${T('ر.س/م²', 'SAR/m²')} (${sg(m.chg)})، ${n0(m.deals_cur)} ${T(`صفقة في ${cur}`, `deals in ${cur}`)}`; })() : null} />
        <p className="note">{T(`${up} من ${mv.length} حياً ارتفع وسيطها. يشمل فقط الأحياء التي لها 40 صفقة سكنية أو أكثر في ${cur}. التغير في الوسيط قد يعكس اختلاف نوع العقارات المباعة وليس السعر فقط.`, `${up} of ${mv.length} districts saw their median rise. Only districts with 40+ residential deals in ${cur}. A change in the median can reflect a different mix of properties sold, not only price.`)} <Link href="/map">{T('عرض على الخريطة', 'Open the map')}</Link></p>
      <Src k="calc" ar={ar} via={via} /></More>
    </>
  );
}
