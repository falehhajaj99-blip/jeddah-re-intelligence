'use client';
import { plotTiles } from '@/lib/plotTiles';
import { useEffect, useRef, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

const TILES = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export type Place = { id: number; name: string; at: [number, number] };

/** Only two things are drawn: the satellite image and the plot lines. No names, prices, roads or colours. */
export default function SatelliteMap({ ar, places }: { ar: boolean; places: Place[] }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<MLMap | null>(null);
  const [lines, setLines] = useState(true);
  const [area, setArea] = useState<{ a: number; k: number } | null>(null);
  useEffect(() => {
    let off = false;
    (async () => {
      const [gl, { Protocol }] = await Promise.all([import('maplibre-gl'), import('pmtiles')]);
      if (off || !box.current) return;
      gl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      gl.addProtocol('pmtiles', new Protocol().tile);
      const m = new gl.Map({
        container: box.current, center: [39.133, 21.605], zoom: 17.6, minZoom: 10, maxZoom: 20.5, attributionControl: { compact: false },
        style: {
          version: 8,
          sources: {
            sat: { type: 'raster', tiles: [TILES], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Vantor, Earthstar Geographics · Outlines © OpenStreetMap, Overture, Microsoft (ODbL)' },
            plots: { type: 'vector', url: plotTiles() },
          },
          layers: [
            { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 0 } },
            { id: 'pf', type: 'fill', source: 'plots', 'source-layer': 'plots', minzoom: 15, paint: { 'fill-color': '#FFFFFF', 'fill-opacity': ['case', ['boolean', ['feature-state', 'on'], false], 0.28, 0] } },
            { id: 'ps', type: 'line', source: 'plots', 'source-layer': 'plots', minzoom: 15, paint: { 'line-color': '#000000', 'line-opacity': 0.35, 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.8, 18, 2.6, 20, 4.5] } },
            { id: 'pl', type: 'line', source: 'plots', 'source-layer': 'plots', minzoom: 15, paint: { 'line-color': '#FFFFFF', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.4, 18, 1.3, 20, 2.4] } },
          ],
        },
      });
      m.addControl(new gl.NavigationControl({ showCompass: false }), 'bottom-right');
      let sel: string | number | undefined;
      m.on('click', (e) => {
        const f = m.queryRenderedFeatures(e.point, { layers: ['pf'] })[0];
        if (sel != null) m.setFeatureState({ source: 'plots', sourceLayer: 'plots', id: sel }, { on: false });
        sel = f?.id; if (sel != null) m.setFeatureState({ source: 'plots', sourceLayer: 'plots', id: sel }, { on: true });
        setArea(f ? { a: Number(f.properties.a), k: Number(f.properties.k) } : null);
      });
      map.current = m;
      if (process.env.NODE_ENV !== 'production') (window as unknown as { __smap: MLMap }).__smap = m;
    })();
    return () => { off = true; map.current?.remove(); map.current = null; };
  }, []);
  const toggle = () => { const v = !lines; setLines(v); for (const id of ['pf', 'ps', 'pl']) map.current?.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'); };
  return (
    <>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', minHeight: 36 }}>
        {places.length > 0 && (
          <select aria-label={ar ? 'اختر الحي' : 'Choose a district'} defaultValue="" style={{ font: 'inherit', padding: '9px 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--card)', color: 'var(--ink)', maxWidth: 220 }}
            onChange={(e) => { const p = places.find((x) => x.id === Number(e.target.value)); if (p) map.current?.jumpTo({ center: p.at, zoom: 16.5 }); }}>
            <option value="" disabled>{ar ? 'اختر الحي' : 'Choose a district'}</option>
            {places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <button className="btn" aria-pressed={lines} onClick={toggle}>{lines ? (ar ? 'إخفاء حدود القطع' : 'Hide plot lines') : (ar ? 'إظهار حدود القطع' : 'Show plot lines')}</button>
        <span className="sub">{area == null
          ? (ar ? 'قرّب الصورة ثم اضغط على قطعة لمعرفة مساحتها التقديرية' : 'Zoom in, then tap a plot for its estimated area')
          : `${area.k === 1 ? (ar ? 'قطعة مبنية' : 'Built plot') : area.k === 2 ? (ar ? 'قطعة مقدّرة من قياس القطع المجاورة' : 'Plot estimated from its neighbours\u2019 size') : (ar ? 'مساحة غير مقسّمة، قد تضم أكثر من قطعة' : 'Undivided area, may hold several plots')} · ${ar ? 'مساحة تقديرية' : 'estimated'} ${area.a.toLocaleString('en-US')} ${ar ? 'م²' : 'm²'}`}</span>
      </div>
      <div ref={box} dir="ltr" style={{ height: 'min(78vh, 100dvh - 200px, 900px)', minHeight: 380, borderRadius: 12, overflow: 'hidden', background: '#2b2b28' }} />
    </>
  );
}
