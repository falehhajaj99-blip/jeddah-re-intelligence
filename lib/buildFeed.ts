import { cleanOffers } from './cleanOffers';
import { atlasReader } from './atlasGrid';
import { atlasCode } from './atlasZones';
import { positionOf } from './position';
import { twinAreas } from './adFacts';
import { FEED_COLS, enrich, type Feed } from './offersFeed';
import type { Offer } from '@/app/map/Offers';

/** Every fact worked out, the position (sea, main street, inside) included. */
export const enrichFull = (o: Offer): Offer => { const x = enrich({ ...o, ga: zoneAt(o) }); return { ...x, gp: positionOf(x) }; };

const read = atlasReader();
/** The Atlas zone under a confirmed land pin. Without the grid the list still works, only less precisely. */
function zoneAt(o: Offer): number | null {
  if (o.ptype !== 'land' || o.lng == null || o.lat == null || (o.loc_kind !== 'pin' && o.loc_kind !== 'manual')) return null;
  try { return atlasCode(read(o.lng, o.lat, Math.min(40, Math.max(10, Math.sqrt(o.area_m2 ?? 600) / 2)))) || null; }
  catch (e) { console.error('atlas grid', e); return null; }
}

export function buildFeed(all: Offer[]): Feed {
  const c = cleanOffers(twinAreas(all.map(enrichFull)));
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

