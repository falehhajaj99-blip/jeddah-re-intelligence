/** The real evidence around one plot: the nearest land ads of its own kind, and the recorded deals of its class.
 *  Every row is one ad or one deed as published. Nothing here is averaged or worked out (user, 2026-12-27).
 *  A main street, its back row, a commercial plot and a residential one are never listed against each other. */
import type { Pos } from './landPrices';

export const NEAR_M = 5000, ROAD_M = 10000, NEAR_ADS = 6, NEAR_DEALS = 6, AREA_BAND = 0.5, DEAL_MONTHS = 24;

type Ad = {
  id: string; ptype?: string | null; kind?: string; status?: string; price_sar: number | null; area_m2: number | null; area_bad?: boolean | null; price_bad?: boolean;
  lng: number | null; lat: number | null; gp?: Pos | null; source_url?: string | null; seen_at?: string | null;
};
export type NearAd = { id: string; d: number; ppm: number; area: number; road: string | null; url: string | null; seen: string | null };

/** Metres between two spots in Jeddah (flat-earth, well under 1% off at this range). */
export const metres = (a: [number, number], b: [number, number]) =>
  Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), (a[1] - b[1]) * 110720);

/** Open land-for-sale ads with a confirmed pin, standing like the plot itself (`gp` is null without one), nearest first.
 *  `roadOf` names the main road an ad is on or behind. With a `road`, `same` holds the ads of that very road and `other`
 *  those of other main roads; without one every ad is in `same`, and ads of a named main road are left out. */
export function nearbyAds<T extends Ad>(rows: T[], at: [number, number], pos: Pos, road: string | null = null, roadOf: (o: T) => string | null = () => null): { same: NearAd[]; other: NearAd[] } {
  const same: NearAd[] = [], other: NearAd[] = [];
  for (const o of rows) {
    if (o.ptype !== 'land' || o.gp !== pos || o.lng == null || o.lat == null || !o.price_sar || !o.area_m2 || o.area_bad || o.price_bad) continue;
    if ((o.status && o.status !== 'open') || (o.kind && o.kind !== 'sale')) continue;
    const d = metres(at, [o.lng, o.lat]);
    if (d > ROAD_M) continue;
    const r = pos === 'm' || pos === 'b' ? roadOf(o) : null;
    if ((pos === 'm' || pos === 'b') && !road !== !r) continue; // a named road is not compared with an unnamed wide street
    const own = r === road;
    if (d > (road && own ? ROAD_M : NEAR_M)) continue;
    (own ? same : other).push({ id: o.id, d: Math.round(d), ppm: Math.round(o.price_sar / o.area_m2), area: Math.round(o.area_m2), road: r, url: o.source_url ?? null, seen: o.seen_at?.slice(0, 10) ?? null });
  }
  // the same plot is often advertised twice with pins a few metres apart: same area, same price, same distance
  const near = (x: NearAd[]) => x.sort((a, b) => a.d - b.d).filter((a, i, l) => !l.slice(0, i).some((b) => b.area === a.area && b.ppm === a.ppm && a.d - b.d < 50)).slice(0, NEAR_ADS);
  return { same: near(same), other: near(other) };
}

/** The deed classes to read for a plot. A plot behind a main road gets none: a deed does not say where it stands, and the
 *  district's residential deeds are mostly inside it. On the sea both classes are sold, so each is listed on its own. */
export const dealClasses = (pos: Pos): ('commercial' | 'residential')[] => (pos === 's' ? ['commercial', 'residential'] : pos === 'b' ? [] : pos === 'i' ? ['residential'] : ['commercial']);

export const areaBand = (area: number): [number, number] => [Math.round(area * (1 - AREA_BAND)), Math.round(area * (1 + AREA_BAND))];

/** First day of the look-back window, counted from the newest loaded deed. */
export function dealsFrom(last: string): string {
  const d = new Date(`${last}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - DEAL_MONTHS); return d.toISOString().slice(0, 10);
}
