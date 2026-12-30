'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Map as MLMap, MapMouseEvent, MapTouchEvent, Marker } from 'maplibre-gl';
import { area, crosses, distance, sides, type LL } from '@/lib/measure';

/** open: still adding points; line: finished path; area: closed shape */
export type Shape = { pts: LL[]; kind: 'open' | 'line' | 'area' };
export type Measured = Shape & { area: number | null; length: number; sides: number[]; est?: boolean }; // est: our estimated plot line, not yet checked by the person
export const EMPTY: Shape = { pts: [], kind: 'open' };
export const measureOf = (s: Shape): Measured => {
  const sd = sides(s.pts, s.kind === 'area');
  return { ...s, sides: sd, length: sd.reduce((a, b) => a + b, 0), area: s.kind === 'area' && !crosses(s.pts) ? area(s.pts) : null };
};
const LU = [['m', 1, 'م', 'm'], ['km', 1e-3, 'كم', 'km'], ['ft', 1 / 0.3048, 'قدم', 'ft']] as const;
const AU = [['m2', 1, 'م²', 'm²'], ['ha', 1e-4, 'هكتار', 'ha'], ['km2', 1e-6, 'كم²', 'km²'], ['ft2', 1 / 0.3048 ** 2, 'قدم²', 'ft²']] as const;
export const fmt = (v: number) => v.toLocaleString('en-US', v > 0 && v < 1 ? { maximumFractionDigits: 5 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const feat = (type: string, coordinates: unknown, properties = {}) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
/** Draws the shape on the map's "draw" source, with the line that follows the mouse while points are being added. */
export function paintShape(map: MLMap, s: Shape, cur?: LL | null) {
  const src = map.getSource('draw') as unknown as { setData: (d: unknown) => void } | undefined; if (!src) return;
  const { pts, kind } = s, f: unknown[] = [];
  if (kind === 'area') f.push(feat('Polygon', [[...pts, pts[0]]])); else if (pts.length > 1) f.push(feat('LineString', pts));
  if (kind === 'open' && cur && pts.length) f.push(feat('LineString', [pts[pts.length - 1], cur], { r: 1 }));
  pts.forEach((c, i) => f.push(feat('Point', c, { first: i === 0 && kind === 'open' && pts.length > 2 ? 1 : 0 })));
  src.setData({ type: 'FeatureCollection', features: f });
}

/** Measuring the way Google Earth does it: click point after point, see each length at once, click the first point to
 *  close the shape or the last one to end a line, drag any point to correct it. */
export default function Measure({ map, lib, ar, init, onDone, onClose }: {
  map: MLMap; lib: typeof import('maplibre-gl'); ar: boolean; init: Shape; onDone: (m: Measured) => void; onClose: () => void;
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [s, setS] = useState<Shape>(init);
  const [cur, setCur] = useState<LL | null>(null);
  const [lu, setLu] = useState(0), [au, setAu] = useState(0);
  const now = useRef(s); now.current = s;
  const put = useCallback((x: Shape) => { now.current = x; setS(x); }, []);
  const undo = useCallback(() => { const x = now.current; if (x.kind !== 'open') put({ ...x, kind: 'open' }); else put({ ...x, pts: x.pts.slice(0, -1) }); }, [put]);
  const close = useCallback(() => { if (now.current.pts.length > 2) put({ ...now.current, kind: 'area' }); }, [put]);

  useEffect(() => {
    let drag = -1, raf = 0, at: LL | null = null, from = { x: 0, y: 0 }, moved = false; // a plain tap never shifts a point
    const hit = (p: { x: number; y: number }, r: number) => {
      let best = -1, d = r;
      now.current.pts.forEach((c, i) => { const q = map.project(c), e = Math.hypot(q.x - p.x, q.y - p.y); if (e <= d) { d = e; best = i; } });
      return best;
    };
    const reach = () => (window.matchMedia('(pointer: coarse)').matches ? 20 : 10);
    const click = (e: MapMouseEvent) => {
      const x = now.current; if (x.kind !== 'open') return;
      const i = hit(e.point, reach()), n = x.pts.length;
      if (i === 0 && n > 2) { put({ ...x, kind: 'area' }); return; }
      if (i >= 0 && i === n - 1 && n > 1) { put({ ...x, kind: 'line' }); return; } // a double click ends the line here
      if (i >= 0) return;
      put({ ...x, pts: [...x.pts, [e.lngLat.lng, e.lngLat.lat]] });
    };
    const down = (e: MapMouseEvent | MapTouchEvent) => {
      if ('points' in e && e.points.length > 1) { drag = -1; return; }
      if (e.originalEvent instanceof MouseEvent && e.originalEvent.button !== 0) return;
      drag = hit(e.point, reach()); from = e.point; moved = false; at = null; if (drag >= 0) e.preventDefault(); // hold the map still while a point moves
    };
    const flush = () => {
      raf = 0; if (!at) return;
      if (drag >= 0) { const c = at; put({ ...now.current, pts: now.current.pts.map((p, i) => (i === drag ? c : p)) }); }
      else if (now.current.kind === 'open' && now.current.pts.length) setCur(at);
    };
    const move = (e: MapMouseEvent | MapTouchEvent) => {
      if (drag >= 0 && !moved) { if (Math.hypot(e.point.x - from.x, e.point.y - from.y) < 4) return; moved = true; }
      at = [e.lngLat.lng, e.lngLat.lat]; if (!raf) raf = requestAnimationFrame(flush); };
    const up = () => { if (drag >= 0 && moved) { cancelAnimationFrame(raf); flush(); } drag = -1; };
    const out = () => { at = null; setCur(null); };
    const key = (e: KeyboardEvent) => {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return;
      if (e.key === 'Escape') onClose(); else if (e.key === 'Backspace') { e.preventDefault(); undo(); }
    };
    const dbl = map.doubleClickZoom.isEnabled(); map.doubleClickZoom.disable();
    map.on('click', click); map.on('mousedown', down); map.on('touchstart', down); map.on('mousemove', move); map.on('touchmove', move);
    map.on('mouseup', up); map.on('touchend', up); map.on('mouseout', out); window.addEventListener('keydown', key); window.addEventListener('mouseup', up);
    return () => {
      cancelAnimationFrame(raf); if (dbl) map.doubleClickZoom.enable();
      map.off('click', click); map.off('mousedown', down); map.off('touchstart', down); map.off('mousemove', move); map.off('touchmove', move);
      map.off('mouseup', up); map.off('touchend', up); map.off('mouseout', out); window.removeEventListener('keydown', key); window.removeEventListener('mouseup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, put, undo]);

  const m = measureOf(s), bad = s.kind === 'area' && m.area == null;
  const len = (v: number) => `${fmt(v * LU[lu][1])} ${ar ? LU[lu][2] : LU[lu][3]}`;
  const open = s.kind === 'open', n = s.pts.length;
  const live0 = open && cur && n ? distance(s.pts[n - 1], cur) : null, live = live0 && live0.m >= 0.05 ? live0 : null;

  useEffect(() => { paintShape(map, s, cur); }, [map, s, cur]);
  // the length written on every side
  const tags = useRef<Marker[]>([]);
  useEffect(() => {
    const at: { c: LL; t: string }[] = m.sides.map((v, i) => { const a = s.pts[i], b = s.pts[(i + 1) % n]; return { c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t: len(v) }; });
    if (live && cur) { const a = s.pts[n - 1]; at.push({ c: [(a[0] + cur[0]) / 2, (a[1] + cur[1]) / 2], t: len(live.m) }); }
    at.forEach(({ c, t }, i) => {
      let k = tags.current[i];
      if (!k) { const el = document.createElement('div'); el.className = 'mseg'; el.dir = ar ? 'rtl' : 'ltr'; k = new lib.Marker({ element: el }).setLngLat(c).addTo(map); tags.current[i] = k; }
      k.setLngLat(c); const el = k.getElement(); if (el.textContent !== t) el.textContent = t;
    });
    tags.current.splice(at.length).forEach((k) => k.remove());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, cur, lu, map]);
  useEffect(() => { const t = tags; return () => { t.current.forEach((k) => k.remove()); t.current = []; }; }, []);

  const say = n === 0 ? T('اضغط على أول ركن في الأرض.', 'Click the plot\u2019s first corner.')
    : open ? (n < 3 ? T('اضغط على الركن التالي. لإنهاء خط، اضغط مرتين على آخر نقطة.', 'Click the next corner. To end a line, double-click the last point.')
      : T('اضغط على النقطة الأولى لإغلاق الشكل وحساب المساحة.', 'Click the first point to close the shape and get its area.'))
    : T('اسحب أي نقطة لتصحيح موضعها، وتتغير الأرقام معها.', 'Drag any point to correct it; the figures follow.');
  const unit = (list: typeof LU | typeof AU, v: number, set: (i: number) => void, l: string) => (
    <select value={v} onChange={(e) => set(Number(e.target.value))} aria-label={l}>{list.map((u, i) => <option key={u[0]} value={i}>{ar ? u[2] : u[3]}</option>)}</select>);
  const total = m.length + (live?.m ?? 0);
  return (
    <div className="ppanel mpan" role="dialog" aria-label={T('القياس', 'Measure')}>
      <button className="x" onClick={onClose} aria-label={T('إغلاق القياس', 'Close measuring')}>×</button>
      <h3>{T('القياس', 'Measure')}</h3>
      <p className="note" role="status">{say}</p>
      <div className="mvals">
        {s.kind === 'area' && <div className="big"><span>{T('المساحة', 'Area')}</span><b dir="ltr">{bad ? '–' : fmt(m.area! * AU[au][1])}</b>{unit(AU, au, setAu, T('وحدة المساحة', 'Area unit'))}</div>}
        <div><span>{s.kind === 'area' ? T('المحيط', 'Perimeter') : T('الطول', 'Length')}</span><b dir="ltr">{fmt(total * LU[lu][1])}</b>{unit(LU, lu, setLu, T('وحدة الطول', 'Length unit'))}</div>
        {s.kind !== 'area' && (n === 2 && !live || n === 1 && live) && <div><span>{T('الاتجاه من الشمال', 'Heading')}</span><b dir="ltr">{(live ?? distance(s.pts[0], s.pts[1])).heading.toFixed(1)}°</b><i /></div>}
      </div>
      {bad && <p className="note err" role="alert">{T('أضلاع الشكل متقاطعة، فلا تُحسب مساحته. اسحب النقاط حتى لا تتقاطع.', 'The sides cross, so there is no area. Drag the points until they do not.')}</p>}
      <div className="fact">
        {open && n > 2 && <button className="btn" onClick={close}>{T('إغلاق الشكل', 'Close shape')}</button>}
        {!open && <button className="btn" disabled={bad} onClick={() => onDone(m)}>{s.kind === 'area' ? T('تم: استخدم المساحة', 'Done: use this area') : T('تم', 'Done')}</button>}
        {open && n > 1 && <button className="btn ghost" onClick={() => put({ ...s, kind: 'line' })}>{T('إنهاء كخط', 'End as a line')}</button>}
        {n > 0 && <button className="btn ghost" onClick={undo}>{T('تراجع', 'Undo')}</button>}
        {n > 0 && <button className="btn ghost" onClick={() => { put(EMPTY); setCur(null); }}>{T('قياس جديد', 'Start new')}</button>}
      </div>
      <p className="note pz">{T('قياس تقديري على صورة القمر الصناعي ولا يحسب فروق الارتفاع. المساحة الرسمية في الصك أو الكروكي.', 'An estimate on the satellite image; height differences are ignored. The official area is on the deed or survey sketch.')}</p>
    </div>
  );
}
