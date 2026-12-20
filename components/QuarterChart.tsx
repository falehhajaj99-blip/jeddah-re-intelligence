'use client';
import { useState } from 'react';
import type { CityQuarter } from '@/lib/db';

type K = 'value' | 'deals' | 'median';
// Interactive quarterly bars. Quarters with no usable source file are drawn hatched.
export default function QuarterChart({ data, missing, label }: { data: CityQuarter[]; missing: string[]; label: string }) {
  const [k, setK] = useState<K>('value');
  const [hov, setHov] = useState<string | null>(null);
  const ar = /[\u0600-\u06FF]/.test(label);
  const get = (d: CityQuarter) => (k === 'value' ? d.value_sar / 1e9 : k === 'deals' ? d.deals : d.median_ppsm);
  const fmt = (v: number) => (k === 'value' ? v.toFixed(1) : Math.round(v).toLocaleString('en-US'));
  const all = [...data.map((d) => d.quarter), ...missing].sort();
  const byQ = new Map(data.map((d) => [d.quarter, d]));
  const max = Math.max(...data.map(get));
  const W = 760, H = 220, pad = 24, bw = (W - pad) / all.length;
  const peak = data.reduce((a, b) => (get(b) > get(a) ? b : a));
  const h = hov ? byQ.get(hov) : undefined;
  const opts: [K, string][] = [['value', ar ? 'القيمة (مليار ر.س)' : 'Value (SAR bn)'], ['deals', ar ? 'عدد الصفقات' : 'Deals'], ['median', ar ? 'الوسيط ر.س/م²' : 'Median SAR/m²']];
  return (
    <div style={{ position: 'relative' }}>
      <div className="seg" role="group" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
        {opts.map(([key, l]) => <button key={key} aria-pressed={k === key} onClick={() => setK(key)}>{l}</button>)}
      </div>
      <svg viewBox={`0 0 ${W} ${H + 34}`} role="img" aria-label={label} style={{ width: '100%', height: 'auto' }} onMouseLeave={() => setHov(null)}>
        <defs><pattern id="h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="#7A6A45" /></pattern></defs>
        {all.map((q, i) => {
          const d = byQ.get(q); const x = pad + i * bw + 3; const w = bw - 6;
          if (!d) return <g key={q}><rect x={x} y={H - 40} width={w} height={40} fill="url(#h)" /><text x={x + w / 2} y={H - 46} fontSize="10" textAnchor="middle" fill="#D4AF61">n/a</text><text x={x + w / 2} y={H + 16} fontSize="10" textAnchor="middle" fill="#A9AE98">{q.slice(5)}</text></g>;
          const v = get(d); const bh = (v / max) * (H - 30); const on = hov === q;
          return (
            <g key={q} onMouseEnter={() => setHov(q)} style={{ cursor: 'default' }}>
              <rect x={x - 3} y={0} width={w + 6} height={H} fill={on ? 'rgba(212,175,97,.06)' : 'transparent'} />
              <rect x={x} y={H - bh} width={w} height={bh} rx="2" fill={on ? '#4CC07A' : q === peak.quarter ? '#D4AF61' : '#7A6A45'} style={{ transition: 'y .3s, height .3s, fill .15s' }} />
              <text x={x + w / 2} y={H - bh - 5} fontSize="10" textAnchor="middle" fill="#D6D0C0">{fmt(v)}</text>
              <text x={x + w / 2} y={H + 16} fontSize="10" textAnchor="middle" fill="#A9AE98">{q.slice(5)}</text>
              {q.endsWith('Q1') && <text x={x + w / 2} y={H + 30} fontSize="10" textAnchor="middle" fill="#A9AE98">{q.slice(0, 4)}</text>}
            </g>
          );
        })}
        <line x1={pad} x2={W} y1={H} y2={H} stroke="#4A5446" />
      </svg>
      {h && (
        <div className="maptip" style={{ position: 'absolute', top: 44, insetInlineEnd: 8 }}>
          <b>{h.quarter}</b>
          <span>{ar ? 'الصفقات' : 'Deals'}: <span className="num">{h.deals.toLocaleString('en-US')}</span></span>
          <span>{ar ? 'القيمة' : 'Value'}: <span className="num">{(h.value_sar / 1e9).toFixed(2)} {ar ? 'مليار ر.س' : 'SAR bn'}</span></span>
          <span>{ar ? 'الوسيط' : 'Median'}: <span className="num">{Math.round(h.median_ppsm).toLocaleString('en-US')} {ar ? 'ر.س/م²' : 'SAR/m²'}</span></span>
          <span className="muted">{ar ? 'بحجم مؤسسي' : 'Institutional-size'}: {h.inst_deals}</span>
        </div>
      )}
    </div>
  );
}
