'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import Link from 'next/link';
import { useEffect, useRef } from 'react';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';

// Cover banner: a live, slowly orbiting 3D satellite view of central Jeddah and the Corniche.
export default function JeddahHero({ ar, eyebrow, title, sub, stats, note }: { ar: boolean; eyebrow: string; title: string; sub: string; stats: { l: string; v: string }[]; note?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import('maplibre-gl').Map | null = null; let dead = false; let raf = 0;
    (async () => {
      const ml = await import('maplibre-gl');
      if (dead || !box.current) return;
      ml.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      const mobile = window.matchMedia('(max-width: 700px)').matches;
      map = new ml.Map({
        container: box.current, center: [39.155, 21.535], zoom: mobile ? 11.2 : 12, pitch: 55, bearing: -25,
        interactive: false, attributionControl: false, fadeDuration: 400,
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
      let last = performance.now();
      const spin = (t: number) => { if (!map) return; const dt = t - last; last = t; map.setBearing(map.getBearing() + dt * 0.0025); raf = requestAnimationFrame(spin); };
      map.once('load', () => { raf = requestAnimationFrame(spin); });
    })();
    return () => { dead = true; cancelAnimationFrame(raf); map?.remove(); };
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
