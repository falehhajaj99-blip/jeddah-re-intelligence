'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Hud, Way } from './engine/index.js';
import type { FlyDistrict } from './FalconClient';

const inRing = (x: number, y: number, r: [number, number][]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const WINDS: [string, string][] = [['الشمال', 'north'], ['الشمال الشرقي', 'north-east'], ['الشرق', 'east'], ['الجنوب الشرقي', 'south-east'], ['الجنوب', 'south'], ['الجنوب الغربي', 'south-west'], ['الغرب', 'west'], ['الشمال الغربي', 'north-west']];
type Streets = { on: Way | null; near: Way | null };
const names = (s: Streets) => `${s.on?.name ?? ''}|${s.near?.name ?? ''}`;

/** Where the falcon is now: the district, the street below, and the nearest main road when the street below is a small one. */
export default function Where({ hud, ds, ar, still = false }: { hud: Hud; ds: FlyDistrict[]; ar: boolean; still?: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const boxes = useMemo(() => ds.map((d) => { const p = d.rings.flat(), x = p.map((q) => q[0]), y = p.map((q) => q[1]); return { d, b: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] }; }), [ds]);
  const lng = Math.round(hud.lng * 1e4) / 1e4, lat = Math.round(hud.lat * 1e4) / 1e4; // about 10 m
  const d = useMemo(() => boxes.find(({ d, b }) => lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3] && d.rings.some((r) => inRing(lng, lat, r)))?.d ?? null, [boxes, lng, lat]);

  // outside every district: west of the coast line is the sea
  const [coast, setCoast] = useState<number[][] | null>(null), out = !d;
  useEffect(() => { if (out && !coast) import('@/lib/coast.json').then((m) => setCoast(m.default as number[][])).catch(() => {}); }, [out, coast]);
  const sea = useMemo(() => { if (!out || !coast) return false; let w = Infinity; for (const l of coast) for (let i = 0; i < l.length; i += 2) if (Math.abs(l[i + 1] / 1e5 - lat) < 0.006) w = Math.min(w, l[i] / 1e5); return lng < w; }, [out, coast, lng, lat]);

  // a street stays written for a moment, so that crossing a junction does not make the words jump
  const [s, setS] = useState<Streets>({ on: hud.on, near: hud.near }), since = useRef(0);
  useEffect(() => { const n = { on: hud.on, near: hud.near }, now = performance.now(); if (names(n) !== names(s)) { if (now - since.current < 1400) return; since.current = now; setS(n); } else if (n.near && s.near && Math.abs(n.near.m - s.near.m) >= 50) setS(n); }, [hud, s]);

  const place = d ? (ar ? (/^حي\s/.test(d.ar) ? d.ar : `حي ${d.ar}`) : d.en) : sea ? T('فوق البحر الأحمر', 'Over the Red Sea') : T('خارج حدود الأحياء', 'Outside the districts');
  const wind = WINDS[Math.round(hud.head / 45) % 8], dot = (w: Way) => (w.trade ? <i title={T('محور تجاري', 'Commercial axis')} /> : null);
  const near = s.near && (s.near.m < 1000 ? `${s.near.m} ${T('م', 'm')}` : '');
  return (
    <div className="fwhere">
      <b key={place} className="new">{place}</b>
      {(s.on || s.near) && <span key={names(s)} className="st new">
        {s.on && <>{dot(s.on)}{T(`فوق ${s.on.name}`, `Over ${s.on.name}`)}</>}
        {s.near && <>{s.on ? T('، قرب ', ', near ') : <>{dot(s.near)}{T('أقرب طريق: ', 'Nearest road: ')}</>}{s.near.name}{!s.on && near ? ` · ${near}` : ''}</>}
      </span>}
      {!still && <span className="sp">{T(`باتجاه ${wind[0]}`, `Heading ${wind[1]}`)} · {hud.kmh} {T('كم/س', 'km/h')} · {T(`ارتفاع ${hud.alt} م`, `${hud.alt} m up`)}</span>}
    </div>
  );
}
