'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { Map as MLMap, MapMouseEvent, GeoJSONSource } from 'maplibre-gl';

export type DistrictProps = {
  id: number; ar: string; en: string; deals: number | null; val: number | null; med: number | null; med_prev: number | null;
  mom: number | null; dpq: number | null; act: number | null; score: number | null;
};
type Geom = { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] };
export type DistrictFC = { type: 'FeatureCollection'; features: { type: 'Feature'; id: number; geometry: Geom; properties: DistrictProps }[] };

type Metric = 'med' | 'mom' | 'dpq' | 'act' | 'score';
type Base = 'sat' | 'satl' | 'light';
const SEQ = ['#FFF1A8', '#FDC35A', '#F5863A', '#D9452B', '#8E1B2E'];
const DIV = ['#C0392B', '#F08A5D', '#F2EFE6', '#5FB3A8', '#0B6E6E'];
const DIV_BREAKS = [-0.1, -0.03, 0.03, 0.1];

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const SUPA = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const n0 = (v: number | null | undefined) => (v == null ? '–' : Math.round(v).toLocaleString('en-US'));
const pc = (v: number | null | undefined) => (v == null ? '–' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%`);
const mn = (v: number | null | undefined) => (v == null ? '–' : `${(v / 1e6).toLocaleString('en-US', { maximumFractionDigits: 0 })}m`);

function bbox(g: Geom): [number, number, number, number] {
  let a = 180, b = 90, c = -180, d = -90;
  const walk = (x: unknown): void => {
    if (Array.isArray(x) && typeof x[0] === 'number') { const [lo, la] = x as number[]; a = Math.min(a, lo); b = Math.min(b, la); c = Math.max(c, lo); d = Math.max(d, la); }
    else if (Array.isArray(x)) x.forEach(walk);
  };
  walk(g.coordinates);
  return [a, b, c, d];
}

function quantileBreaks(vals: number[]): number[] {
  const s = [...vals].sort((x, y) => x - y);
  if (!s.length) return [1, 2, 3, 4];
  const b = [0.2, 0.4, 0.6, 0.8].map((p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]);
  // step expressions need strictly ascending stops
  for (let i = 1; i < b.length; i++) if (b[i] <= b[i - 1]) b[i] = b[i - 1] + 1e-6;
  return b;
}

export default function MapClient({ fc, ar, cur: P, prev: PP }: { fc: DistrictFC; ar: boolean; cur: string; prev: string }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const hoverId = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [metric, setMetric] = useState<Metric>('med');
  const [base, setBase] = useState<Base>('satl');
  const [opacity, setOpacity] = useState(0.6);
  const [threeD, setThreeD] = useState(false);
  const [bld, setBld] = useState(true);
  const [deals, setDeals] = useState<{ ref: string; deal_date: string; property_class: string; area_m2: number; price_sar: number; price_per_m2: number | null; is_valid_for_pricing: boolean }[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; p: DistrictProps } | null>(null);
  const [query, setQuery] = useState('');
  const [sheet, setSheet] = useState(false);
  const [layers, setLayers] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [trend, setTrend] = useState<{ yr: number; deals: number; median_ppsm: number }[] | null>(null);

  const params = useSearchParams();
  const byId = useMemo(() => new Map(fc.features.map((f) => [f.id, f])), [fc]);
  const name = (p: DistrictProps) => (ar ? p.ar : p.en);

  const M: { k: Metric; l: string; div: boolean; fmt: (p: DistrictProps) => string }[] = [
    { k: 'med', l: ar ? 'الوسيط ر.س/م²' : 'Median SAR/m²', div: false, fmt: (p) => n0(p.med) },
    { k: 'mom', l: ar ? 'تغير السعر' : 'Price change', div: true, fmt: (p) => pc(p.mom) },
    { k: 'dpq', l: ar ? 'السيولة' : 'Liquidity', div: false, fmt: (p) => (p.dpq == null ? '–' : `${p.dpq} ${ar ? 'صفقة/ربع' : 'deals/qtr'}`) },
    { k: 'act', l: ar ? 'تغير النشاط' : 'Activity change', div: true, fmt: (p) => pc(p.act) },
    { k: 'score', l: ar ? 'درجة الفرصة' : 'Opportunity score', div: false, fmt: (p) => (p.score == null ? '–' : String(p.score)) },
  ];
  const cur = M.find((m) => m.k === metric)!;

  const breaks = useMemo(() => {
    if (cur.div) return DIV_BREAKS;
    return quantileBreaks(fc.features.map((f) => f.properties[metric]).filter((v): v is number => v != null));
  }, [fc, metric, cur.div]);
  const ramp = cur.div ? DIV : SEQ;

  // colour expression for the current metric
  const colorExpr = useMemo(() => ['case', ['==', ['get', metric], null], '#8A94A3',
    ['step', ['get', metric], ramp[0], breaks[0], ramp[1], breaks[1], ramp[2], breaks[2], ramp[3], breaks[3], ramp[4]]] as unknown, [metric, breaks, ramp]);

  // create the map once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const maplibregl = await import('maplibre-gl');
      maplibregl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      if (cancelled || !box.current) return;
      const all = fc.features.map((f) => bbox(f.geometry));
      const b: [number, number, number, number] = [Math.min(...all.map((x) => x[0])), Math.min(...all.map((x) => x[1])), Math.max(...all.map((x) => x[2])), Math.max(...all.map((x) => x[3]))];
      const map = new maplibregl.Map({
        container: box.current,
        bounds: b, fitBoundsOptions: { padding: 30 },
        attributionControl: { compact: true },
        style: {
          version: 8,
          glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
          sources: {
            omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors' },
            pins: { type: 'geojson', data: { type: 'FeatureCollection', features: fc.features.filter((f) => f.properties.med != null).map((f) => { const b = bbox(f.geometry); return { type: 'Feature', properties: { med: f.properties.med, deals: f.properties.deals ?? 0 }, geometry: { type: 'Point', coordinates: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] } }; }) } as GeoJSON.FeatureCollection },
            sat: { type: 'raster', tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
            lbl: { type: 'raster', tiles: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
            roads: { type: 'raster', tiles: [`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
            light: { type: 'raster', tiles: ['https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png', 'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors © CARTO' },
            d: { type: 'geojson', data: fc as unknown as GeoJSON.FeatureCollection, promoteId: 'id' },
          },
          layers: [
            { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': 0.1, 'raster-contrast': 0.08 } },
            { id: 'light', type: 'raster', source: 'light', layout: { visibility: 'none' } },
            { id: 'fill', type: 'fill', source: 'd', paint: { 'fill-color': '#8A94A3', 'fill-opacity': 0.6 } },
            { id: 'ext', type: 'fill-extrusion', source: 'd', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': '#8A94A3', 'fill-extrusion-opacity': 0.85, 'fill-extrusion-height': ['*', ['coalesce', ['get', 'deals'], 0], 6] } },
            { id: 'line', type: 'line', source: 'd', paint: { 'line-color': '#FFFFFF', 'line-opacity': 0.55, 'line-width': 0.8 } },
            { id: 'roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.7 } },
            // real building footprints and heights from OpenStreetMap, extruded in 3D from zoom 14
            { id: 'bld', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-extrusion-color': '#EFE9DC', 'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.6, 0.88], 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] } },
            { id: 'lbl', type: 'raster', source: 'lbl' },
            { id: 'pins', type: 'symbol', source: 'pins', minzoom: 11.5, layout: { 'text-field': ['concat', ['number-format', ['get', 'med'], { locale: 'en-US' }], ' SAR/m²'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': false, 'text-padding': 6 }, paint: { 'text-color': '#0E1A2B', 'text-halo-color': '#FFD34E', 'text-halo-width': 6, 'text-halo-blur': 0.5 } },
            { id: 'hl', type: 'line', source: 'd', paint: {
              'line-color': ['case', ['boolean', ['feature-state', 'sel'], false], '#FFD34E', '#FFFFFF'],
              'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3.5, ['boolean', ['feature-state', 'hover'], false], 2.5, 0],
            } },
          ],
        },
      });
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
      map.touchZoomRotate.disableRotation();
      map.on('mousemove', 'fill', (e: MapMouseEvent & { features?: { id?: string | number; properties: unknown }[] }) => onMove(e));
      map.on('mousemove', 'ext', (e: MapMouseEvent & { features?: { id?: string | number; properties: unknown }[] }) => onMove(e));
      const leave = () => { if (hoverId.current != null) map.setFeatureState({ source: 'd', id: hoverId.current }, { hover: false }); hoverId.current = null; setTip(null); map.getCanvas().style.cursor = ''; };
      map.on('mouseleave', 'fill', leave); map.on('mouseleave', 'ext', leave);
      const click = (e: MapMouseEvent & { features?: { id?: string | number }[] }) => { const id = Number(e.features?.[0]?.id); if (id) setSel(id); };
      map.on('click', 'fill', click); map.on('click', 'ext', click);
      function onMove(e: MapMouseEvent & { features?: { id?: string | number; properties: unknown }[] }) {
        const f = e.features?.[0]; if (!f) return;
        const id = Number(f.id);
        if (hoverId.current !== id) {
          if (hoverId.current != null) map.setFeatureState({ source: 'd', id: hoverId.current }, { hover: false });
          hoverId.current = id; map.setFeatureState({ source: 'd', id }, { hover: true });
        }
        map.getCanvas().style.cursor = 'pointer';
        const p = byId.get(id)?.properties; if (p) setTip({ x: e.point.x, y: e.point.y, p });
      }
      map.on('load', () => { if (!cancelled) setReady(true); });
      mapRef.current = map;
    })();
    return () => { cancelled = true; mapRef.current?.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // phone / tablet / desktop
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 899px)');
    const f = () => { setMobile(mq.matches); if (!mq.matches) setSheet(true); };
    f(); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f);
  }, []);
  useEffect(() => { mapRef.current?.resize(); }, [mobile]);
  useEffect(() => { if (sel != null) setSheet(true); }, [sel]);

  // follow ?d= in the address (deep links, quick search)
  useEffect(() => { const d = Number(params.get('d')); if (d && byId.has(d)) setSel(d); }, [params, byId]);

  // restyle on control changes
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    map.setPaintProperty('fill', 'fill-color', colorExpr as never);
    map.setPaintProperty('ext', 'fill-extrusion-color', colorExpr as never);
    map.setPaintProperty('fill', 'fill-opacity', opacity);
    map.setLayoutProperty('fill', 'visibility', threeD ? 'none' : 'visible');
    map.setLayoutProperty('ext', 'visibility', threeD ? 'visible' : 'none');
    map.setLayoutProperty('sat', 'visibility', base === 'light' ? 'none' : 'visible');
    map.setLayoutProperty('light', 'visibility', base === 'light' ? 'visible' : 'none');
    map.setLayoutProperty('lbl', 'visibility', base === 'satl' ? 'visible' : 'none');
    map.setLayoutProperty('roads', 'visibility', base === 'satl' ? 'visible' : 'none');
    map.setPaintProperty('line', 'line-color', base === 'light' ? '#13202F' : '#FFFFFF');
    if (map.getLayer('bld')) map.setLayoutProperty('bld', 'visibility', bld ? 'visible' : 'none');
  }, [ready, colorExpr, opacity, threeD, base, bld]);

  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    map.easeTo({ pitch: threeD ? 55 : 0, bearing: threeD ? -20 : 0, duration: 800 });
  }, [threeD, ready]);

  // selection: highlight, fly, URL, trend
  const prevSel = useRef<number | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (map && ready) {
      if (prevSel.current != null) map.setFeatureState({ source: 'd', id: prevSel.current }, { sel: false });
      if (sel != null) {
        map.setFeatureState({ source: 'd', id: sel }, { sel: true });
        const h = map.getContainer().clientHeight;
        const pad = window.matchMedia('(max-width: 899px)').matches
          ? { top: 120, bottom: Math.round(h * 0.5) + 20, left: 30, right: 30 }
          : ar ? { top: 130, bottom: 60, left: 420, right: 60 } : { top: 130, bottom: 60, left: 60, right: 420 };
        const f = byId.get(sel); if (f) map.fitBounds(bbox(f.geometry), { padding: pad, maxZoom: 14.5, duration: 900 });
      }
      prevSel.current = sel;
    }
    const url = new URL(window.location.href);
    if (String(sel ?? '') !== (url.searchParams.get('d') ?? '')) {
      if (sel) url.searchParams.set('d', String(sel)); else url.searchParams.delete('d');
      window.history.replaceState(null, '', url);
    }
    setTrend(null); setDeals(null);
    if (sel && SUPA && KEY) {
      fetch(`${SUPA}/rest/v1/deeds?select=ref,deal_date,property_class,area_m2,price_sar,price_per_m2,is_valid_for_pricing&district_id=eq.${sel}&order=deal_date.desc,ref.desc&limit=15`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } })
        .then((r) => (r.ok ? r.json() : [])).then(setDeals).catch(() => setDeals([]));
      fetch(`${SUPA}/rest/v1/district_year_stats?select=yr,deals,median_ppsm&district_id=eq.${sel}&order=yr`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } })
        .then((r) => (r.ok ? r.json() : [])).then(setTrend).catch(() => setTrend([]));
    }
  }, [sel, ready, byId]);

  const s = sel != null ? byId.get(sel)?.properties : undefined;
  const matches = query.trim()
    ? fc.features.filter((f) => f.properties.ar.includes(query.trim()) || f.properties.en.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8)
    : [];
  const top = [...fc.features].filter((f) => f.properties[metric] != null)
    .sort((a, b) => (b.properties[metric] as number) - (a.properties[metric] as number)).slice(0, 10);
  const maxMed = Math.max(1, ...(trend ?? []).map((t) => t.median_ppsm || 0));

  const close = () => { setSel(null); if (mobile) setSheet(false); };
  const baseOpts: [Base, string][] = [['satl', ar ? 'قمر صناعي + أسماء' : 'Satellite + labels'], ['sat', ar ? 'قمر صناعي' : 'Satellite'], ['light', ar ? 'خريطة فاتحة' : 'Light map']];

  return (
    <div className={`mapstage${sheet ? ' open' : ''}`}>
      <div ref={box} className="mapbox" dir="ltr" />

      {/* top controls */}
      <div className="mtop">
        <div className="mrow">
          <div className="msearch">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={ar ? 'ابحث عن حي' : 'Search a district'} aria-label={ar ? 'بحث' : 'Search'} />
            {query && <button className="mclear" onClick={() => setQuery('')} aria-label={ar ? 'مسح' : 'Clear'}>×</button>}
            {matches.length > 0 && (
              <ul className="suggest">
                {matches.map((f) => (
                  <li key={f.id}><button onClick={() => { setSel(f.id); setQuery(''); }}>
                    <span>{name(f.properties)}</span><span className="num">{cur.fmt(f.properties)}</span>
                  </button></li>
                ))}
              </ul>
            )}
          </div>
          <button className={`mbtn${layers ? ' on' : ''}`} onClick={() => setLayers((v) => !v)} aria-expanded={layers} aria-label={ar ? 'الطبقات' : 'Layers'} title={ar ? 'الطبقات' : 'Layers'}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></svg>
          </button>
          {mobile && !sheet && (
            <button className="mbtn" onClick={() => setSheet(true)} aria-label={ar ? 'القائمة' : 'List'} title={ar ? 'الأعلى' : 'Top districts'}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
            </button>
          )}
        </div>
        <div className="mchips" role="group" aria-label={ar ? 'المؤشر' : 'Metric'}>
          {M.map((m) => <button key={m.k} aria-pressed={metric === m.k} onClick={() => setMetric(m.k)}>{m.l}</button>)}
        </div>
        {layers && (
          <div className="mlayers">
            <div className="mlh">{ar ? 'الخريطة الأساسية' : 'Base map'}</div>
            <div className="mbase">
              {baseOpts.map(([k, l]) => (
                <button key={k} aria-pressed={base === k} onClick={() => setBase(k)}>
                  <span className={`sw sw-${k}`} />{l}
                </button>
              ))}
            </div>
            <label className="opt">{ar ? 'شفافية الألوان' : 'Colour opacity'} <span className="num">{Math.round(opacity * 100)}%</span>
              <input type="range" min={0.15} max={0.9} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
            </label>
            <label className="opt chk"><input type="checkbox" checked={bld} onChange={(e) => setBld(e.target.checked)} />{ar ? 'مباني ثلاثية الأبعاد (قرّب لتظهر)' : '3D buildings (zoom in to see)'}</label>
            <label className="opt chk"><input type="checkbox" checked={threeD} onChange={(e) => setThreeD(e.target.checked)} />{ar ? `عرض ثلاثي الأبعاد (الارتفاع = صفقات ${P})` : `3D view (height = deals, ${P})`}</label>
          </div>
        )}
      </div>

      {/* legend */}
      <div className="mlegend">
        <div className="lt">{cur.l}<span>{cur.div ? (ar ? `${P} مقابل ${PP}` : `${P} vs ${PP}`) : P}</span></div>
        <div className="lbar" dir="ltr">{ramp.map((c) => <i key={c} style={{ background: c }} />)}</div>
        <div className="lticks" dir="ltr">{breaks.map((b, i) => <span key={i} style={{ left: `${(i + 1) * 20}%` }}>{cur.div ? pc(b) : n0(b)}</span>)}</div>
        <div className="lnone"><i />{ar ? 'لا صفقات كافية' : 'Not enough deals'}</div>
      </div>

      {tip && !mobile && (
        <div className="maptip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
          <b>{name(tip.p)}</b>
          <span>{cur.l}: <span className="num">{cur.fmt(tip.p)}</span></span>
          <span className="muted">{ar ? `صفقات ${P}` : `Deals, ${P}`}: {n0(tip.p.deals)}</span>
        </div>
      )}
      {!ready && <div className="maploading"><span className="spin" />{ar ? 'جارٍ تحميل صور الأقمار الصناعية…' : 'Loading satellite imagery…'}</div>}

      {/* side panel (desktop) / bottom sheet (phone) */}
      {sheet && (
        <aside className="mpanel" aria-label={ar ? 'تفاصيل' : 'Details'}>
          <div className="grab" onClick={() => mobile && close()} />
          {s ? (
            <>
              <div className="mph">
                <div>
                  <div className="eyebrow">{ar ? 'الحي المحدد' : 'Selected district'}</div>
                  <h2>{name(s)}</h2>
                </div>
                <button className="x" onClick={close} aria-label={ar ? 'إغلاق' : 'Close'}>×</button>
              </div>
              <div className="kgrid">
                <div className="k"><div className="l">{ar ? `الوسيط، ${P}` : `Median, ${P}`}</div><div className="v">{n0(s.med)}</div><div className="u">{ar ? 'ر.س/م²' : 'SAR/m²'}</div></div>
                <div className="k"><div className="l">{ar ? `مقابل ${PP}` : `vs ${PP}`}</div><div className={`v ${(s.mom ?? 0) >= 0 ? 'pos' : 'neg'}`}><bdi dir="ltr">{pc(s.mom)}</bdi></div></div>
                <div className="k"><div className="l">{ar ? `الصفقات، ${P}` : `Deals, ${P}`}</div><div className="v">{n0(s.deals)}</div></div>
                <div className="k"><div className="l">{ar ? `القيمة، ${P}` : `Value, ${P}`}</div><div className="v">{mn(s.val)}</div><div className="u">{ar ? 'ر.س' : 'SAR'}</div></div>
                <div className="k"><div className="l">{ar ? 'تغير النشاط' : 'Activity'}</div><div className={`v ${(s.act ?? 0) >= 0 ? 'pos' : 'neg'}`}><bdi dir="ltr">{pc(s.act)}</bdi></div></div>
                <div className="k"><div className="l">{ar ? 'درجة الفرصة' : 'Score'}</div><div className="v">{s.score ?? '–'}</div><div className="u">/ 100</div></div>
              </div>
              <div>
                <div className="eyebrow" style={{ marginBottom: 6 }}>{ar ? 'الوسيط السنوي ر.س/م²' : 'Median by year, SAR/m²'}</div>
                {trend == null ? <div className="skel" style={{ height: 96 }} /> : trend.length === 0 ? <p className="note">{ar ? 'لا صفقات مسجلة.' : 'No recorded deals.'}</p> : (
                  <div className="ybars" dir="ltr">
                    {trend.map((t) => (
                      <div key={t.yr} className="yb" title={`${t.yr}: ${n0(t.median_ppsm)} SAR/m² · ${t.deals} ${ar ? 'صفقة' : 'deals'}`}>
                        <span className="yv">{n0(t.median_ppsm)}</span>
                        <span className="ybar" style={{ height: `${Math.max(4, (t.median_ppsm / maxMed) * 64)}px` }} />
                        <span className="yl">{t.yr}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <div className="eyebrow" style={{ marginBottom: 6 }}>{ar ? 'أحدث الصفقات في الحي' : 'Latest deals in this district'}</div>
                {deals == null ? <div className="skel" style={{ height: 120 }} /> : deals.length === 0 ? <p className="note">{ar ? 'لا صفقات مسجلة.' : 'No recorded deals.'}</p> : (
                  <div className="dlist">
                    {deals.map((d) => (
                      <Link key={d.ref} href={`/transactions?district=${s.id}&ref=${d.ref}&from=2021-01-01`} className={d.is_valid_for_pricing ? '' : 'flag'}>
                        <span className="dd"><bdi dir="ltr">{d.deal_date}</bdi> · {d.property_class === 'residential' ? (ar ? 'سكني' : 'Residential') : d.property_class === 'commercial' ? (ar ? 'تجاري' : 'Commercial') : d.property_class === 'agricultural' ? (ar ? 'زراعي' : 'Agricultural') : (ar ? 'أخرى' : 'Other')} · {n0(d.area_m2)} {ar ? 'م²' : 'm²'}</span>
                        <span className="dp"><b>{(d.price_sar / 1e6).toFixed(2)}</b> {ar ? 'مليون ر.س' : 'SAR m'} · {n0(d.price_per_m2 ?? (d.area_m2 > 0 ? d.price_sar / d.area_m2 : null))} {ar ? 'ر.س/م²' : 'SAR/m²'}</span>
                      </Link>
                    ))}
                  </div>
                )}
                <p className="note">{ar ? 'ملفات وزارة العدل لا تتضمن موقع القطعة، لذلك تظهر الصفقات على مستوى الحي.' : 'Ministry files carry no plot location, so deals are shown at district level.'}</p>
              </div>
              <div className="mact">
                <Link className="btn" href={`/transactions?district=${s.id}`}>{ar ? 'الصفقات المقارنة' : 'Comparables'}</Link>
                <Link className="btn ghost" href={`/opportunities?d=${s.id}`}>{ar ? 'تفاصيل الدرجة' : 'Score detail'}</Link>
                {s.med != null && <Link className="btn ghost" href={`/feasibility?land=${s.med}&d=${s.id}`}>{ar ? 'دراسة جدوى' : 'Feasibility'}</Link>}
              </div>
              <p className="note">{s.score == null
                ? (ar ? 'الحي خارج أعلى 60 حياً قيمة، لذا لا تُحسب له درجة.' : 'Outside the top 60 districts by value, so no score is computed.')
                : (ar ? 'الدرجة تستخدم 3 من 7 أبعاد (الزخم، السيولة، النشاط). الثقة متوسطة.' : 'Score uses 3 of 7 dimensions (momentum, liquidity, activity). Confidence medium.')}</p>
            </>
          ) : (
            <>
              <div className="mph">
                <div>
                  <div className="eyebrow">{ar ? 'الأعلى حسب' : 'Top by'}</div>
                  <h2>{cur.l}</h2>
                </div>
                {mobile && <button className="x" onClick={() => setSheet(false)} aria-label={ar ? 'إغلاق' : 'Close'}>×</button>}
              </div>
              <ol className="toplist">
                {top.map((f, i) => (
                  <li key={f.id}><button onClick={() => setSel(f.id)}>
                    <span className="rk">{i + 1}</span><span className="nm">{name(f.properties)}</span><span className="num">{cur.fmt(f.properties)}</span>
                  </button></li>
                ))}
              </ol>
              <p className="note">{ar ? 'اضغط على أي حي في الخريطة أو القائمة لعرض أدلته.' : 'Tap any district on the map or in this list to see its evidence.'}</p>
            </>
          )}
          <p className="note msrc">{ar
            ? 'المصادر: صفقات وزارة العدل (أ)؛ حدود الأحياء من بيانات العنوان الوطني (ج)؛ الصور من Esri.'
            : 'Sources: MoJ deeds (A); district boundaries from National Address data (C); imagery by Esri.'}</p>
        </aside>
      )}
    </div>
  );
}
