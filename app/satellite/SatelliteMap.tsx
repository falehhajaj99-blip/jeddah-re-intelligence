'use client';
import { useEffect, useRef, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

const TILES = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

/** Only two things are drawn: the satellite image and the plot lines. No names, prices, roads or colours. */
export default function SatelliteMap({ ar }: { ar: boolean }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<MLMap | null>(null);
  const [lines, setLines] = useState(true);
  const [area, setArea] = useState<{ a: number; built: boolean } | null>(null);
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
            plots: { type: 'vector', url: `pmtiles://${location.origin}/geo/jeddah-plots.pmtiles` },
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
        setArea(f ? { a: Number(f.properties.a), built: f.properties.k === 1 } : null);
      });
      map.current = m;
      if (process.env.NODE_ENV !== 'production') (window as unknown as { __smap: MLMap }).__smap = m;
    })();
    return () => { off = true; map.current?.remove(); map.current = null; };
  }, []);
  const toggle = () => { const v = !lines; setLines(v); for (const id of ['pf', 'ps', 'pl']) map.current?.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'); };
  return (
    <>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', minHeight: 36 }}>
        <button className="btn" aria-pressed={lines} onClick={toggle}>{lines ? (ar ? 'إخفاء حدود القطع' : 'Hide plot lines') : (ar ? 'إظهار حدود القطع' : 'Show plot lines')}</button>
        <span className="sub">{area == null
          ? (ar ? 'قرّب الصورة ثم اضغط على قطعة لمعرفة مساحتها التقديرية' : 'Zoom in, then tap a plot for its estimated area')
          : `${area.built ? (ar ? 'قطعة مبنية' : 'Built plot') : (ar ? 'مساحة غير مقسّمة، قد تضم أكثر من قطعة' : 'Undivided area, may hold several plots')} · ${ar ? 'مساحة تقديرية' : 'estimated'} ${area.a.toLocaleString('en-US')} ${ar ? 'م²' : 'm²'}`}</span>
      </div>
      <div ref={box} dir="ltr" style={{ height: 'min(78vh, 900px)', minHeight: 420, borderRadius: 12, overflow: 'hidden', background: '#2b2b28' }} />
    </>
  );
}
