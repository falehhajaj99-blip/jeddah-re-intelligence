'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fmt, measureOf, type Measured, type Shape } from '@/app/map/Measure';
import { n0 } from '@/lib/format';
import type { LL } from '@/lib/measure';
import { toLngLat, toWorld } from './engine/geo.js';
import type { Flight } from './engine/index.js';

type XY = { x: number; y: number };
const NONE: Shape = { pts: [], kind: 'open' };

/** The plot from straight above on the satellite picture: tap its corners, drag any of them to correct it, and see the figures beside our estimate. */
export default function Ruler({ flight, ar, at, est, own, onDone, onClose }: {
  flight: Flight; ar: boolean; at: LL; est: Measured | null; own: Measured | null; onDone: (m: Measured) => void; onClose: () => void;
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const box = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null);
  const [s, setS] = useState<Shape>(own ? { pts: own.pts, kind: 'area' } : NONE), [cur, setCur] = useState<LL | null>(null);
  // the view: the place in the middle, in metres of the map, and metres to a dot
  const [view, setView] = useState<{ x: number; z: number; mpp: number; w: number; h: number } | null>(null);
  const now = useRef(s), eye = useRef(view); now.current = s; eye.current = view;
  const put = useCallback((x: Shape) => { now.current = x; setS(x); }, []);
  const look = useCallback((v: NonNullable<typeof view>) => { v.mpp = Math.max(0.03, Math.min(2, v.mpp)); eye.current = v; setView(v); const [lng, lat] = toLngLat(v.x, v.z); flight.ruler({ lng, lat, mpp: v.mpp }); }, [flight]);
  const spot = (p: XY): LL => { const v = eye.current!; return toLngLat(v.x + (p.x - v.w / 2) * v.mpp, v.z + (p.y - v.h / 2) * v.mpp); };
  const dot = (c: LL): XY => { const v = eye.current!, [x, z] = toWorld(c[0], c[1]); return { x: (x - v.x) / v.mpp + v.w / 2, y: (z - v.z) / v.mpp + v.h / 2 }; };
  const zoom = useCallback((k: number, p?: XY) => { const v = eye.current; if (!v) return; const mpp = Math.max(0.03, Math.min(2, v.mpp * k)), dx = (p?.x ?? v.w / 2) - v.w / 2, dy = (p?.y ?? v.h / 2) - v.h / 2; look({ ...v, x: v.x + dx * (v.mpp - mpp), z: v.z + dy * (v.mpp - mpp), mpp }); }, [look]);
  const undo = useCallback(() => { const x = now.current; put(x.kind === 'open' ? { ...x, pts: x.pts.slice(0, -1) } : { ...x, kind: 'open' }); }, [put]);

  // the whole plot in the part of the picture that the card leaves free
  useEffect(() => {
    const el = box.current!, fit = () => {
      const w = el.clientWidth, h = el.clientHeight, b = el.getBoundingClientRect(), c = panel.current!.getBoundingClientRect(), side = c.width < w * 0.6;
      const left = side && c.left - b.left < w / 2 ? c.right - b.left : 0, right = side && !left ? c.left - b.left : w, low = side ? h : Math.max(120, c.top - b.top);
      const v = eye.current; if (v) { look({ ...v, w, h }); return; }
      const ring = (own ?? est)?.pts.map((p) => toWorld(p[0], p[1])) ?? [], [ax, az] = toWorld(at[0], at[1]), X = ring.length ? ring.map((p) => p[0]) : [ax - 30, ax + 30], Z = ring.length ? ring.map((p) => p[1]) : [az - 30, az + 30];
      const x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z), mpp = Math.max((x1 - x0) / ((right - left) * 0.62), (z1 - z0) / (low * 0.62), 0.06);
      look({ x: (x0 + x1) / 2 - ((left + right) / 2 - w / 2) * mpp, z: (z0 + z1) / 2 - (low / 2 - h / 2) * mpp, mpp, w, h });
    };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => { ro.disconnect(); flight.ruler(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flight, look]);

  useEffect(() => {
    const el = box.current!, on = new Map<number, XY>(); let grab = -1, off: XY = { x: 0, y: 0 }, from: XY = { x: 0, y: 0 }, moved = false, pinch = false;
    const xy = (e: MouseEvent): XY => { const b = el.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    const hit = (p: XY, r: number) => { let best = -1, d = r; now.current.pts.forEach((c, i) => { const q = dot(c), e = Math.hypot(q.x - p.x, q.y - p.y); if (e <= d) { d = e; best = i; } }); return best; };
    const reach = (e: PointerEvent) => (e.pointerType === 'mouse' ? 13 : 26);
    const down = (e: PointerEvent) => {
      if (e.button || !eye.current) return; const p = xy(e); on.set(e.pointerId, p); el.setPointerCapture(e.pointerId); setCur(null);
      if (on.size > 1) { pinch = true; grab = -1; return; }
      pinch = moved = false; from = p; grab = hit(p, reach(e)); if (grab >= 0) { const q = dot(now.current.pts[grab]); off = { x: q.x - p.x, y: q.y - p.y }; }
    };
    const move = (e: PointerEvent) => {
      const p = xy(e), was = on.get(e.pointerId), v = eye.current; if (!v) return;
      if (!was) { if (e.pointerType === 'mouse' && now.current.kind === 'open' && now.current.pts.length) setCur(spot(p)); return; }
      if (on.size > 1) {
        const o = [...on].find(([k]) => k !== e.pointerId)![1], d0 = Math.hypot(was.x - o.x, was.y - o.y), d1 = Math.hypot(p.x - o.x, p.y - o.y); on.set(e.pointerId, p);
        if (d0 > 10 && d1 > 10) zoom(d0 / d1, { x: (p.x + o.x) / 2, y: (p.y + o.y) / 2 }); const w = eye.current!; look({ ...w, x: w.x - (p.x - was.x) / 2 * w.mpp, z: w.z - (p.y - was.y) / 2 * w.mpp }); return;
      }
      if (!moved) { if (Math.hypot(p.x - from.x, p.y - from.y) < (e.pointerType === 'mouse' ? 4 : 8)) return; moved = true; on.set(e.pointerId, p); if (grab < 0) return; } // a plain tap never shifts anything
      if (pinch) { on.set(e.pointerId, p); return; }
      if (grab >= 0) { const c = spot({ x: p.x + off.x, y: p.y + off.y }), i = grab; put({ ...now.current, pts: now.current.pts.map((q, k) => (k === i ? c : q)) }); }
      else look({ ...v, x: v.x - (p.x - was.x) * v.mpp, z: v.z - (p.y - was.y) * v.mpp });
      on.set(e.pointerId, p);
    };
    const up = (e: PointerEvent) => {
      if (!on.delete(e.pointerId)) return; const x = now.current, tap = e.type === 'pointerup' && !moved && !pinch && !on.size, i = grab; if (!on.size) grab = -1; if (!tap || x.kind !== 'open') return;
      if (i === 0 && x.pts.length > 2) put({ ...x, kind: 'area' }); else if (i < 0) put({ ...x, pts: [...x.pts, spot(xy(e))] });
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.004)), xy(e)); }, out = () => setCur(null);
    // the falcon's own keys rest meanwhile
    const key = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || (e.target as HTMLElement).closest?.('input,textarea,select')) return; if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } else if (e.key === 'Backspace') { e.preventDefault(); undo(); } else if (e.key === '+' || e.key === '=') zoom(0.8); else if (e.key === '-') zoom(1.25); else if (!(e.target as HTMLElement).closest?.('button,a')) e.stopImmediatePropagation(); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', out); el.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('keydown', key, true);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('pointerleave', out); el.removeEventListener('wheel', wheel); window.removeEventListener('keydown', key, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, put, undo, zoom]);

  const m = measureOf(s), n = s.pts.length, open = s.kind === 'open', bad = !open && m.area == null, P = view ? s.pts.map(dot) : [], E = view && est ? est.pts.map(dot) : [], c = view && cur && open && n ? dot(cur) : null;
  const path = (l: XY[]) => l.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '), len = (v: number) => `${v.toFixed(1)} ${T('م', 'm')}`;
  const marks = m.sides.map((v, i) => ({ a: P[i], b: P[(i + 1) % n], t: len(v) })); if (c && cur) marks.push({ a: P[n - 1], b: c, t: len(measureOf({ pts: [s.pts[n - 1], cur], kind: 'line' }).length) });
  const gap = m.area != null && est?.area ? m.area - est.area : null;
  return (<>
    <div className="fruler" ref={box} role="application" aria-label={T('صورة القطعة من الأعلى: اضغط على الأركان', 'The plot from above: tap its corners')}>
      <svg aria-hidden="true">
        {E.length > 2 && <polygon points={path(E)} fill="none" stroke="#E0B64F" strokeWidth="2" strokeDasharray="7 6" />}
        {!open && n > 2 && <polygon points={path(P)} fill={bad ? 'rgba(179,38,30,.25)' : 'rgba(255,255,255,.16)'} stroke="none" />}
        {n > 1 && [['rgba(0,0,0,.55)', 6], ['#fff', 3]].map(([k, w]) => (open ? <polyline key={k} points={path(P)} fill="none" stroke={String(k)} strokeWidth={w} strokeLinejoin="round" /> : <polygon key={k} points={path(P)} fill="none" stroke={String(k)} strokeWidth={w} strokeLinejoin="round" />))}
        {c && <line x1={P[n - 1].x} y1={P[n - 1].y} x2={c.x} y2={c.y} stroke="#fff" strokeWidth="2" strokeDasharray="4 5" />}
        {P.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={i === 0 && open && n > 2 ? 11 : 8} fill={i === 0 && open && n > 2 ? '#1E8A4C' : '#fff'} stroke={i === 0 && open && n > 2 ? '#fff' : '#1C1C1E'} strokeWidth="2.5" />)}
      </svg>
      {marks.map((k, i) => <span key={i} className={`mseg${Math.hypot(k.a.x - k.b.x, k.a.y - k.b.y) < 46 ? ' off' : ''}`} dir={ar ? 'rtl' : 'ltr'} style={{ transform: `translate(${((k.a.x + k.b.x) / 2).toFixed(1)}px,${((k.a.y + k.b.y) / 2).toFixed(1)}px) translate(-50%,-50%)` }}>{k.t}</span>)}
    </div>
    <div className="ppanel mpan" ref={panel} role="dialog" aria-label={T('قِس القطعة بنفسك', 'Measure the plot yourself')}>
      <button className="x" onClick={onClose} aria-label={T('إغلاق القياس', 'Close measuring')}>×</button>
      <h3>{T('قِس القطعة بنفسك', 'Measure the plot yourself')}</h3>
      <p className="note" role="status">{n === 0 ? T('اضغط على أركان القطعة واحداً بعد الآخر. حرّك الصورة بالسحب.', 'Tap the plot\u2019s corners one after the other. Drag to move the picture.')
        : open ? (n < 3 ? T('اضغط على الركن التالي.', 'Tap the next corner.') : T('اضغط على النقطة الخضراء لإغلاق الشكل، أو أكمل الأركان.', 'Tap the green point to close the shape, or go on with the corners.'))
          : T('اسحب أي ركن لتصحيح موضعه، وتتغير الأرقام معه.', 'Drag any corner to correct it; the figures follow.')}</p>
      <div className="mvals">
        <div className="big"><span>{T('قياسك', 'Yours')}</span><b dir="ltr">{m.area == null ? '–' : fmt(m.area)}</b><span>{T('م²', 'm²')}</span></div>
        {est?.area != null && <div><span>{T('تقديرنا', 'Our estimate')}</span><b dir="ltr">{n0(est.area)}</b><span>{T('م²', 'm²')}</span></div>}
        {gap != null && <div><span>{T('الفرق', 'Difference')}</span><b dir="ltr">{gap > 0 ? '+' : gap < 0 ? '−' : ''}{n0(Math.abs(gap))}</b><span dir="ltr">{(gap / est!.area! * 100).toFixed(1)}%</span></div>}
        {n > 1 && <div><span>{open ? T('الطول', 'Length') : T('المحيط', 'Perimeter')}</span><b dir="ltr">{fmt(m.length)}</b><span>{T('م', 'm')}</span></div>}
      </div>
      {bad && <p className="note err" role="alert">{T('أضلاع الشكل متقاطعة، فلا تُحسب مساحته. اسحب الأركان حتى لا تتقاطع.', 'The sides cross, so there is no area. Drag the corners until they do not.')}</p>}
      <div className="fact">
        {open && n > 2 && <button className="btn" onClick={() => put({ ...s, kind: 'area' })}>{T('إغلاق الشكل', 'Close shape')}</button>}
        {!open && <button className="btn" disabled={bad} onClick={() => onDone(m)}>{T('استخدم قياسي', 'Use my measurement')}</button>}
        {n === 0 && est && <button className="btn ghost" onClick={() => put({ pts: est.pts, kind: 'area' })}>{T('ابدأ من التقدير وعدّله', 'Start from the estimate')}</button>}
        {n > 0 && <button className="btn ghost" onClick={undo}>{T('تراجع', 'Undo')}</button>}
        {n > 0 && <button className="btn ghost" onClick={() => put(NONE)}>{T('من جديد', 'Start again')}</button>}
      </div>
      <div className="frz"><button className="btn ghost" onClick={() => zoom(0.75)} aria-label={T('تقريب', 'Zoom in')}>+</button><button className="btn ghost" onClick={() => zoom(1.33)} aria-label={T('إبعاد', 'Zoom out')}>−</button></div>
      <p className="note pz">{est ? T('الخط الذهبي المتقطع تقديرنا. ', 'The dashed gold line is our estimate. ') : ''}{T('القياس تقريبي على صورة القمر الصناعي. المساحة الرسمية في الصك أو الكروكي.', 'Approximate, on the satellite picture. The official area is on the deed or survey sketch.')}</p>
    </div>
  </>);
}
