'use client';
import { useState } from 'react';
import type { CityQuarter } from '@/lib/db';
import Fit from './Fit';

type K = 'value' | 'deals' | 'median';
// Interactive quarterly bars. Quarters with no usable source file are drawn in grey.
export default function QuarterChart({ data, missing, label }: { data: CityQuarter[]; missing: string[]; label: string }) {
  const [k, setK] = useState<K>('value');
  const [hov, setHov] = useState<string | null>(null);
  const ar = /[\u0600-\u06FF]/.test(label);
  const get = (d: CityQuarter) => (k === 'value' ? d.value_sar / 1e9 : k === 'deals' ? d.deals : d.median_ppsm);
  const fmt = (v: number) => (k === 'value' ? v.toFixed(1) : Math.round(v).toLocaleString('en-US'));
  const all = [...data.map((d) => d.quarter), ...missing].sort();
  const byQ = new Map(data.map((d) => [d.quarter, d]));
  const max = Math.max(...data.map(get));
  const H = 230, last = data[data.length - 1]?.quarter;
  const peak = data.reduce((a, b) => (get(b) > get(a) ? b : a));
  const h = hov ? byQ.get(hov) : undefined;
  const opts: [K, string][] = [['value', ar ? 'القيمة (مليار ر.س)' : 'Value (SAR bn)'], ['deals', ar ? 'عدد الصفقات' : 'Deals'], ['median', ar ? 'الوسيط ر.س/م²' : 'Median SAR/m²']];
  return (
    <div style={{ position: 'relative' }}>
      <div className="seg" role="group" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
        {opts.map(([key, l]) => <button key={key} aria-pressed={k === key} onClick={() => setK(key)}>{l}</button>)}
      </div>
      <Fit max={1000}>{(W) => { const pad = 4, bw = (W - pad) / all.length, room = bw >= 34; return (
      <svg viewBox={`0 0 ${W} ${H + 34}`} role="img" aria-label={label} style={{ width: '100%', height: 'auto' }} onMouseLeave={() => setHov(null)}>
        {all.map((q, i) => {
          const d = byQ.get(q); const gap = Math.min(3, bw * 0.12), x = pad + i * bw + gap, w = bw - gap * 2;
          if (!d) return <g key={q}><rect x={x} y={H - 40} width={w} height={40} fill="#E5E5EA" /><text x={x + w / 2} y={H - 46} fontSize="11" textAnchor="middle" fill="#8A5A00">n/a</text>{room && <text x={x + w / 2} y={H + 16} fontSize="12" textAnchor="middle" fill="#636368">{q.slice(5)}</text>}</g>;
          const v = get(d); const bh = (v / max) * (H - 30); const on = hov === q;
          return (
            <g key={q} onMouseEnter={() => setHov(q)} onClick={() => setHov(q)} style={{ cursor: 'default' }}>
              <rect x={x - gap} y={0} width={bw} height={H} fill={on ? 'rgba(118,118,128,.08)' : 'transparent'} />
              <rect x={x} y={H - bh} width={w} height={bh} rx="2" fill={on ? '#145C33' : q === peak.quarter ? '#1E7D46' : '#A5D0B5'} style={{ transition: 'y .3s, height .3s, fill .15s' }} />
              {(room || on || (!hov && (q === peak.quarter || q === last))) && <text x={Math.min(W - 16, Math.max(16, x + w / 2))} y={H - bh - 6} fontSize="12" textAnchor="middle" fill="#1C1C1E">{fmt(v)}</text>}
              {room && <text x={x + w / 2} y={H + 16} fontSize="12" textAnchor="middle" fill="#636368">{q.slice(5)}</text>}
              {q.endsWith('Q1') && <text x={Math.max(14, x + w / 2)} y={H + (room ? 31 : 17)} fontSize="12" textAnchor="middle" fill="#636368">{q.slice(0, 4)}</text>}
            </g>
          );
        })}
        <line x1={pad} x2={W} y1={H} y2={H} stroke="#D1D1D6" />
      </svg>
      ); }}</Fit>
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
