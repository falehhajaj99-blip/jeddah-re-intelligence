'use client';
import { useMemo, useState } from 'react';
import type { TrendRow } from '@/lib/db';
import Fit from './Fit';

const n0 = (v: number | null | undefined) => (v == null || !isFinite(v) ? '–' : Math.round(v).toLocaleString('en-US'));
const pc = (v: number | null) => (v == null || !isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%`);
const qnext = (q: string) => { const y = +q.slice(0, 4), n = +q.slice(6); return n === 4 ? `${y + 1}-Q1` : `${y}-Q${n + 1}`; };
const qOfDate = (d: string) => `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}`;
const MIN_DEALS = 5;

type Pt = { q: string; r?: TrendRow };
export default function PriceTrend({ data, ar, from, to, title, missing = [] }: { data: TrendRow[]; ar: boolean; from?: string; to?: string; title: string; missing?: string[] }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [mode, setMode] = useState<'q' | 'y'>('q');
  const [hov, setHov] = useState<number | null>(null);

  const pts: Pt[] = useMemo(() => {
    if (!data.length) return [];
    if (mode === 'y') {
      // yearly median approximated by the deal-weighted mean of quarterly medians; shown as such
      const by = new Map<string, TrendRow[]>();
      for (const r of data) { const y = r.quarter.slice(0, 4); by.set(y, [...(by.get(y) ?? []), r]); }
      return [...by.entries()].map(([y, rs]) => {
        const n = rs.reduce((s, r) => s + r.deals, 0); const w = (k: 'median' | 'p25' | 'p75') => rs.reduce((s, r) => s + r[k] * r.deals, 0) / n;
        return { q: y, r: { quarter: y, deals: n, median: w('median'), p25: w('p25'), p75: w('p75'), value_sar: rs.reduce((s, r) => s + r.value_sar, 0) } };
      });
    }
    const by = new Map(data.map((r) => [r.quarter, r]));
    const out: Pt[] = []; let q = data[0].quarter; const last = data[data.length - 1].quarter;
    while (q <= last) { out.push({ q, r: by.get(q) }); q = qnext(q); }
    return out;
  }, [data, mode]);

  if (!pts.length) return null;
  const ok = (p: Pt) => p.r && p.r.deals >= MIN_DEALS;
  const vals = pts.filter(ok).flatMap((p) => [p.r!.p25, p.r!.p75]);
  if (!vals.length) return <section className="card"><h2>{title}</h2><p className="note">{T('لا توجد صفقات كافية لرسم الاتجاه.', 'Not enough deals to draw a trend.')}</p></section>;
  const lo = Math.min(...vals) * 0.92, hi = Math.max(...vals) * 1.05;
  const maxN = Math.max(...pts.map((p) => p.r?.deals ?? 0));

  // segments of consecutive reliable points
  const segs: number[][] = []; let cur: number[] = [];
  pts.forEach((p, i) => { if (ok(p)) cur.push(i); else if (cur.length) { segs.push(cur); cur = []; } }); if (cur.length) segs.push(cur);
  const inSel = (p: Pt) => { if (mode === 'y') return (!from || p.q >= from.slice(0, 4)) && (!to || p.q <= to.slice(0, 4)); return (!from || p.q >= qOfDate(from)) && (!to || p.q <= qOfDate(to)); };
  const sel = pts.map((p, i) => ({ p, i })).filter(({ p }) => inSel(p) && ok(p));
  const firstSel = sel[0], lastSel = sel[sel.length - 1];
  const relOk = pts.filter(ok); const latest = relOk[relOk.length - 1];
  const yoyOf = (i: number) => { const p = pts[i]; if (!p.r) return null; const k = mode === 'y' ? 1 : 4; const b = pts[i - k]; return b && ok(b) ? p.r.median / b.r!.median - 1 : null; };
  const popOf = (i: number) => { const p = pts[i]; if (!p.r) return null; for (let j = i - 1; j >= 0; j--) if (ok(pts[j])) return p.r.median / pts[j].r!.median - 1; return null; };
  const li = pts.indexOf(latest);
  const periodChg = firstSel && lastSel && firstSel.i !== lastSel.i ? lastSel.p.r!.median / firstSel.p.r!.median - 1 : null;
  const h = hov != null ? pts[hov] : null;
  const cls = (v: number | null) => (v == null ? '' : v >= 0 ? 'pos' : 'neg');

  return (
    <section className="card ptrend">
      <div className="pth">
        <h2>{title}</h2>
        <div className="seg" role="group">
          <button aria-pressed={mode === 'q'} onClick={() => setMode('q')}>{T('ربع سنوي', 'Quarterly')}</button>
          <button aria-pressed={mode === 'y'} onClick={() => setMode('y')}>{T('سنوي', 'Yearly')}</button>
        </div>
      </div>
      <div className="ptk">
        <div><span className="l">{T('آخر وسيط', 'Latest median')} <bdi>({latest.q})</bdi></span><b className="num">{n0(latest.r!.median)}</b><span className="l">{T('ر.س/م²', 'SAR/m²')}</span></div>
        <div><span className="l">{mode === 'q' ? T('مقابل الربع السابق', 'vs previous quarter') : T('مقابل السنة السابقة', 'vs previous year')}</span><b className={`num ${cls(popOf(li))}`}><bdi dir="ltr">{pc(popOf(li))}</bdi></b></div>
        {mode === 'q' && <div><span className="l">{T('مقابل نفس الربع العام الماضي', 'vs same quarter last year')}</span><b className={`num ${cls(yoyOf(li))}`}><bdi dir="ltr">{pc(yoyOf(li))}</bdi></b></div>}
        {periodChg != null && <div><span className="l">{T('التغير خلال الفترة المختارة', 'Change over chosen period')} <bdi dir="ltr">({firstSel.p.q} → {lastSel.p.q})</bdi></span><b className={`num ${cls(periodChg)}`}><bdi dir="ltr">{pc(periodChg)}</bdi></b></div>}
      </div>
      <div className="ptwrap">
        <Fit max={1000}>{(W) => {
  const H = 200, PL = 8, PR = 8, PT = 16, CH = 170, BH = 34;
  const bw = (W - PL - PR) / pts.length;
  const x = (i: number) => PL + bw * i + bw / 2;
  const y = (v: number) => PT + CH - ((v - lo) / (hi - lo)) * CH;
  const line = (k: 'median' | 'p25' | 'p75', s: number[]) => s.map((i, j) => `${j ? 'L' : 'M'}${x(i)},${y(pts[i].r![k])}`).join('');
  const band = (s: number[]) => line('p75', s) + s.slice().reverse().map((i) => `L${x(i)},${y(pts[i].r!.p25)}`).join('') + 'Z';

  return (
        <svg viewBox={`0 0 ${W} ${H + BH}`} style={{ direction: 'ltr', width: '100%', height: 'auto' }} onMouseLeave={() => setHov(null)} role="img" aria-label={title}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => { const v = lo + (hi - lo) * t; return <g key={t}><line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} stroke="rgba(60,60,67,.1)" /><text x={W - PR} y={y(v) - 3} fontSize="12" textAnchor="end" fill="#636368">{n0(v)}</text></g>; })}
          {pts.map((p, i) => inSel(p) && <rect key={'s' + i} x={x(i) - bw / 2} y={PT - 8} width={bw} height={CH + 8} fill="rgba(118,118,128,.07)" />)}
          {segs.map((s, k) => <path key={'b' + k} d={band(s)} fill="#1E7D46" opacity=".13" />)}
          {segs.map((s, k) => <path key={'l' + k} d={line('median', s)} fill="none" stroke="#1E7D46" strokeWidth="2.5" strokeLinejoin="round" />)}
          {pts.map((p, i) => p.r && (
            <g key={'p' + i}>
              <rect x={x(i) - bw * 0.3} y={H + BH - 2 - ((p.r.deals / maxN) * (BH - 6))} width={bw * 0.6} height={(p.r.deals / maxN) * (BH - 6)} fill={hov === i ? '#1E7D46' : '#C7C7CC'} rx="1.5" />
              {ok(p) && <circle cx={x(i)} cy={y(p.r.median)} r={hov === i ? 5.5 : 3} fill={hov === i ? '#145C33' : '#1E7D46'} stroke="#FFFFFF" strokeWidth="1.5" />}
            </g>
          ))}
          {pts.map((p, i) => (mode === 'y' || p.q.endsWith('Q1') || (i === 0 && !pts.slice(1, Math.ceil(36 / bw)).some((z) => z.q.endsWith('Q1')))) && <text key={'t' + i} x={x(i)} y={PT + CH + 17} fontSize="12" textAnchor="middle" fill="#636368">{mode === 'y' ? p.q : p.q.slice(0, 4)}</text>)}
          {pts.map((p, i) => !p.r && <text key={'g' + i} x={x(i)} y={PT + CH - 6} fontSize="11" textAnchor="middle" fill="#8A5A00">n/a</text>)}
          {pts.map((_, i) => <rect key={'h' + i} x={x(i) - bw / 2} y={0} width={bw} height={H + BH} fill="transparent" onMouseEnter={() => setHov(i)} onClick={() => setHov(i)} />)}
        </svg>
        ); }}</Fit>
        {h && (
          <div className="maptip pttip" style={hov! > pts.length / 2 ? { left: 8 } : { right: 8 }}>
            <b><bdi dir="ltr">{h.q}</bdi></b>
            {h.r ? <>
              <span>{T('الوسيط', 'Median')}: <span className="num">{n0(h.r.median)}</span> {T('ر.س/م²', 'SAR/m²')}</span>
              <span className="muted">{T('النطاق المعتاد', 'Typical range')}: <bdi dir="ltr">{n0(h.r.p25)} – {n0(h.r.p75)}</bdi></span>
              <span>{T('الصفقات', 'Deals')}: <span className="num">{n0(h.r.deals)}</span></span>
              {ok(h) ? <>
                <span>{mode === 'q' ? T('مقابل الربع السابق', 'vs prev. quarter') : T('مقابل السنة السابقة', 'vs prev. year')}: <bdi dir="ltr" className={cls(popOf(hov!))}>{pc(popOf(hov!))}</bdi></span>
                {mode === 'q' && <span>{T('سنوي', 'Year on year')}: <bdi dir="ltr" className={cls(yoyOf(hov!))}>{pc(yoyOf(hov!))}</bdi></span>}
              </> : <span className="muted">{T(`أقل من ${MIN_DEALS} صفقات، لا يُرسم`, `Under ${MIN_DEALS} deals, not plotted`)}</span>}
            </> : <span className="muted">{missing.includes(h.q) ? T('ملف الوزارة لهذا الربع غير صالح (مكرر من ربع سابق) فاستُبعد', 'The MoJ file for this quarter was unusable (it repeated an earlier quarter), so it is excluded') : T('لا صفقات', 'No deals')}</span>}
          </div>
        )}
      </div>
      <details className="fdet"><summary>{T('كيف أقرأ هذا الرسم؟', 'How do I read this chart?')}</summary><p className="note">{T('الخط: وسيط سعر المتر لكل الصفقات المطابقة للفلاتر (عدا الفترة). الشريط: النطاق بين الربيع الأدنى والأعلى. الأعمدة: عدد الصفقات. المنطقة المظللة: الفترة المختارة. السنوي: متوسط الوسيط الربعي مرجحاً بعدد الصفقات.', 'Line: median SAR/m² of all deals matching the filters (except the period). Band: 25th–75th percentile. Bars: number of deals. Shaded: the chosen period. Yearly view: quarterly medians weighted by deal count.')}</p></details>
    </section>
  );
}
