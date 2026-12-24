'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import Link from 'next/link';
import { useEffect, useRef } from 'react';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';

// Cover banner: a live 3D satellite view of central Jeddah and the Corniche. It turns slowly for the first seconds,
// then rests, and only while it is on screen: an endless orbit kept the graphics chip busy on every visit.
const TURN_MS = 20000, FRAME_MS = 33;
export default function JeddahHero({ ar, eyebrow, title, sub, stats, note }: { ar: boolean; eyebrow: string; title: string; sub: string; stats: { l: string; v: string }[]; note?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import('maplibre-gl').Map | null = null; let dead = false; let raf = 0; let io: IntersectionObserver | null = null;
    const start = async () => {
      const ml = await import('maplibre-gl');
      if (dead || !box.current) return;
      ml.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      const mobile = window.matchMedia('(max-width: 700px)').matches;
      map = new ml.Map({
        container: box.current, center: [39.155, 21.535], zoom: mobile ? 11.2 : 12, pitch: 55, bearing: -25,
        interactive: false, pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), attributionControl: false, fadeDuration: 400,
        style: { version: 8, sources: {
          sat: { type: 'raster', tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
          roads: { type: 'raster', tiles: [`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
        }, layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#0B140F' } },
          { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': -0.15, 'raster-contrast': 0.1 } },
          { id: 'roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.35 } },
        ] },
      });
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      let seen = true, last = 0, turned = 0;
      io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(box.current);
      const spin = (t: number) => {
        if (!map || turned >= TURN_MS) return;
        raf = requestAnimationFrame(spin);
        if (!seen) { last = 0; return; }
        if (!last) { last = t; return; }
        const dt = t - last; if (dt < FRAME_MS) return;
        last = t; const step = Math.min(dt, 100); turned += step;
        map.setBearing(map.getBearing() + step * 0.0025 * Math.min(1, (TURN_MS - turned) / 3000)); // eases to a stop
      };
      map.once('load', () => { raf = requestAnimationFrame(spin); });
    };
    // it sits in a dropdown: nothing is downloaded until it is opened
    const wait = new IntersectionObserver(([e]) => { if (e.isIntersecting) { wait.disconnect(); start(); } });
    if (box.current) wait.observe(box.current);
    return () => { dead = true; wait.disconnect(); cancelAnimationFrame(raf); io?.disconnect(); map?.remove(); };
  }, []);
  return (
    <section className="hero">
      <div ref={box} className="herobg" aria-hidden="true" />
      <div className="heroshade" />
      <div className="herotxt">
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{sub}</p>
        <div className="herostats">{stats.map((s) => <div key={s.l}><b>{s.v}</b><span>{s.l}</span></div>)}</div>
        {note}
        <div className="herocta">
          <Link className="btn" href="/map">{ar ? 'افتح الخريطة' : 'Open the map'}</Link>
          <Link className="btn ghost" href="/transactions">{ar ? 'ابحث عن صفقات مشابهة' : 'Find comparable deals'}</Link>
        </div>
      </div>
      <span className="herocap">{ar ? 'جدة: الكورنيش ووسط المدينة' : 'Jeddah: Corniche and city centre'} · <bdi dir="ltr">© Esri, Maxar</bdi></span>
    </section>
  );
}
