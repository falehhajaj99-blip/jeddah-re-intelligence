'use client';
import { useRef, useState } from 'react';

const NORMAL = 1 / 3; // the speed the falcon starts with
/** How fast to fly, set once and kept, and one large button that stops the falcon in the air at any speed. Works with one thumb while the other steers. */
export default function Throttle({ ar, from, set, stop }: { ar: boolean; from: () => number; set: (v: number) => void; stop: () => void }) {
  const T = (a: string, e: string) => (ar ? a : e), bar = useRef<HTMLDivElement>(null), held = useRef(false), [v, setV] = useState(from);
  const to = (x: number) => { let n = Math.max(0, Math.min(1, x)); if (Math.abs(n - NORMAL) < 0.04) n = NORMAL; setV(n); set(n); };
  const read = (e: React.PointerEvent) => { const b = bar.current!.getBoundingClientRect(); to(1 - (e.clientY - b.top - 16) / (b.height - 32)); };
  const word = v < 0.2 ? T('بطيء', 'Slow') : v < 0.55 ? T('عادي', 'Normal') : T('سريع', 'Fast');
  return (
    <div className="fgas">
      <span>{word}</span>
      <div className="bar" ref={bar} role="slider" tabIndex={0} aria-orientation="vertical" aria-label={T('سرعة الصقر', 'Falcon speed')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={word}
        onPointerDown={(e) => { held.current = true; e.currentTarget.setPointerCapture(e.pointerId); read(e); }} onPointerMove={(e) => { if (held.current) read(e); }} onPointerUp={() => { held.current = false; }} onPointerCancel={() => { held.current = false; }}
        onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => { const d = e.code === 'ArrowUp' ? 0.1 : e.code === 'ArrowDown' ? -0.1 : 0; if (d) { e.preventDefault(); e.stopPropagation(); to(v + d); } }}>
        <i style={{ height: `calc(16px + (100% - 32px) * ${v})` }} /><b style={{ bottom: `calc((100% - 32px) * ${v})` }} />
      </div>
      <button className="stop" onPointerDown={(e) => { e.preventDefault(); stop(); }} onClick={stop}>{T('قف', 'Stop')}</button>
    </div>
  );
}
