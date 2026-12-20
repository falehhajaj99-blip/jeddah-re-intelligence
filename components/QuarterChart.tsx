import type { CityQuarter } from '@/lib/db';

// Bars of quarterly deal value. Quarters with no usable source file are drawn hatched.
export default function QuarterChart({ data, missing, label }: { data: CityQuarter[]; missing: string[]; label: string }) {
  const all = [...data.map((d) => d.quarter), ...missing].sort();
  const byQ = new Map(data.map((d) => [d.quarter, d]));
  const max = Math.max(...data.map((d) => d.value_sar)) / 1e9;
  const W = 760, H = 220, pad = 24, bw = (W - pad) / all.length;
  const peak = data.reduce((a, b) => (b.value_sar > a.value_sar ? b : a));
  return (
    <svg viewBox={`0 0 ${W} ${H + 34}`} role="img" aria-label={label} style={{ width: '100%', height: 'auto' }}>
      <defs><pattern id="h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="#E8C9A8" /></pattern></defs>
      {all.map((q, i) => {
        const d = byQ.get(q); const x = pad + i * bw + 3; const w = bw - 6;
        if (!d) return <g key={q}><rect x={x} y={H - 40} width={w} height={40} fill="url(#h)" /><text x={x + w / 2} y={H - 46} fontSize="10" textAnchor="middle" fill="#7A4B0B">n/a</text><text x={x + w / 2} y={H + 16} fontSize="10" textAnchor="middle" fill="#5B6573">{q.slice(5)}</text></g>;
        const v = d.value_sar / 1e9; const h = (v / max) * (H - 30);
        return (
          <g key={q}>
            <rect x={x} y={H - h} width={w} height={h} rx="2" fill={q === peak.quarter ? '#0B6E6E' : '#9CCBC5'} />
            <text x={x + w / 2} y={H - h - 5} fontSize="10" textAnchor="middle" fill="#3D4756">{v.toFixed(1)}</text>
            <text x={x + w / 2} y={H + 16} fontSize="10" textAnchor="middle" fill="#5B6573">{q.slice(5)}</text>
            {q.endsWith('Q1') && <text x={x + w / 2} y={H + 30} fontSize="10" textAnchor="middle" fill="#5B6573">{q.slice(0, 4)}</text>}
          </g>
        );
      })}
      <line x1={pad} x2={W} y1={H} y2={H} stroke="#C9C4B8" />
    </svg>
  );
}
