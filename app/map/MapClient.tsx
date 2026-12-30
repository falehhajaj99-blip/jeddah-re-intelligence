'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Src from '@/components/Src';
import PlotPanel, { type PlotPick } from './PlotPanel';
import { useOffers, OfferForm, OfferCard, areaDoubt, factsLine, locKind, offerPpm } from './Offers';
import { rulesLine } from './OfferRules';
import { drawArea, drawTag, tagLevels, TAG_RATIO, TAG_TIP_GAP, type TagLevels } from './tags';
import { streetLayers, STREET_IDS } from './street';
import OfferFilters, { NO_FILTER, matchesFilter, projectMatches, type OfferFilter } from './OfferFilters';
import { useProjects, ProjectCard } from './Projects';
import { findDistricts } from '@/lib/districtName';
import LandPrices, { useLand } from '@/components/LandPrices';
import Measure, { EMPTY, measureOf, paintShape, type Measured } from './Measure';
import { plotTiles } from '@/lib/plotTiles';
import { atlasAt, atlasTiles } from '@/lib/atlas';
import { ATLAS_AREA, ATLAS_STRIP, atlasText, type AtlasHit } from '@/lib/atlasZones';
import { corners, type LL } from '@/lib/measure';
import { nameOnlyHints, type ZoneKey } from '@/lib/zoning';
import type { Map as MLMap, MapMouseEvent, Marker } from 'maplibre-gl';

export type DistrictProps = {
  id: number; ar: string; en: string; deals: number | null; val: number | null; med: number | null; med_prev: number | null;
  mom: number | null; dpq: number | null; act: number | null; score: number | null; cx?: number | null; cy?: number | null;
  /** residential and commercial medians on their own; med mixes every class */
  res?: number | null; com?: number | null; res_n?: number; com_n?: number;
};
type Geom = { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] };
export type DistrictFC = { type: 'FeatureCollection'; features: { type: 'Feature'; id: number; geometry: Geom; properties: DistrictProps }[] };
/** one quarter for the sales widget; deals null = quarter not available in the data */
export type QPoint = { q: string; label: string; deals: number | null; med: number | null };
/** share of deal value by property class over the current period */
export type MixRow = { cls: string; value: number; deals: number };

type Metric = 'res' | 'com' | 'mom' | 'dpq' | 'act' | 'score';
type Base = 'sat' | 'satl' | 'light' | 'real';
type View = 'districts' | 'clean';
const SEQ = ['#FFF1A8', '#FDC35A', '#F5863A', '#D9452B', '#8E1B2E'];
const DIV = ['#B5503A', '#E0906E', '#EDE6D6', '#6FBF8A', '#1E8A4C'];
const DIV_BREAKS = [-0.1, -0.03, 0.03, 0.1];
const LIME = '#D4AF61';
const MIXC: Record<string, string> = { residential: '#1E7D46', commercial: '#D39A2C', agricultural: '#8E8E93', other: '#C7C7CC' };

const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services';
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

const clsName = (c: string, ar: boolean) => c === 'residential' ? (ar ? 'سكني' : 'Residential') : c === 'commercial' ? (ar ? 'تجاري' : 'Commercial') : c === 'agricultural' ? (ar ? 'زراعي' : 'Agricultural') : (ar ? 'أخرى' : 'Other');

/** lollipop chart of deals per quarter; missing quarters are shown as gaps, never as zero */
function SalesWidget({ pts, ar }: { pts: QPoint[]; ar: boolean }) {
  const [h, setH] = useState<number | null>(null);
  const max = Math.max(1, ...pts.map((p) => p.deals ?? 0));
  const W = 260, H = 96, step = W / pts.length;
  let li = -1; pts.forEach((p, i) => { if (p.deals != null) li = i; });
  const on = h ?? li;
  const sel = on >= 0 ? pts[on] : undefined;
  return (
    <div className="wcard">
      <div className="wh"><span>{ar ? 'نشاط المبيعات' : 'Sales insights'}</span><small>{ar ? `آخر ${pts.length} أرباع` : `Last ${pts.length} quarters`}</small></div>
      <div className="wbig"><b>{sel?.deals == null ? '–' : n0(sel.deals)}</b> <span>{ar ? 'صفقة' : 'deals'} · {sel?.label}{sel?.med != null ? ` · ${n0(sel.med)} ${ar ? 'ر.س/م²' : 'SAR/m²'}` : ''}</span></div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="lolli" onMouseLeave={() => setH(null)} role="img" aria-label={ar ? 'الصفقات لكل ربع' : 'Deals per quarter'}>
        {pts.map((p, i) => {
          const x = step * i + step / 2;
          const y = p.deals == null ? H : H - (p.deals / max) * (H - 14);
          return (
            <g key={p.q} onMouseEnter={() => setH(i)} onClick={() => setH(i)} style={{ cursor: 'pointer' }}>
              <rect x={x - step / 2} y={0} width={step} height={H + 18} fill="transparent" />
              {p.deals == null ? (
                <text x={x} y={H - 4} textAnchor="middle" className="lgap">{ar ? 'غ.م' : 'n/a'}</text>
              ) : (
                <>
                  <line x1={x} x2={x} y1={H} y2={y} className="lstem" />
                  <circle cx={x} cy={y} r={on === i ? 6 : 4.2} className={on === i ? 'ldot on' : 'ldot'} />
                </>
              )}
              <text x={x} y={H + 14} textAnchor="middle" className="ltick">{p.q.slice(2).replace('-', ' ')}</text>
            </g>
          );
        })}
      </svg>
      <Src k="moj" ar={ar} />
      {pts.some((p) => p.deals == null) && <div className="wnote">{ar ? 'غ.م = ربع غير متاح في البيانات المفتوحة.' : 'n/a = quarter not available in the open data.'}</div>}
    </div>
  );
}

/** semicircle gauge: share of deal value by property class */
function MixWidget({ mix, ar, P }: { mix: MixRow[]; ar: boolean; P: string }) {
  const tot = mix.reduce((s, r) => s + r.value, 0);
  const rows = [...mix].filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const R = 70, cx = 90, cy = 84;
  let a0 = Math.PI;
  const arcs = rows.map((r) => {
    const sweep = (r.value / tot) * Math.PI;
    const a1 = a0 + sweep;
    const p = (a: number) => [cx + R * Math.cos(a), cy + R * Math.sin(a)];
    const [x0, y0] = p(a0), [x1, y1] = p(Math.max(a0, a1 - 0.015));
    const d = `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
    a0 = a1;
    return { r, d };
  });
  const top = rows[0];
  return (
    <div className="wcard">
      <div className="wh"><span>{ar ? 'مزيج السوق' : 'Market mix'}</span><small>{ar ? `حسب القيمة، ${P}` : `By value, ${P}`}</small></div>
      {tot > 0 ? (
        <>
          <svg viewBox="0 0 180 92" className="gauge" role="img" aria-label={ar ? 'حصة القيمة حسب التصنيف' : 'Value share by class'}>
            <path d={`M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy}`} className="gtrack" />
            {arcs.map(({ r, d }) => <path key={r.cls} d={d} stroke={MIXC[r.cls] ?? MIXC.other} className="garc" />)}
            <text x={cx} y={cy - 18} textAnchor="middle" className="gbig">{top ? `${Math.round((top.value / tot) * 100)}%` : ''}</text>
            <text x={cx} y={cy - 2} textAnchor="middle" className="gsub">{top ? clsName(top.cls, ar) : ''}</text>
          </svg>
          <div className="glegend">
            {rows.map((r) => (
              <span key={r.cls}><i style={{ background: MIXC[r.cls] ?? MIXC.other }} />{clsName(r.cls, ar)} <b>{((r.value / tot) * 100).toFixed(1)}%</b></span>
            ))}
          </div>
        </>
      ) : <div className="wnote">{ar ? 'لا بيانات.' : 'No data.'}</div>}
      <Src k="moj" ar={ar} how={ar ? 'مجموع أسعار الصكوك' : 'sum of deed prices'} />
    </div>
  );
}

/** offer tag colours by property type (Saudi palette only); f = text colour on the tag */
const OTYPES: { k: string; c: string; f: string; ar: string; en: string; ars: string; ens: string }[] = [
  { k: 'apartment', c: '#FBF6EA', f: '#14241A', ar: 'شقة', en: 'Apartment', ars: 'شقق', ens: 'Apartments' }, { k: 'land', c: '#D4AF61', f: '#14241A', ar: 'أرض', en: 'Land', ars: 'أراضي', ens: 'Land' },
  { k: 'villa', c: '#1E8A4C', f: '#FFFFFF', ar: 'فيلا', en: 'Villa', ars: 'فلل', ens: 'Villas' }, { k: 'building', c: '#7A4524', f: '#FFFFFF', ar: 'عمارة', en: 'Building', ars: 'عمائر', ens: 'Buildings' },
  { k: 'floor', c: '#A9D8B4', f: '#14241A', ar: 'دور سكني', en: 'Floor', ars: 'دور سكني', ens: 'Floors' }, { k: 'commercial', c: '#C9523A', f: '#FFFFFF', ar: 'تجاري', en: 'Commercial', ars: 'تجاري', ens: 'Commercial' },
  { k: 'other', c: '#5F6A5C', f: '#FFFFFF', ar: 'أخرى', en: 'Other', ars: 'أخرى', ens: 'Other' },
];
const otype = (p: string | null | undefined) => (p && OTYPES.some((t) => t.k === p) ? p : 'other');
const priceShort = (v: number | null, ar: boolean) => (!v ? '' : v >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')}${ar ? ' مليون' : 'M'}` : `${Math.round(v / 1e3)}${ar ? ' ألف' : 'K'}`);
/** the map image name of an ad's tag: tag | type | other ads it speaks for | selected | text */
const tagId = (o: { ptype?: string | null; price_sar: number | null }, ar: boolean, n: number, long: boolean, on = false) => {
  const t = OTYPES.find((x) => x.k === otype(o.ptype))!; const pr = priceShort(o.price_sar, ar); const nm = ar ? t.ar : t.en;
  return ['tag', t.k, n, on ? 1 : 0, pr ? (long ? `${nm} ${pr}` : pr) : nm].join('|');
};
const SHOW_DISTRICT_BADGES = false;
const TAG_ZOOMS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const tagZoom = (z: number) => Math.max(TAG_ZOOMS[0], Math.min(TAG_ZOOMS[TAG_ZOOMS.length - 1], Math.floor(z)));
const TYPE_ZOOM = 14; // from here the tag also names the property type
const OFF_LAYERS = ['offd', 'offdn', 'offt', 'offs'];
const AREA_ZOOMS = [7, 8, 9, 10, 11, 12, 13, 14];
const AD_ZOOM = 13; // further out the map shows average prices by area; from here on, the ads themselves
const FEW = 60; // with this few ads there is room to show each one from any distance
const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y), m = a.length >> 1; return !a.length ? null : a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

export default function MapClient({ fc, ar, cur: P, prev: PP, q8 = [], mix = [], via }: { fc: DistrictFC; ar: boolean; cur: string; prev: string; q8?: QPoint[]; mix?: MixRow[]; via?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const libRef = useRef<typeof import('maplibre-gl') | null>(null);
  // what each area tag stands for, per zoom
  const areas = useRef<{ ids: number[]; lv: TagLevels; ads: boolean } | null>(null);
  const hoverId = useRef<number | null>(null);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false);
  const [metric, setMetric] = useState<Metric>('res');
  const [view, setView] = useState<View>('districts');
  const [base, setBase] = useState<Base>('sat');
  const [opacity, setOpacity] = useState(0.4);
  const [threeD, setThreeD] = useState(false);
  const [bldPick, setBld] = useState<boolean | null>(null); // null: not chosen, so buildings stay off the satellite image
  const [plots, setPlots] = useState(true); // estimated plot lines over the imagery
  const [plotSel, setPlotSel] = useState<{ id: number; area: number; k: number; did: number } | null>(null);
  const [showPins, setShowPins] = useState(true);
  const [tilt, setTilt] = useState(false);
  const [far, setFar] = useState(true); // too far out for 3D buildings
  const [wide, setWide] = useState(true); // so far out that averages are shown, not single ads
  const [orbit, setOrbit] = useState(false);
  const [flt, setFlt] = useState<OfferFilter>(NO_FILTER);
  const levels = useRef<{ g: string[][]; lv: TagLevels } | null>(null);
  const [wid, setWid] = useState(false);
  const [deals, setDeals] = useState<{ ref: string; deal_date: string; property_class: string; area_m2: number; price_sar: number; price_per_m2: number | null; is_valid_for_pricing: boolean }[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [tip, setTip] = useState<DistrictProps | null>(null);
  // the hover label follows the mouse without rendering the whole page again
  const tipEl = useRef<HTMLDivElement>(null), tipAt = useRef({ x: 0, y: 0 });
  const [query, setQuery] = useState('');
  const [sheet, setSheet] = useState(false);
  const [layers, setLayers] = useState(false);
  const [mobile, setMobile] = useState(false);
  // plot check and internal offers
  type Tool = 'none' | 'plot' | 'offer' | 'locate';
  const locRef = useRef<string | null>(null);
  const [tool, setTool] = useState<Tool>('none');
  const toolRef = useRef<Tool>('none');
  useEffect(() => { toolRef.current = tool; const m = mapRef.current; if (!m) return; m.getCanvas().style.cursor = tool === 'none' ? '' : 'crosshair'; if (tool === 'plot' && m.getLayer('rdn')) m.setLayoutProperty('rdn', 'visibility', 'visible'); /* street names load only when a plot is checked */ }, [tool, ready]);
  const [pick, setPick] = useState<(PlotPick & { did: number | null }) | null>(null);
  const [draft, setDraft] = useState<{ lng: number; lat: number; did: number | null; init?: { zone?: ZoneKey; area?: number | null; streetW?: number | null } } | null>(null);
  const [offSel, setOffSel] = useState<string | null>(null);
  const projects = useProjects();
  const [projSel, setProjSel] = useState<number | null>(null);
  const [showOffers, setShowOffers] = useState(false);
  const [distOff, setDistOff0] = useState<number | null>(null);
  const [spot, setSpot] = useState<string[] | null>(null); // several ads on one spot, opened as a list
  const setDistOff = (v: number | null) => { setDistOff0(v); setSpot(null); };
  const off = useOffers();
  const passes = (o: Parameters<typeof offerPpm>[0]) => matchesFilter(o, otype(o.ptype), flt);
  const projShown = useMemo(() => projects.filter((p) => projectMatches(p, flt)), [projects, flt]);
  const offRef = useRef(off); offRef.current = off;
  const offModeRef = useRef(false);
  const pickMarker = useRef<Marker | null>(null);
  const [drawing, setDrawing] = useState(false);
  const drawingRef = useRef(false);
  useEffect(() => { drawingRef.current = drawing; }, [drawing]);
  const [measured, setMeasured] = useState<Measured | null>(null);
  const checkNo = useRef(0); const [noLine, setNoLine] = useState(false); // the tapped spot has no plot outline of its own
  const baseBefore = useRef<Base | null>(null); // the plain map to return to after measuring on imagery
  const [trend, setTrend] = useState<{ yr: number; deals: number; median_ppsm: number }[] | null>(null);

  const params = useSearchParams();
  const byId = useMemo(() => new Map(fc.features.map((f) => [f.id, f])), [fc]);
  const name = (p: DistrictProps) => (ar ? p.ar : p.en);
  const clean = view === 'clean';
  const pricesOn = showPins && !clean;
  const hidePrices = () => { setShowPins(false); setView('clean'); setWid(false); setSel(null); };
  // two clear modes, like deal/listing maps: recorded deals (district prices) or offers for sale (ads only)
  const mode: 'deals' | 'offers' | 'mixed' = showOffers ? (pricesOn ? 'mixed' : 'offers') : 'deals';
  const toDeals = () => { setShowOffers(false); setShowPins(true); setView('districts'); setOffSel(null); setDistOff(null); setProjSel(null); };
  useEffect(() => { offModeRef.current = showOffers && !pricesOn; }, [showOffers, pricesOn]);
  const toOffers = () => {
    // the same clear satellite image and plot lines as the deals (user, 2026-12-27); street map and 3D stay one tap away
    if (!showOffers && base !== 'real') setTilt(false);
    setShowOffers(true); setShowPins(false); setView('clean'); setWid(false); setSel(null); setSheet(false); };

  // a district's own card, or its ads when the map shows offers
  const openDistrict = (id: number) => { setPlotSel(null); if (offModeRef.current) { setDistOff(id); setOffSel(null); } else setSel(id); };
  // plain white map from above, or the real city: satellite imagery, tilted camera and 3D buildings
  const real = base === 'real';
  const bld = bldPick ?? (real || base === 'light');
  const [zones, setZones] = useState(false); // land-use zones of the Local Plan Atlas
  const [zoneSel, setZoneSel] = useState<AtlasHit | null>(null); // the zone under the last tap
  const zonesRef = useRef(false); zonesRef.current = zones;
  const plotsOn = plots && base !== 'light';
  const pickBase = (k: Base) => {
    setBase(k); setBld(null);
    const m = mapRef.current;
    if (k === 'real') { setTilt(true); m?.easeTo({ pitch: 55, bearing: -18, duration: 900 }); }
    else if (real && showOffers) { setTilt(false); m?.easeTo({ pitch: 0, bearing: 0, duration: 900 }); }
  };
  // buildings only exist from close up: go to the tag nearest the middle of the screen
  const toBuildings = () => {
    const m = mapRef.current; if (!m) return;
    const { clientWidth: w, clientHeight: h } = m.getContainer(); let at = m.getCenter().toArray() as [number, number], d = Infinity;
    if (m.getLayer('offt')) for (const f of m.queryRenderedFeatures({ layers: ['offt'] })) {
      const c = (f.geometry as GeoJSON.Point).coordinates as [number, number], q = m.project(c), e = Math.hypot(q.x - w / 2, q.y - h / 2);
      if (e < d) { d = e; at = c; }
    }
    m.flyTo({ center: at, zoom: 15.6, pitch: 58, duration: 1800 });
  };

  const M: { k: Metric; l: string; div: boolean; fmt: (p: DistrictProps) => string; pin: (p: DistrictProps) => string; unit: string }[] = [
    { k: 'res', l: ar ? 'سعر المتر السكني' : 'Residential SAR/m²', div: false, fmt: (p) => n0(p.res), pin: (p) => n0(p.res), unit: ar ? 'ر.س/م²' : 'SAR/m²' },
    { k: 'com', l: ar ? 'سعر المتر التجاري' : 'Commercial SAR/m²', div: false, fmt: (p) => n0(p.com), pin: (p) => n0(p.com), unit: ar ? 'ر.س/م²' : 'SAR/m²' },
    { k: 'mom', l: ar ? 'تغير السعر السكني' : 'Residential price change', div: true, fmt: (p) => pc(p.mom), pin: (p) => pc(p.mom), unit: '' },
    { k: 'dpq', l: ar ? 'السيولة' : 'Liquidity', div: false, fmt: (p) => (p.dpq == null ? '–' : `${p.dpq} ${ar ? 'صفقة/ربع' : 'deals/qtr'}`), pin: (p) => n0(p.dpq), unit: ar ? 'صفقة/ربع' : '/qtr' },
    { k: 'act', l: ar ? 'تغير النشاط' : 'Activity change', div: true, fmt: (p) => pc(p.act), pin: (p) => pc(p.act), unit: '' },
    { k: 'score', l: ar ? 'نقاط الفرصة' : 'Opportunity points', div: false, fmt: (p) => (p.score == null ? '–' : String(p.score)), pin: (p) => (p.score == null ? '–' : String(p.score)), unit: '/10' },
  ];
  const cur = M.find((m) => m.k === metric)!;

  const breaks = useMemo(() => {
    if (cur.div) return DIV_BREAKS;
    if (metric === 'score') return [2, 4, 6, 8]; // weak, medium, good and strong start at 0, 4, 6 and 8 points
    return quantileBreaks(fc.features.map((f) => f.properties[metric]).filter((v): v is number => v != null));
  }, [fc, metric, cur.div]);
  const ramp = cur.div ? DIV : SEQ;

  const colorExpr = useMemo(() => ['case', ['==', ['get', metric], null], '#8C8676',
    ['step', ['get', metric], ramp[0], breaks[0], ramp[1], breaks[1], ramp[2], breaks[2], ramp[3], breaks[3], ramp[4]]] as unknown, [metric, breaks, ramp]);

  // create the map once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [maplibregl, { Protocol }] = await Promise.all([import('maplibre-gl'), import('pmtiles')]);
      maplibregl.addProtocol('pmtiles', new Protocol().tile);
      maplibregl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      if (cancelled || !box.current) return;
      libRef.current = maplibregl;
      // open on the part of the city where the deals are, not on its empty edges
      const pts = fc.features.filter((f) => f.properties.cx != null && f.properties.cy != null && f.properties.deals);
      const span = (k: 'cx' | 'cy') => {
        const v = pts.map((f) => [f.properties[k]!, f.properties.deals!] as const).sort((x, y) => x[0] - y[0]), tot = v.reduce((n, x) => n + x[1], 0);
        let n = 0, lo = v[0]?.[0], hi = lo; for (const [x, d] of v) { if (n <= tot * 0.02) lo = x; if (n <= tot * 0.98) hi = x; n += d; } return [lo ?? (k === 'cx' ? 39.08 : 21.4), hi ?? (k === 'cx' ? 39.28 : 21.85)];
      };
      const [x0, x1] = span('cx'), [y0, y1] = span('cy');
      const core: [number, number, number, number] = [x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02];
      const map = new maplibregl.Map({
        container: box.current,
        bounds: core, fitBoundsOptions: { padding: 24 },
        maxPitch: 75,
        attributionControl: { compact: true },
        style: {
          version: 8,
          glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
          // a dusk sky and horizon haze so the tilted 3D view reads as a skyline, not a flat edge
          sky: { 'sky-color': '#0E1B14', 'horizon-color': '#5F7B55', 'fog-color': '#C9D7BD', 'sky-horizon-blend': 0.55, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.35, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 10, 1, 13, 0.2] },
          light: { anchor: 'viewport', color: '#FFFFFF', intensity: 0.4, position: [1.4, 210, 35] },
          sources: {
            omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors' },
            sat: { type: 'raster', tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Vantor, Earthstar Geographics' },
            plots: { type: 'vector', url: plotTiles(), attribution: 'Plots © OSM, Overture, Microsoft (ODbL)' },
            atlas: { type: 'raster', url: atlasTiles(), tileSize: 256, attribution: 'Zones: Jeddah Municipality, Local Plan Atlas 1445H' },
            lbl: { type: 'raster', tiles: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
            roads: { type: 'raster', tiles: [`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19 },
            d: { type: 'geojson', data: fc as unknown as GeoJSON.FeatureCollection, promoteId: 'id' },
            dn: { type: 'geojson', data: { type: 'FeatureCollection', features: fc.features.filter((f) => f.properties.cx != null && f.properties.cy != null).map((f) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [f.properties.cx!, f.properties.cy!] }, properties: { n: name(f.properties) } })) } },
            draw: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
          },
          layers: [
            { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 0 } },
            ...streetLayers(ar),
            { id: 'fill', type: 'fill', source: 'd', paint: { 'fill-color': '#8C8676', 'fill-opacity': 0.55 } },
            { id: 'ext', type: 'fill-extrusion', source: 'd', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': '#8C8676', 'fill-extrusion-opacity': 0.85, 'fill-extrusion-height': ['*', ['coalesce', ['get', 'deals'], 0], 6] } },
            { id: 'line', type: 'line', source: 'd', paint: { 'line-color': '#FFFFFF', 'line-opacity': 0.55, 'line-width': 0.8 } },
            // land-use zones of the Local Plan Atlas, off until asked for
            { id: 'atlas', type: 'raster', source: 'atlas', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.55, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } },
            // estimated plot lines: thin white with a soft dark edge, only from close up
            { id: 'pf', type: 'fill', source: 'plots', 'source-layer': 'plots', minzoom: 15, paint: { 'fill-color': '#FFFFFF', 'fill-opacity': ['case', ['boolean', ['feature-state', 'on'], false], 0.28, 0] } },
            { id: 'ps', type: 'line', source: 'plots', 'source-layer': 'plots', minzoom: 15, paint: { 'line-color': '#000000', 'line-opacity': 0.35, 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.8, 18, 2.6, 20, 4.5] } },
            { id: 'pl', type: 'line', source: 'plots', 'source-layer': 'plots', minzoom: 15, paint: { 'line-color': '#FFFFFF', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.4, 18, 1.3, 20, 2.4] } },
            { id: 'roads', type: 'raster', source: 'roads', paint: { 'raster-opacity': 0.7 } },
            // real building footprints and heights from OpenStreetMap; towers glow lime the taller they are
            { id: 'bld', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13.5, paint: {
              'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, '#EFEADF', 25, '#EAE2CC', 60, '#E2C98E', 150, LIME],
              'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.3, 0.9],
              'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.6, ['coalesce', ['get', 'render_height'], 6]],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-vertical-gradient': true,
            } },
            // realistic view: buildings whose height is not recorded stay see-through, so the real rooftops show
            { id: 'bldu', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13.5, layout: { visibility: 'none' }, filter: ['<=', ['coalesce', ['get', 'render_height'], 5], 6], paint: {
              'fill-extrusion-color': '#E9E0CC', 'fill-extrusion-opacity': 0.28,
              'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.6, ['coalesce', ['get', 'render_height'], 5]], 'fill-extrusion-vertical-gradient': true } },
            { id: 'lbl', type: 'raster', source: 'lbl' },
            // invisible road names, used only to suggest a plot's zone from the street it faces
            { id: 'rdn', type: 'line', source: 'omt', 'source-layer': 'transportation_name', minzoom: 11, layout: { visibility: 'none' }, paint: { 'line-opacity': 0, 'line-width': 12 } },
            { id: 'drawf', type: 'fill', source: 'draw', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#D4AF61', 'fill-opacity': 0.25 } },
            { id: 'drawc', type: 'line', source: 'draw', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': '#0B140F', 'line-width': 5.5, 'line-opacity': 0.55 } },
            { id: 'drawl', type: 'line', source: 'draw', filter: ['all', ['!=', ['geometry-type'], 'Point'], ['!', ['has', 'r']]], paint: { 'line-color': '#F3D27A', 'line-width': 2.5 } },
            { id: 'drawr', type: 'line', source: 'draw', filter: ['has', 'r'], paint: { 'line-color': '#FFFFFF', 'line-width': 2, 'line-dasharray': [2, 1.5] } },
            { id: 'drawp', type: 'circle', source: 'draw', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': ['case', ['==', ['get', 'first'], 1], 8, 5.5], 'circle-color': '#FFFFFF', 'circle-stroke-color': '#D4AF61', 'circle-stroke-width': 2 } },
            { id: 'hl', type: 'line', source: 'd', paint: {
              'line-color': ['case', ['boolean', ['feature-state', 'sel'], false], LIME, '#FFFFFF'],
              'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3.5, ['boolean', ['feature-state', 'hover'], false], 2.5, 0],
            } },
          ],
        },
      });
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
      map.on('mousemove', 'fill', (e: MapMouseEvent & { features?: { id?: string | number; properties: unknown }[] }) => onMove(e));
      map.on('mousemove', 'ext', (e: MapMouseEvent & { features?: { id?: string | number; properties: unknown }[] }) => onMove(e));
      const leave = () => { if (hoverId.current != null) map.setFeatureState({ source: 'd', id: hoverId.current }, { hover: false }); hoverId.current = null; setTip(null); map.getCanvas().style.cursor = ''; };
      map.on('mouseleave', 'fill', leave); map.on('mouseleave', 'ext', leave);
      const click = (e: MapMouseEvent & { features?: { id?: string | number }[] }) => { if (toolRef.current !== 'none' || drawingRef.current) return; if (map.getLayer('dt') && map.queryRenderedFeatures(e.point, { layers: ['dt'] }).length) return; if (map.getLayer('offt') && map.queryRenderedFeatures(e.point, { layers: ['offt', 'offd', ...(map.getLayer('projp') ? ['projp', 'projl'] : [])] }).length) return; const id = Number(e.features?.[0]?.id); if (!id) return;
        // close up, a tap is about the plot under the finger: name it under the map and leave the view where it is
        const pf = map.getZoom() >= 15 && map.getLayoutProperty('pl', 'visibility') !== 'none' ? map.queryRenderedFeatures(e.point, { layers: ['pf'] })[0] : undefined;
        if (pf?.id != null) { setPlotSel({ id: Number(pf.id), area: Number(pf.properties.a), k: Number(pf.properties.k), did: id }); return; }
        if (zonesRef.current) return;
        openDistrict(id); };
      map.on('click', 'fill', click); map.on('click', 'ext', click);
      // plot check / add offer: any spot on the map, inside a district polygon or not
      map.on('click', (e: MapMouseEvent) => {
        if (drawingRef.current) return; // the measuring tool takes these clicks
        const t = toolRef.current;
        // with the zones showing, a tap names the zone under it
        if (t === 'none') { if (zonesRef.current) atlasAt(e.lngLat.lng, e.lngLat.lat).then(setZoneSel, () => setZoneSel(null)); return; }
        const f = map.queryRenderedFeatures(e.point, { layers: ['fill'] })[0];
        const did = f ? Number(f.id) : null;
        const p = did ? byId.get(did)?.properties : undefined;
        const at = { lng: e.lngLat.lng, lat: e.lngLat.lat };
        if (t === 'plot') {
          // road names within ~60 m of the tap (or 40 px when zoomed out)
          const mpp = 156543.03 * Math.cos(at.lat * Math.PI / 180) / 2 ** map.getZoom();
          const r = Math.max(8, Math.min(60 / mpp, 40));
          const near = map.getLayer('rdn') ? map.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ['rdn'] }) : [];
          const roads = [...new Set(near.map((x) => String((x.properties as Record<string, unknown>)['name:ar'] ?? (x.properties as Record<string, unknown>).name ?? '')).filter(Boolean))];
          setMeasured(null); setPlotSel(null); const turn = ++checkNo.current;
          // the plot under the finger gives its outline and area; its corners can then be moved onto the wall
          const outline = () => {
            if (checkNo.current !== turn || !map.getLayer('pf')) return;
            const q = map.project(at), hit = map.queryRenderedFeatures(q, { layers: ['pf'] })[0];
            if (!hit || !hit.properties.k) { setNoLine(true); return; } // undivided land: its area would be a whole block, not a plot
            // a plot on a tile's edge comes in pieces: take the piece that matches its full area
            const full = Number(hit.properties.a), rings = map.querySourceFeatures('plots', { sourceLayer: 'plots', filter: ['==', ['id'], hit.id!] })
              .flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates[0]] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.map((x) => x[0]) : []));
            const best = rings.map((x) => measureOf({ pts: corners(x.slice(0, -1) as LL[]), kind: 'area' })).filter((m) => m.area && Math.abs(m.area - full) < full * 0.05)
              .sort((x, y) => Math.abs(x.area! - full) - Math.abs(y.area! - full))[0];
            if (best) setMeasured({ ...best, est: true }); else setNoLine(true);
          };
          setNoLine(false);
          // keep the plot clear of the card: it opens on the left, or over the lower part of a phone's screen (46% of it, above the tab bar)
          const big = window.innerWidth >= 900, r0 = map.getContainer().getBoundingClientRect(), free = Math.max(80, window.innerHeight * 0.54 - 56 - r0.top);
          const offset: [number, number] = big ? [190, 0] : [0, free / 2 - r0.height / 2];
          if (map.getZoom() < 16) { map.easeTo({ center: at, zoom: 17.5, offset, duration: 900 }); map.once('idle', outline); }
          else { outline(); if (big ? e.point.x < 460 : e.point.y > free - 40) map.easeTo({ center: at, offset, duration: 500 }); }
          // the axes' centre lines (about 15 KB) load with the first plot check
          import('@/lib/axes').then(({ plotAxes }) => setPick({ ...at, did, district: p ? (ar ? p.ar : p.en) : null, med: p?.med ?? null, roads, hints: nameOnlyHints(roads), axes: plotAxes(at.lng, at.lat) }));
        }
        else if (t === 'locate') {
          const id = locRef.current; locRef.current = null;
          if (id) offRef.current.setLoc(id, at.lng, at.lat).then(() => { setOffSel(id); });
        }
        else setDraft({ ...at, did });
        setOffSel(null); setSel(null); setTool('none');
      });
      function onMove(e: MapMouseEvent & { features?: { id?: string | number; properties: unknown }[] }) {
        const f = e.features?.[0]; if (!f || drawingRef.current) return;
        const id = Number(f.id);
        if (hoverId.current !== id) {
          if (hoverId.current != null) map.setFeatureState({ source: 'd', id: hoverId.current }, { hover: false });
          hoverId.current = id; map.setFeatureState({ source: 'd', id }, { hover: true });
        }
        map.getCanvas().style.cursor = 'pointer';
        const p = byId.get(id)?.properties; if (!p) return;
        tipAt.current = { x: e.point.x + 14, y: e.point.y + 14 };
        if (tipEl.current) { tipEl.current.style.left = `${tipAt.current.x}px`; tipEl.current.style.top = `${tipAt.current.y}px`; }
        setTip(p);
      }
      // any manual camera move stops the guided tour
      const stop = () => setOrbit(false);
      map.on('dragstart', stop); map.on('wheel', stop); map.on('touchstart', stop);
      // price tags are drawn the first time the map asks for them
      map.setMissingStyleImageResolver((id) => {
        if (id.startsWith('dt|') && !map.hasImage(id)) { const [, d, a, b] = id.split('|'); map.addImage(id, drawArea(a, b, d === 'u' ? '#1E7D46' : d === 'd' ? '#D65A3F' : null), { pixelRatio: TAG_RATIO }); return; }
        const [kind, k, n, on, ...rest] = id.split('|'); if (kind !== 'tag' || map.hasImage(id)) return;
        const text = rest.join('|');
        const t = k === 'proj' ? { c: '#14241A', f: '#F3DFA9' } : OTYPES.find((x) => x.k === k) ?? OTYPES[OTYPES.length - 1];
        map.addImage(id, drawTag({ text, bg: t.c, fg: t.f, more: Number(n), sel: on === '1' }, /[\u0600-\u06FF]/.test(text)), { pixelRatio: TAG_RATIO });
      });
      // the layout is enough to start: 'load' also waits for every tile, so one slow map server kept the whole map hidden.
      // The library rebuilds the layout when the graphics or its workers are taken away; nothing may touch it until it is back.
      let turn = 0;
      map.on('webglcontextlost', () => { turn++; if (!cancelled) setReady(false); });
      map.on('style.load', async () => {
        const t = ++turn;
        await Promise.race([document.fonts.load("600 13px 'IBM Plex Sans Arabic'", 'مليون 12'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
        if (!cancelled && t === turn) setReady(true);
      });
      mapRef.current = map;
      if (process.env.NODE_ENV !== 'production') (window as unknown as { __jmap: MLMap }).__jmap = map;
    })().catch((e) => { console.error(e); if (!cancelled) setFailed(true); });
    return () => { cancelled = true; mapRef.current?.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // phone / tablet / desktop
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 899px)');
    const f = () => { setMobile(mq.matches); };
    f(); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f);
  }, []);
  useEffect(() => { mapRef.current?.resize(); }, [mobile]);
  useEffect(() => { if (sel != null && mobile) setSheet(true); }, [sel, mobile]);

  // follow ?d= in the address (deep links, quick search)
  useEffect(() => { const d = Number(params.get('d')); if (d && byId.has(d)) setSel(d); }, [params, byId]);
  // read once per value: opening a district also changes the address, and must not switch the map back to offers
  const urlTool = params.get('tool'), urlMode = params.get('mode');
  useEffect(() => { if (urlTool === 'plot') setTool('plot'); }, [urlTool]);
  useEffect(() => { if (urlMode === 'offers') toOffers(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlMode]);
  useEffect(() => {
    const id = params.get('locate'); if (!id || !ready || !off.loaded) return;
    if (off.offers.some((x) => x.id === id) && locRef.current !== id) startLocate(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, ready, off.loaded]);
  // ?project=<id>: open that project and fly to it
  useEffect(() => {
    const id = Number(params.get('project')); if (!id || !ready) return;
    const p = projects.find((x) => x.id === id); if (!p || p.lng == null || p.lat == null) return;
    setProjSel(id); setOffSel(null); setSel(null); const wide = window.innerWidth >= 900; // keep the marker clear of the card
    mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 16.5, offset: wide ? [190, 0] : [0, -140] });
  }, [params, ready, projects]);
  // ?offer=<id> from the offers page: open that offer and fly to it
  const flown = useRef<string | null>(null);
  useEffect(() => {
    const id = params.get('offer'); if (!id || !ready || flown.current === id) return;
    const o = off.offers.find((x) => x.id === id); if (!o) return;
    flown.current = id; setOffSel(o.id); toOffers();
    if (o.lng != null && o.lat != null) mapRef.current?.flyTo({ center: [o.lng, o.lat], zoom: locKind(o) === 'pin' || locKind(o) === 'manual' ? 16 : locKind(o) === 'street' ? 15.5 : 14, duration: 1200 });
  }, [params, ready, off.offers]);

  // average prices by area. Far out, one tag speaks for neighbouring districts; moving in splits it until each district
  // has its own. Drawn by the map itself, so nothing overlaps and the map stays light.
  const oneType = flt.types.length === 1 && flt.types[0] !== 'proj' ? flt.types[0] : null;
  const avgType = oneType ?? 'land'; // a square metre of land and of a flat are never mixed in one average
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    type Row = { id: number; at: [number, number]; w: number; ppm: number[]; n: number };
    let rows: Row[] = [];
    const ads = showOffers && !showPins;
    if (showPins) rows = fc.features.filter((f) => f.properties.cx != null && f.properties.cy != null && f.properties.deals && f.properties[metric] != null)
      .map((f) => ({ id: f.id, at: [f.properties.cx!, f.properties.cy!], w: f.properties.deals!, ppm: [], n: 1 }));
    else if (ads) {
      const by = new Map<number, Row>(), places = fc.features.filter((f) => f.properties.cx != null && f.properties.cy != null);
      const home = (o: { map_district_id?: number | null; district_id?: number | null; lng?: number | null; lat?: number | null }) => {
        for (const d of [o.map_district_id, o.district_id]) if (d && byId.get(d)?.properties.cx != null) return byId.get(d)!;
        let best = places[0], dist = Infinity; // a pin outside every known district counts with the nearest one
        for (const f of places) { const e = (f.properties.cx! - o.lng!) ** 2 + (f.properties.cy! - o.lat!) ** 2; if (e < dist) { dist = e; best = f; } }
        return best;
      };
      for (const o of off.offers) {
        const t = otype(o.ptype);
        if (o.status !== 'open' || o.lng == null || o.lat == null || (locKind(o) !== 'pin' && locKind(o) !== 'manual') || !matchesFilter(o, t, flt)) continue;
        const f = home(o); if (!f) continue;
        let x = by.get(f.id); if (!x) by.set(f.id, x = { id: f.id, at: [f.properties.cx!, f.properties.cy!], w: 0, ppm: [], n: 0 });
        x.n++; x.w++; const v = t === avgType ? offerPpm(o) : null; if (v) x.ppm.push(v);
      }
      rows = [...by.values()];
    }
    rows.sort((a, b) => b.w - a.w);
    const lv = tagLevels(rows.map((x) => ({ lng: x.at[0], lat: x.at[1] })), AREA_ZOOMS, () => (tilt ? [96, 84] : [84, 54]));
    areas.current = { ids: rows.map((x) => x.id), lv, ads };
    const img = (g: Row[]) => {
      const one = g.length === 1 ? byId.get(g[0].id)!.properties : null, many = ar ? `${g.length} ${g.length > 10 ? 'حياً' : g.length === 2 ? 'حيّان' : 'أحياء'}` : `${g.length} districts`;
      if (ads) {
        const n = g.reduce((t, x) => t + x.n, 0), v = median(g.flatMap((x) => x.ppm)), cnt = `${n0(n)} ${ar ? 'عرض' : 'ads'}`;
        return ['dt', 'n', v == null ? cnt : n0(v), v == null ? '' : cnt].join('|');
      }
      const val = (k: Metric) => { let a = 0, w = 0; for (const x of g) { const v = byId.get(x.id)!.properties[k]; if (v == null) continue; const q = k === 'dpq' ? 1 : x.w; a += v * q; w += q; } return !w ? null : k === 'dpq' ? a : a / w; };
      const v = val(metric), mom = val('mom');
      return ['dt', mom == null ? 'n' : mom >= 0 ? 'u' : 'd', cur.pin({ [metric]: metric === 'score' && v != null ? Math.round(v) : v } as unknown as DistrictProps), one ? name(one).replaceAll('|', ' ') : metric === 'dpq' ? `${ar ? 'مجموع' : 'total,'} ${many}` : many].join('|');
    };
    const props = rows.map((_, i) => ({ i, mz: lv.mz[i] }) as Record<string, string | number>);
    for (const z of AREA_ZOOMS) {
      const g = new Map<number, Row[]>(); lv.owner.get(z)!.forEach((o, i) => { const a = g.get(o); if (a) a.push(rows[i]); else g.set(o, [rows[i]]); });
      g.forEach((v, i) => { props[i][`i${z}`] = img(v); });
    }
    const last = AREA_ZOOMS[AREA_ZOOMS.length - 1];
    const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: rows.map((x, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: x.at }, properties: { ...props[i], [`i${last}`]: props[i][`i${last}`] ?? img([x]) } })) };
    const src = map.getSource('dt') as unknown as { setData: (d: GeoJSON.FeatureCollection) => void } | undefined;
    if (src) src.setData(data);
    else {
      map.addSource('dt', { type: 'geojson', data });
      map.addLayer({ id: 'dt', type: 'symbol', source: 'dt', filter: ['>=', ['zoom'], ['get', 'mz']],
        layout: { 'icon-image': ['step', ['zoom'], ['get', `i${AREA_ZOOMS[0]}`], ...AREA_ZOOMS.slice(1).flatMap((z) => [z, ['get', `i${z}`]])] as never, 'icon-anchor': 'bottom', 'icon-offset': [0, 2], 'icon-padding': 0, 'icon-allow-overlap': true } });
      map.on('click', 'dt', (e) => {
        const A = areas.current, i = Number(e.features?.[0]?.properties?.i); if (!A || toolRef.current !== 'none' || drawingRef.current) return;
        const z = Math.max(AREA_ZOOMS[0], Math.min(last, Math.floor(map.getZoom()))), own = A.lv.owner.get(z)!, ids = A.ids.filter((_, k) => own[k] === i);
        if (ids.length < 2 && !A.ads) { setSel(A.ids[i]); return; }
        // move in until this tag splits into its districts, or a single district into its ads
        const bs = ids.map((id) => bbox(byId.get(id)!.geometry)), at = map.cameraForBounds([Math.min(...bs.map((x) => x[0])), Math.min(...bs.map((x) => x[1])), Math.max(...bs.map((x) => x[2])), Math.max(...bs.map((x) => x[3]))], { padding: 30 });
        map.easeTo({ center: at?.center ?? e.lngLat, zoom: Math.max(at?.zoom ?? 0, ids.length < 2 ? AD_ZOOM + 0.1 : Math.floor(map.getZoom()) + 1.05), duration: 700 });
      });
      map.on('mouseenter', 'dt', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'dt', () => { map.getCanvas().style.cursor = toolRef.current === 'none' ? '' : 'crosshair'; });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fc, ar, metric, showPins, showOffers, off.offers, flt, avgType, tilt, byId]);

  // restyle on control changes
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    map.setPaintProperty('fill', 'fill-color', colorExpr as never);
    map.setPaintProperty('ext', 'fill-extrusion-color', colorExpr as never);
    // normal view: no colours and no borders; the fill stays invisible so districts remain clickable
    // plain imagery while measuring; over the satellite image the colours fade as you move in, so the ground shows clearly
    map.setPaintProperty('fill', 'fill-opacity', (clean || drawing || zones ? 0 : base === 'light' ? opacity : ['interpolate', ['linear'], ['zoom'], 12.5, opacity, 14.5, 0]) as never);
    map.setLayoutProperty('atlas', 'visibility', zones && !drawing ? 'visible' : 'none');
    for (const id of ['ps', 'pl']) map.setLayoutProperty(id, 'visibility', plotsOn && !drawing ? 'visible' : 'none');
    map.setLayoutProperty('pf', 'visibility', drawing ? 'none' : 'visible'); // unseen, it still gives the plot check its outline
    map.setLayoutProperty('fill', 'visibility', threeD && !clean ? 'none' : 'visible');
    map.setLayoutProperty('ext', 'visibility', threeD && !clean && !drawing ? 'visible' : 'none');
    map.setLayoutProperty('line', 'visibility', clean && !showOffers ? 'none' : 'visible');
    map.setPaintProperty('line', 'line-opacity', clean ? 0.35 : 0.55);
    map.setLayoutProperty('hl', 'visibility', clean ? 'none' : 'visible');
    map.setLayoutProperty('sat', 'visibility', base === 'light' ? 'none' : 'visible');
    for (const id of STREET_IDS) map.setLayoutProperty(id, 'visibility', base === 'light' || (base === 'real' && (id === 'st-rn' || id === 'st-pn')) ? 'visible' : 'none');
    // over imagery our own names turn light on dark, and buildings take plain concrete tones
    const onSat = base === 'real';
    map.setPaintProperty('st-rn', 'text-color', onSat ? '#FFFFFF' : '#6A6350'); map.setPaintProperty('st-rn', 'text-halo-color', onSat ? 'rgba(11,20,15,.85)' : '#FFFFFF');
    map.setPaintProperty('st-pn', 'text-color', onSat ? '#FFFFFF' : '#4B4A38'); map.setPaintProperty('st-pn', 'text-halo-color', onSat ? 'rgba(11,20,15,.85)' : '#FBF9F2');
    map.setPaintProperty('bld', 'fill-extrusion-color', ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], ...(onSat ? [0, '#D8D0BF', 25, '#CFC7B6', 60, '#C2BCAE', 150, '#AEB0A8'] : [0, '#EFEADF', 25, '#EAE2CC', 60, '#E2C98E', 150, LIME])] as never);
    map.setLayoutProperty('lbl', 'visibility', base === 'satl' ? 'visible' : 'none');
    map.setLayoutProperty('roads', 'visibility', base === 'satl' ? 'visible' : 'none');
    map.setPaintProperty('line', 'line-color', base === 'light' ? '#A89C7C' : '#FFFFFF');
    map.setFilter('bld', onSat ? ['>', ['coalesce', ['get', 'render_height'], 5], 6] : null);
    map.setLayoutProperty('bldu', 'visibility', bld && onSat ? 'visible' : 'none');
    if (map.getLayer('bld')) map.setLayoutProperty('bld', 'visibility', bld ? 'visible' : 'none');
  }, [ready, colorExpr, opacity, threeD, base, bld, plotsOn, zones, clean, showOffers, drawing]);

  // light up the tapped plot
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready || !plotSel) return;
    const at = { source: 'plots', sourceLayer: 'plots', id: plotSel.id };
    map.setFeatureState(at, { on: true }); return () => { if (mapRef.current === map) map.setFeatureState(at, { on: false }); };
  }, [plotSel, ready]);

  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    const f = () => { setFar(map.getZoom() < 14); setWide(map.getZoom() < AD_ZOOM); }; f(); map.on('zoomend', f); return () => { map.off('zoomend', f); };
  }, [ready]);

  // 2D / 3D camera
  const firstTilt = useRef(true);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    if (firstTilt.current) { firstTilt.current = false; return; }
    map.easeTo({ pitch: tilt ? 55 : 0, bearing: tilt ? -18 : 0, duration: 900 });
  }, [tilt, ready]);
  // first look at the offers: frame the built-up city where most ads are, so prices are readable at once
  const framed = useRef(false);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready || !showOffers || framed.current) return;
    framed.current = true;
    if (['offer', 'project', 'locate', 'd'].some((k) => params.get(k)) || map.getZoom() > 11.2) return;
    map.fitBounds([[39.08, 21.48], [39.26, 21.84]], { padding: 20, pitch: 0, bearing: 0, duration: 900 });
  }, [ready, showOffers, params]);

  // guided tour: slow orbit around the current view
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready || !orbit) return;
    const wait = map.getPitch() < 40 ? 850 : 0;
    if (wait) map.easeTo({ pitch: 58, duration: 800 });
    let raf = 0, t0 = 0;
    const spin = (t: number) => { if (t0) map.setBearing(map.getBearing() + (t - t0) * 0.006); t0 = t; raf = requestAnimationFrame(spin); };
    const timer = setTimeout(() => { raf = requestAnimationFrame(spin); }, wait);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [orbit, ready]);

  // selection: highlight, fly, URL, data
  const prevSel = useRef<number | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (map && ready) {
      if (prevSel.current != null) map.setFeatureState({ source: 'd', id: prevSel.current }, { sel: false });
      if (sel != null) {
        map.setFeatureState({ source: 'd', id: sel }, { sel: true });
        const f = byId.get(sel);
        const small = window.matchMedia('(max-width: 899px)').matches;
        if (f && f.properties.cx != null && f.properties.cy != null && !small) {
          // the card opens on the left: keep the district clear of it
          map.easeTo({ center: [f.properties.cx, f.properties.cy], zoom: Math.max(map.getZoom(), 13), offset: [150, 0], duration: 800 });
        } else if (f) {
          const h = map.getContainer().clientHeight;
          map.fitBounds(bbox(f.geometry), { padding: { top: 30, bottom: Math.round(h * 0.5) + 20, left: 30, right: 30 }, maxZoom: 14.5, duration: 900 });
        }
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

  // a pin where the plot check or new offer is
  useEffect(() => {
    const map = mapRef.current, ml = libRef.current; if (!map || !ml || !ready) return;
    pickMarker.current?.remove(); pickMarker.current = null;
    const at = pick ?? draft; if (!at) return;
    const el = document.createElement('div'); el.className = `ppin${draft ? ' off' : ''}`; el.innerHTML = '<i></i>';
    pickMarker.current = new ml.Marker({ element: el, anchor: 'bottom' }).setLngLat([at.lng, at.lat]).addTo(map);
  }, [pick, draft, ready]);

  // measuring a plot: seen from straight above, on imagery. The finished shape stays on the map.
  useEffect(() => { const map = mapRef.current; if (map && ready && !drawing) paintShape(map, measured ?? EMPTY); }, [measured, drawing, ready]);
  const startDraw = () => {
    const map = mapRef.current; if (drawing || !map) return;
    if (base === 'light') { baseBefore.current = base; setBase('sat'); }
    setOrbit(false); setTip(null); setDrawing(true);
    const near = map.getZoom() < 17;
    map.easeTo({ ...(pick && near ? { center: [pick.lng, pick.lat] as [number, number], zoom: 18 } : {}), pitch: 0, duration: 900 });
  };
  const endDraw = (m?: Measured) => {
    if (m) {
      setMeasured(m);
      // move the shape out from under the card that comes back
      const map = mapRef.current, xs = m.pts.map((p) => p[0]), ys = m.pts.map((p) => p[1]);
      if (map && !mobile && xs.length > 1) map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: { left: 430, right: 60, top: 60, bottom: 60 }, maxZoom: map.getZoom(), duration: 600 });
    }
    if (baseBefore.current) { setBase(baseBefore.current); baseBefore.current = null; }
    setDrawing(false);
  };

  // offers for sale: one point per ad, clustered. Bayut and hand-placed offers carry their own point;
  // Aqar ads only name a district, so they sit on the district point and open as a district list.
  const offHandlers = useRef(false);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    const open0 = off.offers.filter((o) => o.status === 'open' && o.lng != null && o.lat != null);
    // the map shows only locations we are sure of: the advertiser's pin or one the team set by hand
    const isApprox = (o: (typeof open0)[number]) => locKind(o) !== 'pin' && locKind(o) !== 'manual';
    // one tag per spot: ads pinned to the very same place share a tag that shows the lowest price and how many there are
    const spots = new Map<string, (typeof open0)[number][]>();
    for (const o of open0) if (!isApprox(o) && matchesFilter(o, otype(o.ptype), flt)) {
      const k = `${o.lng!.toFixed(5)},${o.lat!.toFixed(5)}`; const g = spots.get(k); if (g) g.push(o); else spots.set(k, [o]);
    }
    const groups = [...spots.values()].map((g) => ({ g, top: g.reduce((a, b) => ((b.price_sar || Infinity) < (a.price_sar || Infinity) ? b : a)) }));
    const lv = tagLevels(groups.map(({ top }) => ({ lng: top.lng!, lat: top.lat! })), TAG_ZOOMS, (z) => (tilt ? (z >= TYPE_ZOOM ? [150, 112] : [104, 100]) : z >= TYPE_ZOOM ? [134, 58] : [88, 50]), // a tilted map squeezes depth: leave more room
      projShown.filter((p) => p.lng != null && p.lat != null).map((p) => ({ lng: p.lng!, lat: p.lat! })));
    levels.current = { g: groups.map(({ g }) => g.map((x) => x.id)), lv };
    // how many ads each tag speaks for at each zoom, itself included
    const sums = new Map(TAG_ZOOMS.map((z) => { const n = new Int32Array(groups.length); lv.owner.get(z)!.forEach((o, i) => { n[o] += groups[i].g.length; }); return [z, n] as const; }));
    const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: groups
      .map(({ top: o }, i) => {
        const im: Record<string, string> = {};
        for (const z of TAG_ZOOMS) if (z >= lv.mz[i]) im[`i${z}`] = tagId(o, ar, sums.get(z)![i] - 1, z >= TYPE_ZOOM);
        return { type: 'Feature', geometry: { type: 'Point', coordinates: [o.lng!, o.lat!] }, properties: { i, id: o.id, mz: lv.mz[i], ...im } };
      }) };
    // ads that only name a district (Aqar hides the location): one count badge per district, never stacked dots
    const per = new Map<number, { n: number; land: number; at: [number, number] }>();
    for (const o of open0) if (SHOW_DISTRICT_BADGES && isApprox(o) && o.district_id) {
      const c = per.get(o.district_id) ?? { n: 0, land: 0, at: [o.lng!, o.lat!] as [number, number] };
      c.n++; if (o.ptype === 'land') c.land++; per.set(o.district_id, c);
    }
    const dData: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [...per].map(([did, c]) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c.at },
      properties: { did, n: c.n, label: ar ? `${c.n} عرض` : `${c.n} ads` } })) };
    const src = map.getSource('off') as unknown as { setData: (d: GeoJSON.FeatureCollection) => void } | undefined;
    const dsrc = map.getSource('offd') as unknown as { setData: (d: GeoJSON.FeatureCollection) => void } | undefined;
    if (src && dsrc) { src.setData(data); dsrc.setData(dData); }
    else {
      map.addSource('offd', { type: 'geojson', data: dData });
      map.addLayer({ id: 'offd', type: 'circle', source: 'offd', paint: {
        'circle-color': 'rgba(11,20,15,.82)', 'circle-stroke-color': '#EFE6D2', 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.8,
        'circle-radius': ['interpolate', ['linear'], ['get', 'n'], 1, 11, 50, 16, 300, 22] } });
      map.addLayer({ id: 'offdn', type: 'symbol', source: 'offd',
        layout: { 'text-field': ['to-string', ['get', 'n']], 'text-size': 11, 'text-font': ['Noto Sans Bold'], 'text-allow-overlap': true },
        paint: { 'text-color': '#EFE6D2' } });
      map.addSource('off', { type: 'geojson', data });
      map.addSource('offsel', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'offt', type: 'symbol', source: 'off', filter: ['>=', ['zoom'], ['get', 'mz']],
        layout: { 'icon-image': ['step', ['zoom'], ['get', `i${TAG_ZOOMS[0]}`], ...TAG_ZOOMS.slice(1).flatMap((z) => [z, ['get', `i${z}`]])] as never,
          'icon-anchor': 'bottom', 'icon-offset': [0, TAG_TIP_GAP], 'icon-padding': 0, 'icon-allow-overlap': true } });
      // the open ad stays marked, larger and always on top
      map.addLayer({ id: 'offs', type: 'symbol', source: 'offsel',
        layout: { 'icon-image': ['get', 'i'], 'icon-anchor': 'bottom', 'icon-offset': [0, TAG_TIP_GAP], 'icon-size': 1.2, 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
      if (map.getLayer('dt')) map.moveLayer('dt', 'offs'); // averages win over a project's name
    }
    const vis = showOffers ? 'visible' : 'none';
    for (const id of OFF_LAYERS) map.setLayoutProperty(id, 'visibility', vis);
    const from = groups.length <= FEW ? 0 : AD_ZOOM; // averages first, single ads once there is room for them
    map.setLayerZoomRange('offt', from, 24); if (map.getLayer('dt')) map.setLayerZoomRange('dt', 0, showOffers ? from : 24);
    if (!offHandlers.current) {
      offHandlers.current = true;
      const open = (fn: () => void) => { if (toolRef.current !== 'none' || drawingRef.current) return; fn(); };
      map.on('click', 'offd', (e) => open(() => {
        const did = Number(e.features?.[0]?.properties?.did); if (!did) return;
        setDistOff(did); setOffSel(null); setPick(null); setDraft(null); setSel(null);
      }));
      map.on('click', 'offt', (e) => open(() => {
        const f = e.features?.[0], L = levels.current; if (!f || !L) return;
        const i = Number(f.properties?.i), z = tagZoom(map.getZoom()), own = L.lv.owner.get(z)!;
        const same = L.g[i], near: number[] = []; own.forEach((o, k) => { if (o === i && k !== i) near.push(k); });
        setDistOff(null); setOffSel(null); setProjSel(null); setPick(null); setDraft(null); setSel(null);
        // the tag speaks for other ads nearby: move in until they part, then list what is still together
        if (near.length && z < 16) { map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: Math.min(16, map.getZoom() + (near.length > 40 ? 2.2 : 1.5)), duration: 700 }); return; }
        // keep the tapped tag clear of the card that is about to open
        const box = map.getContainer(), wide = window.innerWidth >= 900;
        if (wide && e.point.x < 460) map.panBy([e.point.x - 560, 0], { duration: 500 });
        else if (!wide && e.point.y > box.clientHeight * 0.35) map.panBy([0, e.point.y - box.clientHeight * 0.25], { duration: 500 });
        const ids = [...same, ...near.flatMap((k) => L.g[k])];
        if (ids.length > 1) setSpot(ids); else setOffSel(same[0]);
      }));
      for (const id of ['offd', 'offt']) {
        map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', id, () => { map.getCanvas().style.cursor = toolRef.current === 'none' ? '' : 'crosshair'; });
      }
    }
  }, [off.offers, showOffers, ready, ar, flt, projShown, tilt]);

  // mark the open ad on the map
  useEffect(() => {
    const src = ready ? mapRef.current?.getSource('offsel') as unknown as { setData: (d: GeoJSON.FeatureCollection) => void } | undefined : undefined; if (!src) return;
    const o = offSel ? off.offers.find((x) => x.id === offSel) : undefined;
    const sure = o && o.lng != null && o.lat != null && (locKind(o) === 'pin' || locKind(o) === 'manual');
    src.setData({ type: 'FeatureCollection', features: sure ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [o.lng!, o.lat!] }, properties: { i: tagId(o, ar, 0, true, true) } }] : [] });
  }, [offSel, ready, off.offers, ar]);

  // developer projects (off-plan / under construction): a gold ringed marker with the project's name
  const projHandlers = useRef(false);
  useEffect(() => {
    const map = mapRef.current; if (!map || !ready) return;
    const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: projShown.filter((p) => p.lng != null && p.lat != null)
      .map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng!, p.lat!] },
        properties: { id: p.id, done: p.status === 'completed' ? 1 : 0, i: ['tag', 'proj', 0, 0, (ar ? p.name_ar : p.name_en || p.name_ar) + (p.price_from ? ` · ${ar ? 'من' : 'from'} ${priceShort(p.price_from, ar)}` : '')].join('|'), s: ['tag', 'proj', 0, 0, p.price_from ? priceShort(p.price_from, ar) : ar ? 'مشروع' : 'Project'].join('|') } })) };
    const src = map.getSource('proj') as unknown as { setData: (d: GeoJSON.FeatureCollection) => void } | undefined;
    if (src) src.setData(data);
    else {
      map.addSource('proj', { type: 'geojson', data });
      const under = map.getLayer('offt') ? 'offt' : undefined; // the ring never covers a price
      map.addLayer({ id: 'projr', type: 'circle', source: 'proj', paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 9, 16, 17], 'circle-color': 'rgba(212,175,97,.18)',
        'circle-stroke-color': '#D4AF61', 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.9 } }, under);
      map.addLayer({ id: 'projp', type: 'circle', source: 'proj', paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 4.5, 16, 8], 'circle-color': ['case', ['==', ['get', 'done'], 1], '#EFE6D2', '#D4AF61'],
        'circle-stroke-color': '#0B140F', 'circle-stroke-width': 2 } }, under);
      map.addLayer({ id: 'projl', type: 'symbol', source: 'proj',
        layout: { 'icon-image': ['step', ['zoom'], ['get', 's'], 13, ['get', 'i']], 'icon-anchor': 'bottom', 'icon-offset': [0, TAG_TIP_GAP - 8], 'icon-padding': 0 } }, under); // a project's name gives way to a price tag
    }
    const vis = showOffers ? 'visible' : 'none';
    for (const id of ['projr', 'projp', 'projl']) map.setLayoutProperty(id, 'visibility', vis);
    if (!projHandlers.current) {
      projHandlers.current = true;
      map.on('click', ['projp', 'projl'], (e) => { if (toolRef.current !== 'none' || drawingRef.current) return; const id = Number(e.features?.[0]?.properties?.id); if (!id) return; setProjSel(id); setOffSel(null); setDistOff(null); setPick(null); setDraft(null); setSel(null); });
      map.on('mouseenter', 'projp', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'projp', () => { map.getCanvas().style.cursor = toolRef.current === 'none' ? '' : 'crosshair'; });
    }
  }, [projShown, showOffers, ready, ar]);
  const project = projSel ? projects.find((p) => p.id === projSel) ?? null : null;

  // ads on the map per type (price and size filters applied, so the numbers match what a tap would show)
  const { typeN, shownN, noPinN } = useMemo(() => {
    const typeN: Record<string, number> = {}; let shownN = 0, noPinN = 0; const any = { ...flt, types: [] };
    for (const o of off.offers) {
      if (o.status !== 'open') continue; const t = otype(o.ptype); if (!matchesFilter(o, t, any)) continue;
      const pin = o.lat != null && (locKind(o) === 'pin' || locKind(o) === 'manual'), on = matchesFilter(o, t, flt);
      if (pin) { typeN[t] = (typeN[t] ?? 0) + 1; if (on) shownN++; } else if (on) noPinN++;
    }
    return { typeN, shownN, noPinN };
  }, [off.offers, flt]);

  const openN = useMemo(() => off.offers.reduce((n, o) => n + (o.status === 'open' ? 1 : 0), 0), [off.offers]);
  const offer = offSel ? off.offers.find((o) => o.id === offSel) ?? null : null;
  const startLocate = (id: string) => {
    const o = off.offers.find((x) => x.id === id); locRef.current = id; toOffers(); setOffSel(null); setDistOff(null); setTool('locate');
    if (o?.lng != null && o.lat != null) mapRef.current?.flyTo({ center: [o.lng, o.lat], zoom: 15.5, ...(real ? {} : { pitch: 0 }), duration: 1000 });
  };
  const land = useLand();
  const medOf = (did: number | null) => (did ? byId.get(did)?.properties.med ?? null : null);

  const s = sel != null ? byId.get(sel)?.properties : undefined;
  const matches = query.trim()
    ? findDistricts(query, fc.features.map((f) => ({ id: f.id, ar: f.properties.ar, en: f.properties.en, f }))).map((x) => x.f).slice(0, 8)
    : [];
  const top = [...fc.features].filter((f) => f.properties[metric] != null)
    .sort((a, b) => (b.properties[metric] as number) - (a.properties[metric] as number)).slice(0, 10);
  const maxMed = Math.max(1, ...(trend ?? []).map((t) => t.median_ppsm || 0));
  const latest = deals?.find((d) => d.is_valid_for_pricing) ?? deals?.[0];

  const close = () => { setSel(null); if (mobile) setSheet(false); };
  const baseOpts: [Base, string][] = [['sat', ar ? 'قمر صناعي' : 'Satellite'], ['satl', ar ? 'قمر صناعي + أسماء' : 'Satellite + labels'], ['real', ar ? 'واقعية ثلاثية الأبعاد' : 'Realistic 3D'], ['light', ar ? 'خريطة الشوارع' : 'Street map']];
  const showCard = !!(s && !mobile && !sheet);
  const averages = wide && shownN > FEW; // the offers map is still showing averages
  const zoomBy = (d: number) => { const m = mapRef.current; if (m) { setOrbit(false); m.easeTo({ zoom: m.getZoom() + d, duration: 300 }); } };
  const state = `${sheet ? ' open' : ''}${clean ? ' clean' : ''}${wid ? ' wid' : ''}${mode === 'offers' ? ' offmode' : ''}${tool !== 'none' || drawing ? ' tooling' : ''}${drawing ? ' measuring' : ''}`;

  return (
    <div className={`mapwrap glass${state}`}>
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
                  <li key={f.id}><button onClick={() => {
                    setQuery(''); if (mode !== 'offers') { setSel(f.id); return; }
                    // in offers mode a district means its ads: move there and list them
                    setOffSel(null); setProjSel(null); setDistOff(f.id);
                    const big = window.innerWidth >= 900, h = box.current?.clientHeight ?? 600;
                    mapRef.current?.fitBounds(bbox(f.geometry), { padding: big ? { top: 40, bottom: 40, left: 420, right: 40 } : { top: 30, bottom: Math.round(h * 0.45), left: 20, right: 20 }, maxZoom: 15, duration: 900 });
                  }}>
                    <span>{name(f.properties)}</span><span className="num">{mode === 'offers' ? `${n0(off.offers.filter((o) => o.status === 'open' && (o.district_id === f.id || o.map_district_id === f.id) && passes(o)).length)} ${ar ? 'عرض' : 'offers'}` : cur.fmt(f.properties)}</span>
                  </button></li>
                ))}
              </ul>
            )}
          </div>
          <span className="mmode" role="group" aria-label={ar ? 'ماذا تعرض الخريطة' : 'What the map shows'}>
            <button aria-pressed={mode === 'deals'} onClick={toDeals} title={ar ? 'صفقات وزارة العدل المسجلة: أسعار وألوان الأحياء' : 'Recorded MoJ deals: district prices and colours'}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l5-6 4 4 8-9" /></svg>{ar ? 'الصفقات' : 'Deals'}
            </button>
            <button aria-pressed={mode === 'offers'} onClick={toOffers} title={ar ? 'عروض البيع فقط' : 'Offers for sale only'}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="10" r="3" /><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /></svg>{ar ? `العروض (${off.loaded ? n0(openN) : '…'})` : `Offers (${off.loaded ? n0(openN) : '…'})`}
            </button>
          </span>
          <button className={`mbtn tool${tool === 'plot' ? ' on' : ''}`} onClick={() => setTool((t) => (t === 'plot' ? 'none' : 'plot'))} aria-pressed={tool === 'plot'} title={ar ? 'فحص قطعة: نظام البناء' : 'Plot check: building rules'}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z" /><path d="M4 10h16M10 4v16" /></svg><span>{ar ? 'فحص قطعة' : 'Plot check'}</span>
          </button>
          <button className={`mbtn tool${layers ? ' on' : ''}`} onClick={() => setLayers((v) => !v)} aria-expanded={layers} title={ar ? 'أدوات الخريطة والطبقات' : 'Map tools and layers'}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></svg><span>{ar ? 'أدوات' : 'Tools'}</span>
          </button>
          <Link className="mbtn tool" href="/falcon" title={ar ? 'تحليق الصقر فوق جدة' : 'Falcon flight over Jeddah'}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8c4 0 7 1 9 4 1-1.200 2-1.200 3 0 2-3 5-4 8-4-1 4-4 7-8 8l-1.500 4-1.500-4C7 15 3 12 2 8z" /></svg><span>{ar ? 'الصقر' : 'Falcon'}</span>
          </Link>
          <span className="mzoom" role="group" aria-label={ar ? 'التقريب' : 'Zoom'}>
            <button type="button" onClick={() => zoomBy(1)} aria-label={ar ? 'تقريب' : 'Zoom in'} title={ar ? 'تقريب' : 'Zoom in'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
            <button type="button" onClick={() => zoomBy(-1)} aria-label={ar ? 'إبعاد' : 'Zoom out'} title={ar ? 'إبعاد' : 'Zoom out'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
            <button type="button" onClick={() => mapRef.current?.easeTo({ bearing: 0, duration: 500 })} aria-label={ar ? 'الشمال للأعلى' : 'North up'} title={ar ? 'الشمال للأعلى' : 'North up'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l5 9H7z" fill="currentColor" /><path d="M7 12l5 9 5-9" /></svg></button>
          </span>
          {orbit && <button className="mbtn tool on stop" onClick={() => setOrbit(false)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg><b>{ar ? 'إيقاف الجولة' : 'Stop tour'}</b></button>}
        </div>
        {mode === 'offers' && <OfferFilters ar={ar} types={OTYPES} counts={typeN} projects={projects.length} value={flt} onChange={(v) => { setFlt(v); setSpot(null); }} shown={shownN} noPin={noPinN} />}
        {pricesOn && <div className="mchips" role="group" aria-label={ar ? 'المؤشر' : 'Metric'}>
          {M.map((m) => <button key={m.k} aria-pressed={metric === m.k} title={metric === m.k ? (ar ? 'اضغط مرة ثانية للإخفاء' : 'Press again to hide') : undefined}
            onClick={() => { if (metric === m.k) hidePrices(); else setMetric(m.k); }}>{m.l}</button>)}
          <button className="mhide" onClick={hidePrices} aria-label={ar ? 'إخفاء الأسعار' : 'Hide prices'} title={ar ? 'إخفاء الأسعار' : 'Hide prices'}>× {ar ? 'إخفاء' : 'Hide'}</button>
        </div>}
        {layers && (
          <div className="mlayers">
            <div className="mlt"><b>{ar ? 'أدوات الخريطة' : 'Map tools'}</b><button className="x" onClick={() => setLayers(false)} aria-label={ar ? 'إغلاق' : 'Close'}>×</button></div>
            <div className="mtools">
              <button onClick={() => { setLayers(false); setTool('offer'); }} title={ar ? 'أضف عرضاً على الخريطة' : 'Add an offer on the map'}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg><span>{ar ? 'أضف عرضاً' : 'Add an offer'}</span></button>
              <button className={wid ? 'on' : ''} aria-pressed={wid} onClick={() => { setLayers(false); setWid((v) => !v); setTimeout(() => document.querySelector('.mwid')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80); }} title={ar ? 'المؤشرات' : 'Insights'}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg><span>{ar ? 'المؤشرات' : 'Insights'}</span></button>
              {mode !== 'offers' && <button onClick={() => { setLayers(false); setSel(null); setSheet(true); }} title={ar ? 'الأعلى' : 'Top districts'}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg><span>{ar ? 'قائمة الأعلى' : 'Top list'}</span></button>}
              {mode !== 'offers' && <button className={orbit ? 'on' : ''} aria-pressed={orbit} onClick={() => { setLayers(false); setOrbit((v) => !v); }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg><span>{orbit ? (ar ? 'إيقاف الجولة' : 'Stop tour') : (ar ? 'جولة ثلاثية الأبعاد' : '3D tour')}</span></button>}
            </div>
            <div className="mlh">{ar ? 'تدوير الخريطة' : 'Rotate the map'}</div>
            <div className="mrotr" role="group" aria-label={ar ? 'تدوير الخريطة' : 'Rotate the map'}>
        <button type="button" onClick={() => { const m = mapRef.current; if (m) m.easeTo({ bearing: m.getBearing() - 45, duration: 500 }); }} title={ar ? 'تدوير 45° يساراً' : 'Rotate 45° left'} aria-label={ar ? 'تدوير يساراً' : 'Rotate left'}>⟲ 45°</button>
        <button type="button" className="r360" onClick={() => { const m = mapRef.current; if (!m) return; setOrbit(false); if (m.getPitch() < 35) m.easeTo({ pitch: 55, duration: 600 }); const b0 = m.getBearing(); let raf = 0, t0 = 0; const stop = () => cancelAnimationFrame(raf); m.once('mousedown', stop); m.once('touchstart', stop); m.once('wheel', stop); const step = (t: number) => { if (!t0) t0 = t; const k = Math.min(1, (t - t0) / 14000); m.setBearing(b0 + 360 * k); if (k < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); }} title={ar ? 'دوران كامل 360° حول المكان' : 'Full 360° turn'}>360°</button>
        <button type="button" onClick={() => { const m = mapRef.current; if (m) m.easeTo({ bearing: m.getBearing() + 45, duration: 500 }); }} title={ar ? 'تدوير 45° يميناً' : 'Rotate 45° right'} aria-label={ar ? 'تدوير يميناً' : 'Rotate right'}>45° ⟳</button>
        <span className="mrot-tip">{ar ? 'أو اسحب بالزر الأيمن / Ctrl + سحب' : 'or right-drag / Ctrl + drag'}</span>
      </div>
            {mode !== 'offers' && <><div className="mlh">{ar ? 'نمط الخريطة' : 'Map style'}</div>
            <div className="mview" role="group" aria-label={ar ? 'نمط الخريطة' : 'Map style'}>
              <button aria-pressed={!clean} onClick={() => setView('districts')}>{ar ? 'الأحياء ملوّنة' : 'Districts'}</button>
              <button aria-pressed={clean} onClick={() => setView('clean')}>{ar ? 'خريطة عادية' : 'Normal map'}</button>
            </div></>}
            <div className="mlh">{ar ? 'الخريطة الأساسية' : 'Base map'}</div>
            <div className="mbase">
              {baseOpts.map(([k, l]) => (
                <button key={k} aria-pressed={base === k} onClick={() => pickBase(k)}>
                  <span className={`sw sw-${k}`} />{l}
                </button>
              ))}
            </div>
            {!clean && (
              <label className="opt">{ar ? 'شفافية الألوان' : 'Colour opacity'} <span className="num">{Math.round(opacity * 100)}%</span>
                <input type="range" min={0.15} max={0.9} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
              </label>
            )}
            {base !== 'light' && <label className="opt chk"><input type="checkbox" checked={plots} onChange={(e) => setPlots(e.target.checked)} />{ar ? 'حدود القطع التقديرية (قرّب لتظهر)' : 'Estimated plot lines (zoom in to see)'}</label>}
            <label className="opt chk"><input type="checkbox" checked={zones} onChange={(e) => { setZones(e.target.checked); setZoneSel(null); }} />{ar ? 'نطاقات البناء (أطلس جدة 1445هـ)' : 'Building zones (Jeddah Atlas 1445H)'}</label>
            <label className="opt chk"><input type="checkbox" checked={showPins} onChange={(e) => setShowPins(e.target.checked)} />{ar ? 'دبابيس الأسعار' : 'Price pins'}</label>
            {<label className="opt chk"><input type="checkbox" checked={showOffers} onChange={(e) => setShowOffers(e.target.checked)} />{ar ? `عروض البيع (${n0(openN)})` : `Offers for sale (${n0(openN)})`}</label>}
            <label className="opt chk"><input type="checkbox" checked={tilt} onChange={(e) => setTilt(e.target.checked)} />{ar ? 'منظور مائل ثلاثي الأبعاد' : 'Tilted 3D camera'}</label>
            <label className="opt chk"><input type="checkbox" checked={bld} onChange={(e) => setBld(e.target.checked)} />{ar ? 'مباني ثلاثية الأبعاد (قرّب لتظهر)' : '3D buildings (zoom in to see)'}</label>
            {!clean && <label className="opt chk"><input type="checkbox" checked={threeD} onChange={(e) => setThreeD(e.target.checked)} />{ar ? `أعمدة الأحياء (الارتفاع = صفقات ${P})` : `District columns (height = deals, ${P})`}</label>}
            {!clean && <Src k="geo" ar={ar} how={ar ? 'قد تختلف قليلاً عن الحدود الرسمية' : 'may differ slightly from official borders'} />}
          </div>
        )}
      </div>

      <div className={`mapstage glass${base === 'light' ? ' onlight' : ''}${state}`}>
      <div ref={box} className="mapbox" dir="ltr" />

      {tip && !mobile && !showCard && (
        <div className="maptip" ref={tipEl} style={{ left: tipAt.current.x, top: tipAt.current.y }}>
          <b>{name(tip)}</b>
          <span>{cur.l}: <span className="num">{cur.fmt(tip)}</span></span>
          <span className="muted">{ar ? `صفقات ${P}` : `Deals, ${P}`}: {n0(tip.deals)}</span>
        </div>
      )}
      {!ready && (
        <div className="maploading">
          {failed ? <span role="alert">{ar ? 'تعذّر فتح الخريطة على هذا المتصفح.' : 'The map could not open in this browser.'}</span>
            : <span><span className="spin" /> {ar ? 'جارٍ تحميل الخريطة…' : 'Loading the map…'}</span>}
          {/* a plain link shown late by CSS alone, so it also works when the page's scripts never arrive */}
          <a className={`btn ghost${failed ? '' : ' late'}`} href="/map">{ar ? 'أعد فتح الخريطة' : 'Reopen the map'}</a>
        </div>
      )}

      {tool !== 'none' && (
        <div className="mhint" role="status">
          {tool === 'plot' ? (ar ? 'اضغط على أي أرض في الخريطة لعرض نظام البناء المصرح به.' : 'Tap any plot on the map to see its permitted building rules.')
            : tool === 'locate' ? (() => { const o = off.offers.find((x) => x.id === locRef.current); return <>{ar ? 'افتح الإعلان، ثم اضغط على موقع العقار بالضبط في خريطتنا.' : 'Open the ad, then tap the property\u2019s exact spot on our map.'}{o?.source_url && <> <a href={o.source_url} target="_blank" rel="noreferrer">{ar ? 'فتح الإعلان ↗' : 'Open ad ↗'}</a></>}</>; })()
            : (ar ? 'اضغط على موقع الأرض لإضافة العرض.' : 'Tap the plot\u2019s location to add the offer.')}
          <button onClick={() => { locRef.current = null; setTool('none'); }}>{ar ? 'إلغاء' : 'Cancel'}</button>
        </div>
      )}
      {drawing && mapRef.current && libRef.current && <Measure map={mapRef.current} lib={libRef.current} ar={ar} init={measured ?? EMPTY} onDone={endDraw} onClose={() => endDraw()} />}
      {pick && !draft && (
        <div className={drawing ? 'pwrap hide' : 'pwrap'}>
        <PlotPanel key={`${pick.lng},${pick.lat}`} pick={pick} ar={ar} onClose={() => { setPick(null); endDraw(); setMeasured(null); }}
          measured={measured} onDraw={startDraw} noLine={noLine}
          onOffer={(z) => { setDraft({ lng: pick.lng, lat: pick.lat, did: pick.did, init: z }); setPick(null); setMeasured(null); }}
          init={offer ? { zone: (offer.zone ?? undefined) as ZoneKey | undefined, area: areaDoubt(offer) ? null : offer.area_m2, streetW: offer.street_w } : undefined} />
        </div>
      )}
      {draft && (
        <OfferForm ar={ar} at={draft} districtId={draft.did} district={draft.did ? name(byId.get(draft.did)!.properties) : null} init={draft.init}
          onSave={off.add} onClose={() => setDraft(null)} />
      )}
      {(distOff != null || spot) && !offer && !pick && !draft && (() => {
        const list = off.offers.filter((o) => o.status === 'open' && (spot ? spot.includes(o.id) : (o.district_id === distOff || o.map_district_id === distOff) && passes(o)));
        if (spot) list.sort((a, b) => (a.price_sar || Infinity) - (b.price_sar || Infinity));
        const did = distOff ?? list[0]?.district_id ?? null;
        const dp = did ? byId.get(did)?.properties : undefined;
        return (
          <div className="ppanel olist" role="dialog" aria-label={ar ? 'عروض الحي' : 'District offers'}>
            <button className="x" onClick={() => setDistOff(null)} aria-label={ar ? 'إغلاق' : 'Close'}>×</button>
            <div className="fchip off"><i />{ar ? 'عروض البيع' : 'Offers for sale'}</div>
            <h3>{dp ? name(dp) : ''} · {n0(list.length)} {ar ? (spot ? 'عروض في هذا الموقع' : 'عرض') : spot ? 'offers on this spot' : 'offers'}</h3>
            {dp?.med != null && <p className="note">{ar ? `وسيط صفقات الحي المسجلة ${n0(dp.med)} ر.س/م² (كل الأنواع والمواقع، ${P})` : `District recorded-deal median ${n0(dp.med)} SAR/m² (all types and positions, ${P})`}</p>}
            {did && <LandPrices land={land} did={did} at={null} ar={ar} />}
            <ul className="olist-ul">
              {list.slice(0, 60).map((o) => {
                const ppm = offerPpm(o);
                const rl = rulesLine(o, ar);
                return (
                  <li key={o.id}><button type="button" onClick={() => setOffSel(o.id)}>
                    <b>{o.title}</b>
                    <span dir="auto">{o.price_sar ? `${n0(o.price_sar)} ${ar ? 'ر.س' : 'SAR'}` : '–'} · {o.area_m2 ? (areaDoubt(o) ? (ar ? 'المساحة غير مؤكدة' : 'area unconfirmed') : `${n0(o.area_m2)} ${ar ? 'م²' : 'm²'}`) : '–'}{ppm ? ` · ${n0(ppm)} ${ar ? 'ر.س/م²' : 'SAR/m²'}` : ''}</span>
                    {(() => { const fl = factsLine(o, ar); return fl ? <span className="fl">{fl}</span> : null; })()}
                    {locKind(o) !== 'pin' && locKind(o) !== 'manual' && <span className="nopin">{ar ? 'لم يُحدد موقعه بعد' : 'Not pinned yet'}</span>}
                    {rl && <span className="rl">{ar ? 'نظام البناء: ' : 'Building rules: '}{rl}</span>}
                  </button></li>
                );
              })}
            </ul>
            {did && <Link className="btn" href={`/offers?district=${did}`}>{ar ? 'كل عروض الحي مع الفلاتر' : 'All district offers with filters'}</Link>}
          </div>
        );
      })()}
      {project && !offer && !pick && !draft && <ProjectCard p={project} ar={ar} onClose={() => setProjSel(null)} />}
      {offer && !pick && !draft && (
        <OfferCard key={offer.id} o={offer} ar={ar} district={(() => { const p = byId.get(offer.district_id ?? offer.map_district_id ?? -1)?.properties; return p ? name(p) : null; })()} med={medOf(offer.district_id) ?? medOf(offer.map_district_id ?? null)} onClose={() => setOffSel(null)}
          onStatus={(st) => off.setStatus(offer.id, st)} onLocate={() => startLocate(offer.id)} onRemove={() => { off.remove(offer.id); setOffSel(null); }}
          onCheck={() => { const p = offer.district_id ? byId.get(offer.district_id)?.properties : undefined; if (offer.lng == null || offer.lat == null) return; const at = { lng: offer.lng, lat: offer.lat, did: offer.district_id, district: p ? name(p) : null, med: p?.med ?? null }; import('@/lib/axes').then(({ plotAxes }) => setPick({ ...at, axes: plotAxes(at.lng, at.lat) })); }} />
      )}

      {/* card of the selected district (desktop) */}
      {showCard && s && (
        <div className="fcard" role="dialog" aria-label={name(s)}>
          <button className="x" onClick={close} aria-label={ar ? 'إغلاق' : 'Close'}>×</button>
          <div className="fchip"><i />{ar ? 'صفقات وزارة العدل المسجلة' : 'Registered MoJ deeds'}</div>
          <h3>{name(s)}</h3>
          <div className="fprice"><b>{n0(s.res)}</b> <span>{ar ? 'ر.س/م² وسيط السكني' : 'SAR/m² residential median'}</span>
            <em className={(s.mom ?? 0) >= 0 ? 'pos' : 'neg'}><bdi dir="ltr">{pc(s.mom)}</bdi></em></div>
          <div className="fsub">{s.com != null ? (ar ? `التجاري ${n0(s.com)} ر.س/م² من ${n0(s.com_n)} صفقة` : `Commercial ${n0(s.com)} SAR/m² from ${n0(s.com_n)} deals`) : (ar ? 'التجاري: أقل من 5 صفقات' : 'Commercial: fewer than 5 deals')}</div>
          <div className="fsub">{ar ? `${P} · مقابل ${PP}` : `${P} · vs ${PP}`}</div>
          <div className="fstats">
            <span><b>{n0(s.deals)}</b>{ar ? 'صفقة' : 'deals'}</span>
            <span><b>{mn(s.val)}</b>{ar ? 'ر.س قيمة' : 'SAR value'}</span>
            <span><b>{s.score ?? '–'}</b>{ar ? 'من 10' : 'of 10'}</span>
          </div>
          <LandPrices land={land} did={s.id} at={null} ar={ar} line />
          <Src k="calc" ar={ar} via={via} />
          <div className="flast">
            <div className="fl">{ar ? 'آخر صفقة مسجلة' : 'Latest recorded deal'}</div>
            {deals == null ? <div className="skel" style={{ height: 34 }} /> : latest ? (
              <div className="fv"><b>{(latest.price_sar / 1e6).toFixed(2)}</b> {ar ? 'مليون ر.س' : 'SAR m'} · {n0(latest.area_m2)} {ar ? 'م²' : 'm²'} · <bdi dir="ltr">{latest.deal_date}</bdi></div>
            ) : <div className="fv">{ar ? 'لا صفقات مسجلة.' : 'No recorded deals.'}</div>}
            {latest && <Src k="moj" ar={ar} how={ar ? `صك ${latest.ref}` : `deed ${latest.ref}`} />}
          </div>
          <div className="fact">
            <button className="btn" onClick={() => setSheet(true)}>{ar ? 'كل التفاصيل' : 'Full details'}</button>
            <Link className="btn ghost" href={`/transactions?district=${s.id}`}>{ar ? 'الصفقات' : 'Deals'}</Link>
          </div>
        </div>
      )}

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
                <div style={{ display: 'flex', gap: 6 }}>
                  {!mobile && <button className="x" onClick={() => setSheet(false)} aria-label={ar ? 'تصغير' : 'Collapse'} title={ar ? 'تصغير' : 'Collapse'}>–</button>}
                  <button className="x" onClick={() => { close(); setSheet(false); }} aria-label={ar ? 'إغلاق' : 'Close'}>×</button>
                </div>
              </div>
              <div className="kgrid">
                <div className="k"><div className="l">{ar ? `وسيط السكني، ${P}` : `Residential median, ${P}`}</div><div className="v">{n0(s.res)}</div><div className="u">{ar ? `ر.س/م² · ${n0(s.res_n)} صفقة` : `SAR/m² · ${n0(s.res_n)} deals`}</div></div>
                <div className="k"><div className="l">{ar ? `وسيط التجاري، ${P}` : `Commercial median, ${P}`}</div><div className="v">{n0(s.com)}</div><div className="u">{ar ? `ر.س/م² · ${n0(s.com_n)} صفقة` : `SAR/m² · ${n0(s.com_n)} deals`}</div></div>
                <div className="k"><div className="l">{ar ? `تغير السكني مقابل ${PP}` : `Residential vs ${PP}`}</div><div className={`v ${(s.mom ?? 0) >= 0 ? 'pos' : 'neg'}`}><bdi dir="ltr">{pc(s.mom)}</bdi></div></div>
                <div className="k"><div className="l">{ar ? `الصفقات، ${P}` : `Deals, ${P}`}</div><div className="v">{n0(s.deals)}</div></div>
                <div className="k"><div className="l">{ar ? `القيمة، ${P}` : `Value, ${P}`}</div><div className="v">{mn(s.val)}</div><div className="u">{ar ? 'ر.س' : 'SAR'}</div></div>
                <div className="k"><div className="l">{ar ? 'تغير النشاط' : 'Activity'}</div><div className={`v ${(s.act ?? 0) >= 0 ? 'pos' : 'neg'}`}><bdi dir="ltr">{pc(s.act)}</bdi></div></div>
                <div className="k"><div className="l">{ar ? 'نقاط الفرصة' : 'Points'}</div><div className="v">{s.score ?? '–'}</div><div className="u">{ar ? 'من 10' : 'of 10'}</div></div>
              </div>
              <LandPrices land={land} did={s.id} at={null} ar={ar} open />
              <Src k="calc" ar={ar} how={ar ? 'النقاط منهجية المنصة وليست بيانات رسمية' : 'the points are a platform method, not official data'} via={via} />
              <div>
                <div className="eyebrow" style={{ marginBottom: 6 }}>{ar ? 'الوسيط السنوي ر.س/م²، كل الأنواع' : 'Median by year, SAR/m², all types'}</div>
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
                        <span className="dd"><bdi dir="ltr">{d.deal_date}</bdi> · {clsName(d.property_class, ar)} · {n0(d.area_m2)} {ar ? 'م²' : 'm²'}</span>
                        <span className="dp"><b>{(d.price_sar / 1e6).toFixed(2)}</b> {ar ? 'مليون ر.س' : 'SAR m'} · {n0(d.price_per_m2 ?? (d.area_m2 > 0 ? d.price_sar / d.area_m2 : null))} {ar ? 'ر.س/م²' : 'SAR/m²'}</span>
                      </Link>
                    ))}
                  </div>
                )}
                <p className="note">{ar ? 'ملفات وزارة العدل لا تتضمن موقع القطعة، لذلك يقف الدبوس داخل حدود الحي وليس على قطعة بعينها.' : 'Ministry files carry no plot location, so each pin sits inside its district boundary, not on a specific plot.'}</p>
              </div>
              <div className="mact">
                <Link className="btn" href={`/transactions?district=${s.id}`}>{ar ? 'الصفقات المقارنة' : 'Comparables'}</Link>
                <Link className="btn ghost" href={`/opportunities?d=${s.id}`}>{ar ? 'تفاصيل النقاط' : 'Points in detail'}</Link>
                {(s.res ?? s.med) != null && <Link className="btn ghost" href={`/feasibility?land=${Math.round((s.res ?? s.med)!)}&did=${s.id}`}>{ar ? 'دراسة جدوى' : 'Feasibility'}</Link>}
              </div>
              <p className="note">{s.score == null
                ? (ar ? 'لا نقاط لهذا الحي: إما أنه خارج أعلى 60 حياً قيمة، أو أن صفقاته المقارنة أقل من 50 في السنة.' : 'No points: the district is outside the top 60 by value, or has fewer than 50 comparable deals a year.')
                : (ar ? 'خمسة أسئلة: السعر والبيع والطلب والإيجار والموقع، لكل منها نقطتان كحد أقصى. لا تشمل نظام البناء والمعروض الجديد.' : 'Five questions: price, sales, demand, rent and place, up to 2 points each. Building rules and new supply are not covered.')}</p>
            </>
          ) : (
            <>
              <div className="mph">
                <div>
                  <div className="eyebrow">{ar ? 'الأعلى حسب' : 'Top by'}</div>
                  <h2>{cur.l}</h2>
                </div>
                <button className="x" onClick={() => setSheet(false)} aria-label={ar ? 'إغلاق' : 'Close'}>×</button>
              </div>
              <ol className="toplist">
                {top.map((f, i) => (
                  <li key={f.id}><button onClick={() => setSel(f.id)}>
                    <span className="rk">{i + 1}</span><span className="nm">{name(f.properties)}</span><span className="num">{cur.fmt(f.properties)}</span>
                  </button></li>
                ))}
              </ol>
              <p className="note">{ar ? 'اضغط على أي دبوس أو حي في الخريطة لعرض أدلته.' : 'Tap any pin or district on the map to see its evidence.'}</p>
            </>
          )}
          <details className="fdet"><summary>{ar ? 'المصادر' : 'Sources'}</summary><p className="note msrc">{ar
            ? 'المصادر: صفقات وزارة العدل (أ)؛ حدود الأحياء من نسخة غير رسمية لبيانات العنوان الوطني (ج)، وليست حدوداً رسمية؛ الصور وأسماء الشوارع من Esri؛ المباني من OpenStreetMap؛ حدود القطع تقدير المنصة من بيانات OpenStreetMap وOverture وMicrosoft المفتوحة؛ نطاقات البناء من أطلس المخطط المحلي (أمانة جدة 1445هـ).'
            : 'Sources: MoJ deeds (A); district boundaries from an unofficial copy of National Address data (C), not official borders; imagery and street names by Esri; buildings from OpenStreetMap; plot lines are estimated by the platform from open OpenStreetMap, Overture and Microsoft data; building zones from the Local Plan Atlas (Jeddah Municipality, 1445H).'}</p></details>
        </aside>
      )}
      </div>

      {/* what the map is showing, under it */}
      <div className="mfoot">
        {zones && <div className="mzones">
          <p role="status">{zoneSel ? <>{ar ? 'الأطلس يرسم هذا الموقع: ' : 'The Atlas shows this spot as: '}<b>{atlasText(zoneSel, ar) || (ar ? 'بلا لون (شارع أو خارج اللوحات)' : 'no colour (a street, or outside its maps)')}</b></> : ar ? 'اضغط أي مكان لتعرف نطاقه. الشريط على الشارع هو النطاق التجاري.' : 'Tap anywhere to see its zone. A band along a street is the commercial zone.'}</p>
          <ul>{[4, 23, 5, 6].map((k) => <li key={`s${k}`}><i style={{ background: ATLAS_STRIP[k].color }} />{ATLAS_STRIP[k].code} {ar ? ATLAS_STRIP[k].ar : ATLAS_STRIP[k].en}</li>)}
            {[1, 2, 3, 7].map((k) => <li key={k}><i style={{ background: ATLAS_AREA[k].color }} />{ATLAS_AREA[k].code} {ar ? ATLAS_AREA[k].ar : ATLAS_AREA[k].en}</li>)}</ul>
          <details className="fdet"><summary>{ar ? 'بقية الألوان ودقة الأطلس' : 'Other colours and how exact this is'}</summary>
            <ul>{Object.keys(ATLAS_AREA).map(Number).filter((k) => ![1, 2, 3, 7].includes(k)).map((k) => <li key={k}><i style={{ background: ATLAS_AREA[k].color }} />{ar ? ATLAS_AREA[k].ar : ATLAS_AREA[k].en}</li>)}</ul>
            <p className="mexp">{ar ? 'مقروءة من ألوان خرائط أطلس المخطط المحلي (أمانة جدة 1445هـ) بعد مطابقتها على الشوارع: نحو 10 م في أغلب المدينة، وحتى 40 م في طيبة والجنوب والمليساء. ثول غير مشمولة. تصلح لمعرفة النطاق ولا تصلح حدوداً دقيقة للقطع.' : 'Read from the colours of the Local Plan Atlas maps (Jeddah Municipality, 1445H) after matching them to the streets: about 10 m in most of the city, up to 40 m in Taibah, the south and Al Mulaysa. Thuwal is not covered. Good for finding the zone, not for exact plot borders.'}</p></details>
        </div>}
        {plotsOn && !far && <div className="mplot" role="status">
          {plotSel && <p><b>{plotSel.k === 1 ? (ar ? 'قطعة مبنية' : 'Built plot') : plotSel.k === 2 ? (ar ? 'قطعة مقدّرة من قياس القطع المجاورة' : 'Plot estimated from its neighbours\u2019 size') : ar ? 'مساحة غير مقسّمة، قد تضم أكثر من قطعة' : 'Undivided area, may hold several plots'}</b> · {ar ? `مساحة تقديرية ${n0(plotSel.area)} م²` : `estimated area ${n0(plotSel.area)} m²`}
            {byId.get(plotSel.did) && <button type="button" onClick={() => openDistrict(plotSel.did)}>{mode === 'offers' ? (ar ? `عروض ${name(byId.get(plotSel.did)!.properties)}` : `Offers in ${name(byId.get(plotSel.did)!.properties)}`) : ar ? `بيانات ${name(byId.get(plotSel.did)!.properties)}` : `${name(byId.get(plotSel.did)!.properties)} figures`}</button>}</p>}
          <p className="mexp">{ar ? 'حدود القطع تقديرية من الشوارع والمباني، وليست حدود الصك. اضغط على قطعة لترى مساحتها.' : 'Plot lines are estimated from streets and buildings, not deed borders. Tap a plot to see its area.'}</p>
        </div>}
        {!clean && !zones && (
        <div className="mlegend">
          <div className="lt">{cur.l}<span>{cur.div ? (ar ? `${P} مقابل ${PP}` : `${P} vs ${PP}`) : P}</span></div>
          <div className="lbar" dir="ltr">{ramp.map((c) => <i key={c} style={{ background: c }} />)}</div>
          <div className="lticks" dir="ltr">{breaks.map((b, i) => <span key={i} style={{ left: `${(i + 1) * 20}%` }}>{cur.div ? pc(b) : n0(b)}</span>)}</div>
          <div className="lnone"><i />{ar ? 'لا صفقات كافية' : 'Not enough deals'}</div>
        </div>
      )}
        {showPins && mode === 'deals' && <p className="mexp">{metric === 'dpq'
          ? (ar ? 'من بعيد: مجموع صفقات الأحياء المتجاورة. قرّب لترى كل حي.' : 'From afar: total deals of neighbouring districts. Zoom in to see each one.')
          : (ar ? 'من بعيد: متوسط الأحياء المتجاورة مرجّح بعدد الصفقات. قرّب لترى كل حي.' : 'From afar: average of neighbouring districts, weighted by deals. Zoom in to see each one.')}</p>}
        {mode === 'offers' && <div className="ofsum" role="status">
          <b>{!off.loaded ? (ar ? 'جارٍ تحميل العروض…' : 'Loading offers…') : shownN || projShown.length ? (ar ? `${n0(shownN)} عرض على الخريطة` : `${n0(shownN)} offers on the map`) : ar ? 'لا عروض بهذه الفلاتر' : 'No offers match'}</b>
          {shownN > 0 && <span>{averages
            ? (() => { const t = OTYPES.find((x) => x.k === avgType)!; return ar ? `السعر المتوسط (الوسيط) للمتر المطلوب بالريال: ${t.ars}${oneType ? '' : '، والعدد لكل الأنواع'}. قرّب لترى كل إعلان.` : `Middle (median) asking price per m², SAR: ${t.ens}${oneType ? '' : '; the count covers all types'}. Zoom in to see each ad.`; })()
            : ar ? <><i>+12</i> عروض أخرى قريبة، اضغط لتقترب منها</> : <><i>+12</i> more ads close by, tap to move in</>}</span>}
        </div>}
        {mode === 'offers' && <div className="mreal" role="group" aria-label={ar ? 'شكل الخريطة' : 'Map look'}>
          {real && far && <button type="button" className="go" onClick={toBuildings}>{ar ? 'اقترب لترى المباني' : 'Move in to see buildings'}</button>}
          <span>
            <button type="button" aria-pressed={base === 'sat' || base === 'satl'} onClick={() => pickBase('sat')}>{ar ? 'قمر صناعي' : 'Satellite'}</button>
            <button type="button" aria-pressed={base === 'light'} onClick={() => pickBase('light')}>{ar ? 'بيضاء' : 'Plain'}</button>
            <button type="button" aria-pressed={real} onClick={() => pickBase('real')}>{ar ? 'واقعية 3D' : 'Real 3D'}</button>
          </span>
        </div>}
      </div>

      {/* overlay widgets */}
      {wid && (
        <div className="mwid">
          {q8.length > 0 && <SalesWidget pts={q8} ar={ar} />}
          {mix.length > 0 && <MixWidget mix={mix} ar={ar} P={P} />}
        </div>
      )}

    </div>
  );
}
