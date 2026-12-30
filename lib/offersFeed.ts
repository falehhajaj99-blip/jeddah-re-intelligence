import { checkAd, unitList } from './adCheck';
import { pinDoubt, placeByDeed, plotDims, readArea } from './adFacts';
import type { HideReason } from './cleanOffers';
import { adFeatures } from './listing';
import { OFF_PLAN_ADS, offPlan } from './offPlan';
import { offerAxis } from './axes';
import { guessZone } from './zoning';
import type { Offer } from '@/app/map/Offers';

/** Columns the lists and the map need. The ad text stays on the server: a card reads its own when it opens. */
export const FEED_COLS = ['id', 'kind', 'title', 'price_sar', 'area_m2', 'zone', 'street_w', 'district_id', 'map_district_id', 'lng', 'lat', 'ptype', 'loc_kind', 'source', 'source_url', 'land_use', 'status', 'created_at', 'seen_at',
  'repeats', 'price_ad', 'area_ad', 'area_bad', 'loc_sure', 'feat', 'gz', 'gx', 'gp', 'ga', 'alt', 'area_src', 'fix', 'dim', 'loc_doubt', 'op'] as const;
export type Feed = { at: string; cols: readonly string[]; rows: unknown[][]; hidden: Record<HideReason, number> };

/** Price and area checked, plus the facts read from the text, so the text itself is not needed later. */
export function enrich(was: Offer): Offer {
  const doubt = pinDoubt(was), o = placeByDeed(doubt ? { ...was, loc_kind: 'district' as const, loc_sure: false } : was), own = readArea(o, was), k = checkAd(o), c = own ? { ...k, area_m2: own.area, area_src: own.src, area_bad: false, ...(own.price ? { price_sar: own.price, price_src: 'text' as const, price_bad: false } : {}) } : k, f = adFeatures(`${o.title ?? ''}\n${o.notes ?? ''}`);
  // the axis a pinned plot faces; undefined when there is no confirmed pin to measure from
  const gx = o.ptype === 'land' && (o.loc_kind === 'pin' || o.loc_kind === 'manual') ? offerAxis({ ...o, area_m2: c.area_m2 }) : undefined;
  const units = o.source === 'aqar' && o.ptype === 'apartment' ? unitList((o.notes ?? '').startsWith(o.title) ? o.notes!.slice(o.title.length) : o.notes ?? '') : undefined;
  return { ...o, units, op: o.ptype !== 'land' && (offPlan(`${o.title ?? ''}\n${o.notes ?? ''}`) || OFF_PLAN_ADS.has(o.source_url?.match(/\d{5,}$/)?.[0] ?? '')) ? 1 : null, loc_doubt: doubt, dim: o.ptype === 'land' ? plotDims(o.notes ?? '', c.area_m2) : null, price_sar: c.price_sar, area_m2: c.area_m2, price_bad: c.price_bad || undefined, area_bad: c.area_bad || undefined,
    price_ad: c.price_src ? o.price_sar : null, area_ad: c.area_src || c.area_bad ? o.area_m2 : null, area_src: c.area_src ?? null,
    feat: { w: f.widths[0] ?? null, f: f.facade, s: f.streets, c: f.corner }, gz: o.ptype === 'land' && !o.zone ? guessZone({ ...o, gx }).zone : null, gx };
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
