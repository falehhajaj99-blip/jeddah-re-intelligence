import { checkAd } from './adCheck';
import { cleanOffers, type HideReason } from './cleanOffers';
import { adFeatures } from './listing';
import { offerAxis } from './axes';
import { guessZone } from './zoning';
import type { Offer } from '@/app/map/Offers';

/** Columns the lists and the map need. The ad text stays on the server: a card reads its own when it opens. */
export const FEED_COLS = ['id', 'kind', 'title', 'price_sar', 'area_m2', 'zone', 'street_w', 'district_id', 'map_district_id', 'lng', 'lat', 'ptype', 'loc_kind', 'source', 'source_url', 'land_use', 'status', 'created_at', 'seen_at',
  'repeats', 'price_ad', 'area_ad', 'area_bad', 'loc_sure', 'feat', 'gz', 'gx'] as const;
export type Feed = { at: string; cols: readonly string[]; rows: unknown[][]; hidden: Record<HideReason, number> };

/** Price and area checked, plus the facts read from the text, so the text itself is not needed later. */
export function enrich(o: Offer): Offer {
  const c = checkAd(o), f = adFeatures(`${o.title ?? ''}\n${o.notes ?? ''}`);
  // the axis a pinned plot faces; undefined when there is no confirmed pin to measure from
  const gx = o.ptype === 'land' && (o.loc_kind === 'pin' || o.loc_kind === 'manual') ? offerAxis({ ...o, area_m2: c.area_m2 }) : undefined;
  return { ...o, price_sar: c.price_sar, area_m2: c.area_m2, price_bad: c.price_bad || undefined, area_bad: c.area_bad || undefined,
    price_ad: c.price_src ? o.price_sar : null, area_ad: c.area_src || c.area_bad ? o.area_m2 : null,
    feat: { w: f.widths[0] ?? null, f: f.facade, s: f.streets, c: f.corner }, gz: o.ptype === 'land' && !o.zone ? guessZone({ ...o, gx }).zone : null, gx };
}

export function buildFeed(all: Offer[]): Feed {
  const c = cleanOffers(all.map(enrich));
  const day = (s: unknown) => (typeof s === 'string' ? s.slice(0, 10) : null);
  const rows = c.shown.map((o) => FEED_COLS.map((k) => {
    if (k === 'created_at' || k === 'seen_at') return day(o[k]);
    // every Jeddah ad ends its title with the same city and region
    if (k === 'title') return o.title.replace(/\s*[,،]\s*مدينة جد[ةه]\s*[,،]\s*منطقة مكة المكرمة/, '').replace(/\s*،\s*جدة\s*،\s*جدة\s*$/, '');
    if (k === 'feat') return o.feat && (o.feat.w || o.feat.f.length || o.feat.s || o.feat.c) ? [o.feat.w, o.feat.f, o.feat.s, o.feat.c ? 1 : 0] : 0;
    if (k === 'lng' || k === 'lat') return o[k] == null ? null : Math.round(o[k]! * 1e6) / 1e6; // 0.1 m
    if (k === 'gx') return o.gx === undefined ? 0 : o.gx; // 0: no pin to measure from
    return (o as Record<string, unknown>)[k] ?? null;
  }));
  return { at: new Date().toISOString(), cols: FEED_COLS, rows, hidden: c.hidden };
}

export function readFeed(f: Feed): Offer[] {
  return f.rows.map((r) => {
    const o: Record<string, unknown> = { contact: null, notes: null };
    f.cols.forEach((k, i) => { o[k] = r[i]; });
    const x = o.feat as [number | null, string[], number | null, number] | 0;
    o.feat = x ? { w: x[0], f: x[1], s: x[2], c: !!x[3] } : { w: null, f: [], s: null, c: false };
    if (o.gx === 0) o.gx = undefined;
    o.lite = true;
    return o as unknown as Offer;
  });
}
