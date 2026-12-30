'use client';
import { mapsUrl, type PlaceAnswer } from '@/lib/place';
import { streetAr } from './engine/names.js';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Src from '@/components/Src';
import { OfferCard, areaDoubt, locKind, offerPpm, useOffers, type Offer } from '@/app/map/Offers';
import PlotPanel, { type PlotPick } from '@/app/map/PlotPanel';
import { measureOf, type Measured } from '@/app/map/Measure';
import { findDistricts } from '@/lib/districtName';
import { mn, n0, pct } from '@/lib/format';
import type { Flight, Hour, Hud, Target } from './engine/index.js';
import Ruler from './Ruler';
import Throttle from './Throttle';
import Where from './Where';

export type FlyDistrict = { id: number; ar: string; en: string; deals: number | null; val: number | null; med: number | null; res: number | null; com: number | null; com_n: number; mom: number | null; lng: number; lat: number; rings: [number, number][][] };
type Mode = 'offers' | 'deals';
/** what the person is looking for; shops are the commercial ads that are not offices or warehouses */
type Want = 'all' | 'apartment' | 'building' | 'villa' | 'land' | 'shop';
const WANTS: [Want, string, string][] = [['all', 'الكل', 'All'], ['apartment', 'شقة', 'Apartment'], ['building', 'عمارة', 'Building'], ['villa', 'فيلا', 'Villa'], ['land', 'أرض', 'Land'], ['shop', 'محل تجاري', 'Shop']];
const wanted = (o: Offer, w: Want) => w === 'all' || (w === 'shop' ? o.ptype === 'commercial' && !/^\s*(مكتب|مستودع)/.test(o.title) : o.ptype === w);
type Deed = { ref: string; deal_date: string; property_class: string; area_m2: number; price_sar: number; price_per_m2: number | null; is_valid_for_pricing: boolean };

const TYPES: Record<string, [string, string, string]> = { apartment: ['#FBF6EA', 'شقة', 'Apartment'], land: ['#D4AF61', 'أرض', 'Land'], villa: ['#1E8A4C', 'فيلا', 'Villa'], building: ['#C08457', 'عمارة', 'Building'], floor: ['#A9D8B4', 'دور سكني', 'Floor'], commercial: ['#C9523A', 'تجاري', 'Commercial'] };
const typeOf = (o: Offer) => TYPES[o.ptype ?? ''] ?? ['#9AA59A', 'عقار', 'Property'];
const money = (v: number | null, ar: boolean) => (!v ? '' : v >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')}${ar ? ' مليون' : 'M'}` : `${Math.round(v / 1e3)}${ar ? ' ألف' : 'K'}`);
const inRing = (x: number, y: number, r: [number, number][]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** letters only, so SOUL'S is found as souls, and أ as ا */
const plain = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^a-z0-9\u0621-\u064a]/g, '');
/** a street's name without the word for street */
const bare = (s: string) => s.replace(/^(شارع|طريق|ممر|جادة)\s+/, '').replace(/\s+(street|road|st|rd)\.?$/i, '');
type Street = [lng: number, lat: number, rank: number, ar: string, en: string];
/** a place pasted as "21.59, 39.11" or as a full Google Maps link */
const placeIn = (s: string): [number, number] | null => { const n = '(-?\\d{1,2}\\.\\d+)', m = s.match(new RegExp(`!3d${n}!4d${n}`)) ?? s.match(new RegExp(`${n}\\s*(?:,|%2C|،|\\s)\\s*\\+?${n}`, 'i')); if (!m) return null; const a = Number(m[1]), b = Number(m[2]), [lat, lng] = a > 30 ? [b, a] : [a, b]; return lat > 20.9 && lat < 22.4 && lng > 38.8 && lng < 39.7 ? [lng, lat] : null; };
const HOURS: [Hour, string, string][] = [['now', 'وقت جدة الآن', 'Jeddah time now'], ['day', 'النهار', 'Day'], ['sunset', 'الغروب', 'Sunset'], ['night', 'الليل', 'Night']];

/** A falcon flown over Jeddah: it aims at an offer, a plot for sale or a district's deals, and opens the details on arrival. */
export default function FalconClient({ ar, ds, cur, prev }: { ar: boolean; ds: FlyDistrict[]; cur: string; prev: string }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const off = useOffers();
  const stage = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), tags = useRef<HTMLDivElement>(null), stick = useRef<HTMLDivElement>(null);
  const fly = useRef<Flight | null>(null);
  const [state, setState] = useState<'load' | 'on' | 'fail'>('load');
  const [mode, setMode] = useState<Mode>('offers'), [want, setWant] = useState<Want>('all'), [hour, setHour] = useState<Hour>('now');
  const [aim, setAim] = useState<Target | null>(null), [goal, setGoal] = useState<Target | null>(null), [at, setAt] = useState<Target | null>(null);
  const [hud, setHud] = useState<Hud | null>(null), [fade, setFade] = useState(false), [info, setInfo] = useState(false), [hint, setHint] = useState(true);
  const [made, setMade] = useState(false);
  const [find, setFind] = useState(''), [msg, setMsg] = useState('');
  const [pick, setPick] = useState<PlotPick | null>(null), [line, setLine] = useState<Measured | null>(null), [noLine, setNoLine] = useState(false);
  const [own, setOwn] = useState<Measured | null>(null), [rule, setRule] = useState(false);
  const [home, setHome] = useState<'photo' | 'estimate' | null>(null);
  const byId = useMemo(() => new Map(ds.map((d) => [d.id, d])), [ds]);
  const offers = useMemo(() => new Map(off.offers.map((o) => [o.id, o])), [off.offers]);
  const name = useCallback((d: { ar: string; en: string }) => (ar ? d.ar : d.en), [ar]);

  // only ads whose place is confirmed: a pin the advertiser set, or one the team placed
  const targets = useMemo<Record<Mode | 'every', Target[]>>(() => {
    const pins = off.offers.filter((o) => o.status === 'open' && o.lng != null && o.lat != null && (locKind(o) === 'pin' || locKind(o) === 'manual'));
    const t = (o: Offer): Target => { const k = typeOf(o), p = money(o.price_sar, ar), ppm = offerPpm(o); return { id: `o:${o.id}`, kind: 'offer', type: o.ptype, lot: o.ptype === 'apartment' || o.ptype === 'floor' ? o.area_ad : o.area_m2, lng: o.lng!, lat: o.lat!, color: k[0], label: p || (ar ? k[1] : k[2]), sub: [ar ? k[1] : k[2], ppm && o.ptype === 'land' ? `${n0(ppm)} ${ar ? 'ر.س/م²' : 'SAR/m²'}` : o.area_m2 && !areaDoubt(o) ? `${n0(o.area_m2)} ${ar ? 'م²' : 'm²'}` : ''].filter(Boolean).join(' · ') }; };
    return {
      every: pins.map(t), offers: pins.filter((o) => wanted(o, want)).map(t),
      deals: ds.filter((d) => d.deals).map((d) => ({ id: `d:${d.id}`, kind: 'deals', lng: d.lng, lat: d.lat, color: '#7FD6A0', label: name(d), sub: `${n0(d.deals)} ${ar ? 'صفقة' : 'deals'} · ${ar ? 'سكني' : 'homes'} ${n0(d.res)} ${ar ? 'ر.س/م²' : 'SAR/m²'}` })),
    };
  }, [off.offers, ds, ar, name, want]);

  useEffect(() => {
    let dead = false, f: Flight | null = null;
    const q = new URLSearchParams(location.search), d = byId.get(Number(q.get('d')));
    (async () => {
      const { createFlight } = await import('./engine/index.js'); if (dead || !host.current || !tags.current) return;
      f = await createFlight({
        host: host.current, tags: tags.current, ar, units: ar ? { km: 'كم', m: 'م' } : undefined,
        assets: { buildings: '/geo/jeddah-buildings.bin', falcon: '/falcon/falcon.glb', feathers: '/falcon/feathers.png', names: '/geo/jeddah-names.json', roads: '/geo/jeddah-roads.json', lanes: '/geo/jeddah-lanes.bin', plots: `${location.origin}/geo/jeddah-plots.pmtiles?v=2` },
        // every flight sets out from the edge of SOUL'S roof, above King Road; the place is a fallback
        start: { roof: 'souls', lng: 39.12522, lat: 21.57624, yaw: -1.134, alt: 80, hour: 'now' },
        on: {
          aim: (t) => setAim(t), goal: (t) => { setGoal(t); setAt(null); }, arrive: (t) => { setAim(t); setAt(t); setHint(false); }, hud: setHud,
          ready: () => setState('on'), jump: () => { setFade(true); setTimeout(() => setFade(false), 420); }, error: () => {}, lost: () => setState('fail'),
        },
      });
      if (dead) { f.dispose(); return; } fly.current = f; if (d) setMode('deals'); setMade(true);
    })().catch(() => { if (!dead) setState('fail'); });
    return () => { dead = true; fly.current = null; f?.dispose(); };
    // the flight is made once; everything else is handed to it below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (made) fly.current?.setTargets(targets[mode], targets.every); }, [made, targets, mode]);
  useEffect(() => { if (made) fly.current?.setHour(hour); }, [made, hour]);
  // which streets are commercial axes, by the city's own building-rules document
  useEffect(() => { if (!made) return; import('@/lib/axes').then(({ nearAxes }) => fly.current?.setTrade((lng, lat) => nearAxes(lng, lat, () => 40).length > 0)).catch(() => {}); }, [made]);

  // a link to one offer or one district flies straight there
  const linked = useRef(false);
  useEffect(() => {
    if (!made || linked.current) return; const q = new URLSearchParams(location.search), o = q.get('o'), d = q.get('d');
    if (d && byId.has(Number(d))) { linked.current = true; const t = targets.deals.find((x) => x.id === `d:${Number(d)}`); if (t) fly.current?.go(t); return; }
    if (!o) { linked.current = true; return; } if (!off.loaded) return; linked.current = true;
    const m: Mode = 'offers', t = targets[m].find((x) => x.id === `o:${o}`); if (t) { setMode(m); fly.current?.setTargets(targets[m], targets.every); fly.current?.go(t); } else setMsg(ar ? 'هذا العرض بلا موقع مؤكد، فلا يمكن الطيران إليه.' : 'This offer has no confirmed place, so there is nowhere to fly to.');
  }, [made, off.loaded, targets, offers, byId, ar]);

  // in flight, keep the falcon above the place panel and the buttons
  useEffect(() => { if (made && !at) fly.current?.setInset(0, Math.round((stage.current?.clientHeight ?? 700) * 0.09)); }, [made, at]);

  // on arrival: light the edge of the plot, and get what the plot check needs
  useEffect(() => {
    setPick(null); setLine(null); setNoLine(false); setHome(null); setOwn(null); setRule(false); const f = fly.current; if (!f) return; let live = true;
    if (!at) { f.setOutline(null); return; }
    const big = window.innerWidth > 700, h = stage.current?.clientHeight ?? 700; f.setInset(big ? -190 : 0, big ? 0 : Math.round(h * 0.15));
    if (at.kind === 'place' || at.kind === 'stop') { f.setInset(0, 0); return; }
    if (at.kind === 'deals') return;
    setHome(f.homeOf(at.id));
    (async () => {
      const [{ plotAt }, { plotAxes }] = await Promise.all([import('./engine/plot.js'), import('@/lib/axes')]);
      if (at.kind === 'spot' && live) setPick(spot(at.lng, at.lat, plotAxes(at.lng, at.lat)));
      const ring = await plotAt(`${location.origin}/geo/jeddah-plots.pmtiles?v=2`, at.lng, at.lat).catch(() => null); if (!live) return;
      if (ring) { fly.current?.setOutline(ring); setLine({ ...measureOf({ pts: ring, kind: 'area' }), est: true }); } else setNoLine(true);
    })().catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  const spot = (lng: number, lat: number, axes: PlotPick['axes']): PlotPick => { const d = ds.find((x) => x.rings.some((r) => inRing(lng, lat, r))); return { lng, lat, did: d?.id ?? null, district: d ? name(d) : null, med: d?.med ?? null, axes }; };

  // steering: drag anywhere on the view, or the arrow keys
  useEffect(() => {
    const el = host.current; if (!el) return; let id = -1, x0 = 0, y0 = 0; const keys = new Set<string>(); const lim = (v: number) => Math.max(-1, Math.min(1, v));
    const show = (on: boolean, dx = 0, dy = 0) => { const s = stick.current; if (!s) return; const b = el.getBoundingClientRect(); s.hidden = !on; if (on) { s.style.left = `${x0 - b.left}px`; s.style.top = `${y0 - b.top}px`; (s.firstChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`; } };
    let tap = 0; const down = (e: PointerEvent) => { if (id !== -1 || e.button) return; if (e.timeStamp - tap < 320 && Math.hypot(e.clientX - x0, e.clientY - y0) < 40) { fly.current?.halt(); tap = 0; } else tap = e.timeStamp; /* two quick taps stop it */ id = e.pointerId; x0 = e.clientX; y0 = e.clientY; el.setPointerCapture(id); };
    const move = (e: PointerEvent) => { const f = fly.current; if (e.pointerId !== id || !f) return; let dx = e.clientX - x0, dy = e.clientY - y0; const l = Math.hypot(dx, dy); if (l < 8) return; if (l > 62) { dx *= 62 / l; dy *= 62 / l; } show(true, dx, dy); setHint(false); f.input.x = lim(dx / 56); f.input.y = lim(-dy / 56); };
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; show(false); if (fly.current) { fly.current.input.x = 0; fly.current.input.y = 0; } };
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest('input,textarea,select,button,a,.ppanel');
    const apply = () => { const f = fly.current; if (!f) return; const k = (...a: string[]) => (a.some((c) => keys.has(c)) ? 1 : 0); f.input.x = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA'); f.input.y = k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS'); f.input.boost = !!k('ShiftLeft', 'ShiftRight'); };
    const kd = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return; if (/^(Arrow|Key[WASD]$|Space$|Shift(Left|Right)$)/.test(e.code)) { e.preventDefault(); if (e.code === 'Space' && !e.repeat) { fly.current?.halt(); setHint(false); return; } keys.add(e.code); setHint(false); apply(); } else if (e.code === 'KeyN') fly.current?.next(); else if (e.code === 'KeyX') fly.current?.halt(); else if (e.code === 'Escape') fly.current?.release(); };
    const ku = (e: KeyboardEvent) => { if (keys.delete(e.code)) apply(); }, blur = () => { keys.clear(); apply(); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); };
  }, []);

  const matches = useMemo(() => (find.trim() ? findDistricts(find, ds).slice(0, 6) : []), [find, ds]);
  // named buildings too: the ones with their real shape first
  const spots = useMemo(() => { const k = plain(find); if (k.length < 2 || !made) return []; return (fly.current?.places ?? []).filter((p) => plain(p.en).includes(k) || plain(p.ar).includes(k)).sort((a, b) => b.rank - a.rank).slice(0, 5); }, [find, made]);
  // streets of the open map, fetched the first time someone searches
  const [streets, setStreets] = useState<Street[]>([]), asked = useRef(false);
  useEffect(() => { if (!find || asked.current) return; asked.current = true; fetch('/geo/jeddah-streets.json').then((r) => r.json()).then((l: Street[]) => setStreets(l.map((s) => { const n = streetAr(s[3] || s[4]); return [s[0], s[1], s[2], /[\u0600-\u06ff]/.test(n) ? n : s[3], s[4]] as Street; }))).catch(() => { asked.current = false; }); }, [find]);
  const roads = useMemo(() => {
    const k = plain(bare(find.trim())); if (k.length < 3) return []; const at_ = (n: string) => { const p = plain(bare(n)); const also = /\((.+)\)/.exec(n); return !n ? 9 : p === k || (also && plain(bare(also[1])) === k) ? 0 : p.startsWith(k) ? 1 : p.includes(k) ? 2 : 9; };
    return streets.map((s) => ({ s, r: Math.min(at_(s[3]), at_(s[4])) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r || b.s[2] - a.s[2]).slice(0, 5);
  }, [find, streets]);
  /** to the middle of the district itself, whatever the falcon is looking for */
  const flyTo = (d: FlyDistrict) => fly.current?.go({ id: `d:${d.id}`, kind: 'deals', lng: d.lng, lat: d.lat, color: '#7FD6A0', label: name(d), sub: '', quick: true });
  // everything the typed words could mean, the closest name first
  const results = useMemo(() => {
    const k = plain(find), rank = (...n: string[]) => Math.min(...n.map(plain).map((x) => (x === k ? 0 : x.startsWith(k) ? 1 : 2)));
    return [...matches.map((d) => ({ key: `d${d.id}`, name: name(d), kind: T('حي', 'district'), r: matches.length === 1 ? 0 : rank(d.ar, d.ar.replace(/^(حي\s+)?ال/, ''), d.en), go: () => flyTo(d) })),
      ...spots.map((p) => ({ key: `p${p.lng},${p.lat}`, name: ar ? p.ar : p.en, kind: p.shaped ? T('بشكله المعروف', 'real shape') : T('مبنى', 'building'), r: rank(p.ar, p.en) - (p.shaped ? 0.5 : 0), go: () => fly.current?.visit(p) })),
      ...roads.map(({ s, r }) => { const d = ds.find((x) => x.rings.some((g) => inRing(s[0], s[1], g))), n = (ar ? s[3] || s[4] : s[4] || s[3]); return { key: `s${s[0]},${s[1]}`, name: n, kind: d ? `${T('شارع', 'street')} · ${name(d)}` : T('شارع', 'street'), r: r + (/^\s*(شارع|طريق)\s/.test(find) ? -0.6 : 0.1), go: () => fly.current?.go({ id: `s:${s[0]},${s[1]}`, kind: 'place', lng: s[0], lat: s[1], label: n, color: '#7FD6A0', quick: true }) }; })].sort((a, b) => a.r - b.r).slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, spots, roads, find, ar]);
  const pinned = useMemo(() => placeIn(find), [find]);
  const take = (go: () => void) => { setFind(''); setMsg(''); setHint(false); (document.activeElement as HTMLElement | null)?.blur(); go(); };
  const toPin = (p: [number, number]) => fly.current?.go({ id: `spot:${p[0]},${p[1]}`, kind: 'spot', lng: p[0], lat: p[1], label: T('الموقع', 'the place'), color: '#7FD6A0', quick: true });
  /** a short link says nothing by itself: our own server follows it to the full address and reads the pin there */
  const unfold = async () => {
    setMsg(T('نقرأ الموقع من الرابط…', 'Reading the place from the link…')); const a = await fetch(`/api/place?src=google&q=${encodeURIComponent(find.trim())}`).then((r) => r.json()).catch(() => ({ error: 'busy' })) as PlaceAnswer;
    if ('places' in a && a.places[0]) { const p = a.places[0]; take(() => toPin([p.lng, p.lat])); return; }
    const e = 'error' in a ? a.error : 'busy'; setMsg(e === 'outside' ? T('هذا الموقع خارج جدة.', 'That place is outside Jeddah.') : e === 'busy' ? T('تعذرت قراءة الرابط الآن. حاول مرة أخرى.', 'The link could not be read now. Try again.') : T('هذا الرابط لا يحمل نقطة الموقع. افتحه في خرائط Google، اضغط مطولاً على المكان وانسخ الإحداثيات.', 'This link holds no point. Open it in Google Maps, press and hold on the place, and copy the coordinates.'));
  };
  const enter = () => { if (!find.trim()) return; if (pinned) take(() => toPin(pinned)); else if (mapsUrl(find)) void unfold(); else if (results.length) take(results[0].go); else setMsg(T('لم أجد حياً أو شارعاً أو مبنى بهذا الاسم. جرّب اسماً أقصر أو الصق الإحداثيات.', 'No district, street or building by that name. Try a shorter name or paste coordinates.')); };
  const turn = () => { const h = HOURS[(HOURS.findIndex((x) => x[0] === hour) + 1) % HOURS.length]; setHour(h[0]); const m = T(`الوقت: ${h[1]}`, `Time: ${h[2]}`); setMsg(m); setTimeout(() => setMsg((x) => (x === m ? '' : x)), 2200); };
  const change = (m: Mode) => { setMsg(''); if (at) fly.current?.release(); setMode(m); };
  const seek = (w: Want) => { setMsg(''); setHint(false); if (at) fly.current?.release(); setMode('offers'); setWant(w); };
  const leave = () => fly.current?.release();
  /** closing a card leaves the falcon where it is, so nothing is lost from view */
  const shut = () => fly.current?.halt();
  const o = at?.kind === 'offer' ? offers.get(at.id.slice(2)) : undefined, dd = at?.kind === 'deals' ? byId.get(Number(at.id.slice(2))) : undefined;
  const count = targets[mode].length, stopped = at?.kind === 'place' || at?.kind === 'stop';

  return (
    <div className={`mapstage glass fstage${at && !stopped ? ' landed' : ''}${rule ? ' ruling' : ''}`} ref={stage}>
      <div className="fview" ref={host} role="application" aria-label={T('تحليق فوق جدة: اسحب للتوجيه', 'Flight over Jeddah: drag to steer')} />
      <div className="ftags" ref={tags} />
      <div className="fstick" ref={stick} hidden><i /></div>
      <div className={`ffade${fade ? ' on' : ''}`} />

      <div className="ftop">
        <span className="mmode" role="group" aria-label={T('ماذا يقصد الصقر', 'What the falcon aims at')}>
          {([['offers', 'عروض', 'Offers'], ['deals', 'صفقات الأحياء', 'District deals']] as const).map(([k, a, e]) => <button key={k} aria-pressed={mode === k} onClick={() => change(k)}>{T(a, e)}</button>)}
        </span>
        <div className="msearch">
          <input value={find} enterKeyHint="go" onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); enter(); } }} placeholder={T('اكتب حياً أو شارعاً أو مبنى', 'District, street or building')} aria-label={T('ابحث عن حي أو شارع أو مبنى', 'Search a district, street or building')} />
          {(pinned || results.length > 0) && <ul className="suggest">
            {pinned ? <li><button onClick={() => take(() => toPin(pinned))}><span>{T('طِر إلى هذا الموقع', 'Fly to this place')}</span><span className="num" dir="ltr">{pinned[1].toFixed(4)}, {pinned[0].toFixed(4)}</span></button></li>
              : results.map((r) => <li key={r.key}><button onClick={() => take(r.go)}><span>{r.name}</span><span className="fkind">{r.kind}</span></button></li>)}
          </ul>}
        </div>
        <button className="mbtn" onClick={turn} title={T('وقت اليوم', 'Time of day')} aria-label={T(`وقت اليوم: ${HOURS.find((h) => h[0] === hour)![1]}`, `Time of day: ${HOURS.find((h) => h[0] === hour)![2]}`)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{hour === 'now' ? <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></> : hour === 'night' ? <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /> : <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /></>}</svg>
        </button>
        <button className={`mbtn${info ? ' on' : ''}`} onClick={() => setInfo((v) => !v)} aria-expanded={info} aria-label={T('عن هذه الصورة', 'About this view')}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.6v.2" /></svg></button>
        {mode === 'offers' && <div className="fwants" role="group" aria-label={T('نوع العقار', 'Property type')}>
          {WANTS.map(([k, a, e]) => <button key={k} aria-pressed={want === k} onClick={() => seek(k)}>{T(a, e)}</button>)}
        </div>}
      </div>
      {info && (
        <div className="finfo">
          <p>{T('مباني جدة هنا على مساقطها الحقيقية، لكن ارتفاعاتها تقديرية إلا 611 مبنى مسجل الارتفاع. الواجهات والسيارات والنخيل والمآذن للشكل فقط، وخطوط القطع تقديرية وليست حدوداً رسمية. وفي مربعات لا تغطيها خرائط المباني، ومنها جانبا طريق المدينة المنورة، وضعنا مباني تقديرية حيث تظهر أسطح في صورة القمر الصناعي. وحذفنا 352 شكلاً حسبتها خريطة المباني مباني وهي واقعة على طرق رئيسية.', 'Buildings stand on their real footprints, but heights are estimates except for 611 with a recorded height. Fronts, cars, palms and minarets are for looks only, and plot lines are estimates, not official boundaries. In squares the building maps leave out, both sides of Madinah Road among them, estimated buildings stand where the satellite picture shows roofs. We left out 352 outlines the building maps place on main roads.')}</p>
          <p>{T('ستة معالم مبنية على شكلها المعروف من صور ومقاسات منشورة: برج الشاشة، هيدكوارترز، برج البنك الأهلي، برج جدة كما وصل إليه البناء، سارية العلم، ونافورة الملك فهد. تفاصيلها الصغيرة تقديرية، وما يظهر على الشاشات رسم من عندنا وليس إعلاناً حقيقياً.', 'Six landmarks follow their known shape from published photos and figures: Screen Tower, Headquarters, the National Commercial Bank tower, Jeddah Tower as built so far, the flagpole and King Fahd Fountain. Small details are estimates, and the picture on the screens is our own, not a real advert.')}</p>
          <p>{T('اثنان وعشرون مركزاً ومبنى مبنية على مسقطها وبواجهات مأخوذة من صورها المنشورة: ستارز أفينيو، سولز، رد سي مول، مول العرب، الأندلس، السلام، جدة بارك، عزيز، يو ووك، الصيرفي، هيفاء، فلامنجو، روشان، ذا فيلج، بوليفارد، قبة سنتربوينت، سوبر دوم، برج الشراع، مسجد الرحمة، ملعب الجوهرة، أمانة جدة ومقر البنك الإسلامي للتنمية. مسقط البنك وبرج الأمانة وبوليفارد مأخوذ بالنظر من صورة القمر الصناعي. الارتفاعات وأماكن البوابات واللوحات تقديرية إلا ارتفاع سوبر دوم وبرج الشراع والبنك الإسلامي، وسولز مبني من صورة واجهتيه الغربية والجنوبية، والجهتان الأخريان تقديريتان. بقية الأسماء من OpenStreetMap، وواجهات مبانيها وشرفاتها وغرفها للشكل فقط.', 'Twenty-two centres and buildings stand on their outline, with fronts after published photos: Stars Avenue, SOUL\'S, Red Sea Mall, Mall of Arabia, Al Andalus, Al Salaam, Jeddah Park, Aziz, U Walk, Serafi, Haifaa, Flamingo, Roshan, The Village, Boulevard KSA, the Centrepoint dome, Super Dome, Sail Tower, Al Rahmah Mosque, Al Jawharah Stadium, Jeddah Municipality and the Islamic Development Bank. The outlines of the bank, the municipality tower and Boulevard were judged by eye from the satellite picture. Heights and the places of gates and signs are estimates, except the heights of Super Dome, Sail Tower and the Islamic Development Bank. SOUL\'S follows a photo of its west and south sides; the other two are estimates. Other names come from OpenStreetMap, and the fronts, balconies and rooms of those buildings are for looks only.')}</p>
          <p>{T('أحد عشر معلماً آخر على طريق الملك والكورنيش مبنية على مسقطها، وشكلها بالنظر إلى الصور المنشورة في صفحاتها على خرائط Google: لو بريستيج، مركز إيتوال، مستشفى السلامة، أوتو مول، وزارة الطاقة، قاعة ليلتي، تريو بوليفارد، جدة هيلتون، والدورف أستوريا، مسرح عبادي الجوهر (بنش مارك) ودوار الكرة الأرضية. مسقط المسرح مأخوذ بالنظر من صورة القمر الصناعي، وقطر الكرة نحو 14 متراً محسوب من مساحة منشورة. لم ننسخ الصور ولم نقِس منها، والارتفاعات وأماكن الأبواب والنوافذ واللوحات تقديرية، والجهات التي لا تظهر في الصور تقديرية أيضاً.', 'Eleven more landmarks on King Road and the corniche stand on their outline, shaped by eye after the photos published on their Google Maps pages: Le Prestige, Etoile Center, Al Salama Hospital, Auto Mall, the Ministry of Energy, Leylaty hall, Trio Boulevard, Jeddah Hilton, Waldorf Astoria, Abadi Al Johar Arena (Benchmark) and the Globe Roundabout. The outline of the arena was judged by eye from the satellite picture, and the width of the globe, about 14 metres, is worked out from a published surface area. No photo was copied or measured. Heights and the places of doors, windows and signs are estimates, and so are the sides no photo shows.')}</p>
          <p>{T('تفاصيل المباني العادية (الشبابيك والبلكونات والملاحق ومواد الجدران وخزانات السطح) تصميم نموذجي من عندنا على مسقط كل مبنى الحقيقي، وليست صورة عنه. انعكاسات الزجاج محسوبة بتتبع الأشعة نحو المباني المقابلة.', 'Details of ordinary buildings (windows, balconies, roof rooms, wall materials, roof tanks) are a typical design of ours on the real footprint of each building, not a picture of it. Reflections in the glass are traced as rays towards the buildings opposite.')}</p>
          <p>{T('مباني الإعلانات: خريطة المباني ينقصها نحو 3500 مبنى معلن، فنضع مكانها مبنى تقديرياً. واحد وعشرون منها بواجهة مأخوذة من صورة إعلانها، ومقاساتها واتجاهها تقديرية. السماء والشمس والقمر على ساعة جدة الحقيقية.', 'Buildings of ads: the building map lacks about 3,500 advertised ones, so an estimated building stands there. Twenty-one follow the front in their ad photo; their size and direction are estimates. Sky, sun and moon follow the real time in Jeddah.')}</p>
          <p>{T('العروض: الإعلانات ذات الموقع المؤكد فقط. الصفقات: ملفات وزارة العدل تذكر الحي ولا تذكر موقع القطعة، فيقف الصقر عند وسط الحي.', 'Offers: only ads with a confirmed place. Deals: Ministry of Justice files name the district, not the plot, so the falcon stops at the middle of the district.')}</p>
          <p>{T('مسارات الطرق الرئيسية وجزرها وطرق الخدمة والجسور من خريطة OpenStreetMap. عدد المسارات مسجل لبعض الطرق فقط، وللبقية العدد المعتاد لنوع الطريق، وارتفاعات الجسور تقديرية. شوارع الأحياء كلها على مسارها في الخريطة نفسها (نحو 12,500 كم)، لكن عرضها مقدر من المسافة بين المباني، وشكل الأسفلت ولمعانه والأرصفة والسيارات الواقفة وأعمدة الإنارة فيها للشكل فقط. أسماء الشوارع من الخريطة نفسها، وحدود الأحياء من خريطة الأحياء في المنصة. النقطة الذهبية تعني محوراً تجارياً في وثيقة نظام البناء بجدة، وغيابها لا يعني أن الشارع غير تجاري.', 'The course of main roads, their medians, service roads and flyovers come from OpenStreetMap. Lane counts are recorded for some roads only; the rest have the usual count for their class, and flyover heights are estimates. Every neighbourhood street follows its course in the same map (about 12,500 km), but its width is estimated from the room between the buildings, and the asphalt, its sheen, the pavements, parked cars and small lamps are for looks only. Street names come from the same map and district borders from the district map of this platform. A gold dot marks a commercial axis in the Jeddah building-rules document; a street without one may still be commercial.')}</p>
          <p dir="ltr" className="fcred">Imagery © Esri, Vantor, Earthstar Geographics · Buildings © Microsoft · Buildings, streets © OpenStreetMap contributors (ODbL) · Roads © OpenFreeMap, OpenMapTiles</p>
        </div>
      )}
      {msg && <div className="fmsg" role="status">{msg}<button onClick={() => setMsg('')} aria-label={T('إغلاق', 'Close')}>×</button></div>}

      {at && !rule && (home || at.moved) && <div className="fhome" role="note">{at.moved && T('دبوس الإعلان يقع في الشارع، فوضعناه على القطعة المجاورة تقديراً. ', 'The ad\'s pin lies in the street, so it is shown on the plot beside it, an estimate. ')}{home && (home === 'photo' ? T('واجهة المبنى على صورة الإعلان. مقاساته تقديرية.', 'The front follows the photo in the ad. Its size is an estimate.') : T('شكل المبنى تقديري، وليس تصميمه الحقيقي.', 'The building is an estimate, not its real design.'))}</div>}

      {hint && !info && !msg && state === 'on' && !at && <div className="fhint high">{T('اكتب المكان في البحث ليطير إليه الصقر ويقف عنده، أو اسحب لتوجيهه. زر «قف» أو نقرتان سريعتان توقفه فوراً', 'Type a place and the falcon flies there and stops, or drag to steer. The Stop button or two quick taps stop it at once')}</div>}
      {state === 'on' && !at && (
        <div className="fbot">
          {hud && <Where hud={hud} ds={ds} ar={ar} />}
          <div className="fbtns">
            {goal ? <button className="btn" onClick={() => fly.current?.halt()}>{T(`في الطريق: ${goal.label}. إيقاف`, `On the way: ${goal.label}. Stop`)}</button>
              : <button className="btn" disabled={!aim} onClick={() => aim && fly.current?.go(aim.id)}>{aim ? T(`طِر إلى ${aim.label}`, `Fly to ${aim.label}`) : off.loaded || mode === 'deals' ? want !== 'all' && mode === 'offers' ? T('لا يوجد منه أمامك، اضغط التالي', 'None ahead, press Next') : T('لا هدف أمامك', 'Nothing ahead') : T('جارٍ تحميل العروض', 'Loading offers')}</button>}
            <button className="btn ghost" disabled={!count} onClick={() => fly.current?.next()}>{T('التالي', 'Next')}</button>
            <button className="btn ghost" onClick={() => fly.current?.landHere()}>{T('افحص الأرض', 'Check plot')}</button>
          </div>
        </div>
      )}

      {state === 'on' && !at && <Throttle ar={ar} from={() => fly.current?.input.gas ?? 1 / 3} set={(v) => { if (fly.current) { fly.current.input.gas = v; setHint(false); } }} stop={() => { fly.current?.halt(); setHint(false); }} />}

      {at && stopped && (
        <div className="fbot">
          <div className="fhint" role="status">{at.kind === 'place' ? T(`وصلنا: ${at.label}. اسحب لتدور حوله`, `Here: ${at.label}. Drag to look around it`) : T('الصقر واقف. اسحب لتنظر حولك', 'The falcon is holding still. Drag to look around')}</div>
          {hud && <Where hud={hud} ds={ds} ar={ar} still />}
          <div className="fbtns two"><button className="btn" onClick={leave}>{T('واصل الطيران', 'Fly on')}</button><button className="btn ghost" disabled={!count} onClick={() => fly.current?.next()}>{mode === 'deals' ? T('أقرب حي', 'Nearest district') : want === 'land' ? T('أقرب أرض معروضة', 'Nearest land for sale') : T('أقرب عرض', 'Nearest offer')}</button></div>
        </div>
      )}

      {o && !pick && <OfferCard key={o.id} o={o} ar={ar} readOnly district={(() => { const x = byId.get(o.district_id ?? o.map_district_id ?? -1); return x ? name(x) : null; })()} med={byId.get(o.district_id ?? -1)?.med ?? byId.get(o.map_district_id ?? -1)?.med ?? null} onClose={shut} onStatus={() => {}} onRemove={() => {}}
        onCheck={() => { void import('@/lib/axes').then(({ plotAxes }) => setPick(spot(at?.lng ?? o.lng!, at?.lat ?? o.lat!, plotAxes(at?.lng ?? o.lng!, at?.lat ?? o.lat!)))); }} />}
      {pick && <div style={{ display: rule ? 'none' : 'contents' }}><PlotPanel key={`${pick.lng},${pick.lat}`} pick={pick} ar={ar} onClose={() => (o ? setPick(null) : shut())} measured={line} noLine={noLine} own={own} onDraw={() => setRule(true)} /></div>}
      {pick && rule && fly.current && <Ruler flight={fly.current} ar={ar} at={[pick.lng, pick.lat]} est={line?.est ? line : null} own={own} onClose={() => setRule(false)} onDone={(m) => { setOwn(m); fly.current?.setOutline(m.pts); setRule(false); }} />}
      {dd && <DealsCard d={dd} ar={ar} cur={cur} prev={prev} onClose={shut} />}

      {state !== 'on' && (
        <div className="fload" role="status">
          {state === 'load' ? <><b>{T('الصقر يقلع فوق جدة', 'The falcon is taking off')}</b><span>{T('نحمّل صور الأرض والمباني، ثوانٍ قليلة', 'Loading the ground and buildings, a few seconds')}</span></>
            : <><b>{T('تعذر عرض المشهد على هذا الجهاز', 'This device could not draw the view')}</b><span><Link className="btn" href="/map">{T('افتح الخريطة العادية', 'Open the normal map')}</Link></span></>}
        </div>
      )}
    </div>
  );
}

/** The recorded deals of one district, with its latest deeds. */
function DealsCard({ d, ar, cur, prev, onClose }: { d: FlyDistrict; ar: boolean; cur: string; prev: string; onClose: () => void }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [deeds, setDeeds] = useState<Deed[] | null>(null), [bad, setBad] = useState(false);
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; if (!url || !key) { setBad(true); return; } let live = true;
    fetch(`${url}/rest/v1/deeds?select=ref,deal_date,property_class,area_m2,price_sar,price_per_m2,is_valid_for_pricing&district_id=eq.${d.id}&order=deal_date.desc,ref.desc&limit=15`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((x: Deed[]) => { if (live) setDeeds(x); }).catch(() => { if (live) setBad(true); });
    return () => { live = false; };
  }, [d.id]);
  const cls = (c: string) => (c === 'residential' ? T('سكني', 'Residential') : c === 'commercial' ? T('تجاري', 'Commercial') : c === 'agricultural' ? T('زراعي', 'Agricultural') : T('أخرى', 'Other'));
  return (
    <div className="ppanel" role="dialog" aria-label={ar ? d.ar : d.en}>
      <button className="x" onClick={onClose} aria-label={T('إغلاق', 'Close')}>×</button>
      <div className="fchip"><i />{T('صفقات وزارة العدل المسجلة', 'Registered MoJ deeds')}</div>
      <h3>{ar ? d.ar : d.en}</h3>
      <div className="pgrid">
        <span><b>{n0(d.res)}</b>{T('ر.س/م² وسيط السكني', 'SAR/m² residential median')}</span>
        <span><b>{n0(d.com)}</b>{d.com == null ? T('التجاري: أقل من 5 صفقات', 'Commercial: fewer than 5 deals') : T(`ر.س/م² وسيط التجاري، ${n0(d.com_n)} صفقة`, `SAR/m² commercial median, ${n0(d.com_n)} deals`)}</span>
        <span><b dir="ltr">{pct(d.mom)}</b>{T(`تغير السكني مقابل ${prev}`, `homes vs ${prev}`)}</span>
        <span><b>{n0(d.deals)}</b>{T('صفقة', 'deals')}</span>
        <span><b>{mn(d.val)}</b>{T('مليون ر.س', 'SAR m')}</span>
      </div>
      <p className="note">{cur}</p>
      <div className="fact"><Link className="btn" href={`/transactions?district=${d.id}`}>{T('كل صفقات الحي', 'All district deals')}</Link><Link className="btn ghost" href={`/offers?district=${d.id}`}>{T('عروض الحي', 'District offers')}</Link></div>
      <div className="eyebrow">{T('أحدث الصفقات', 'Latest deals')}</div>
      {bad ? <p className="note err">{T('تعذر تحميل الصفقات.', 'The deals could not be loaded.')}</p> : !deeds ? <div className="skel" style={{ height: 120 }} /> : !deeds.length ? <p className="note">{T('لا صفقات مسجلة.', 'No recorded deals.')}</p> : (
        <div className="dlist">{deeds.map((x) => (
          <Link key={x.ref} href={`/transactions?district=${d.id}&ref=${x.ref}&from=2021-01-01`} className={x.is_valid_for_pricing ? '' : 'flag'}>
            <span className="dd"><bdi dir="ltr">{x.deal_date}</bdi> · {cls(x.property_class)} · {n0(x.area_m2)} {T('م²', 'm²')}</span>
            <span className="dp"><b>{(x.price_sar / 1e6).toFixed(2)}</b> {T('مليون ر.س', 'SAR m')} · {n0(x.price_per_m2 ?? (x.area_m2 > 0 ? x.price_sar / x.area_m2 : null))} {T('ر.س/م²', 'SAR/m²')}</span>
          </Link>))}</div>
      )}
      <p className="note">{T('ملفات وزارة العدل تذكر الحي ولا تذكر موقع القطعة، لذلك وقف الصقر عند وسط الحي وليس على قطعة بعينها.', 'Ministry files name the district but not the plot, so the falcon stopped at the middle of the district, not on a specific plot.')}</p>
      <Src k="moj" ar={ar} />
    </div>
  );
}
