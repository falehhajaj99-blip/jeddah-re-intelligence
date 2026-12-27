/** The real evidence around one plot: the nearest land ads in the same position, and the recorded deals of its district.
 *  Every row is one ad or one deed as published. Nothing here is averaged or worked out (user, 2026-12-27). */
import type { Pos } from './landPrices';

export const NEAR_M = 5000, NEAR_ADS = 6, NEAR_DEALS = 6, AREA_BAND = 0.5, DEAL_MONTHS = 24;

type Ad = {
  id: string; ptype?: string | null; kind?: string; status?: string; price_sar: number | null; area_m2: number | null; area_bad?: boolean | null; price_bad?: boolean;
  lng: number | null; lat: number | null; gp?: Pos | null; source_url?: string | null; seen_at?: string | null;
};
export type NearAd = { id: string; d: number; ppm: number; area: number; url: string | null; seen: string | null };

/** Metres between two spots in Jeddah (flat-earth, well under 1% off at this range). */
export const metres = (a: [number, number], b: [number, number]) =>
  Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), (a[1] - b[1]) * 110720);

/** Open land-for-sale ads with a confirmed pin, standing like the plot itself (`gp` is null without one), nearest first. */
export function nearbyAds(rows: Ad[], at: [number, number], pos: Pos): NearAd[] {
  const out: NearAd[] = [];
  for (const o of rows) {
    if (o.ptype !== 'land' || o.gp !== pos || o.lng == null || o.lat == null || !o.price_sar || !o.area_m2 || o.area_bad || o.price_bad) continue;
    if ((o.status && o.status !== 'open') || (o.kind && o.kind !== 'sale')) continue;
    const d = metres(at, [o.lng, o.lat]);
    if (d <= NEAR_M) out.push({ id: o.id, d: Math.round(d), ppm: Math.round(o.price_sar / o.area_m2), area: Math.round(o.area_m2), url: o.source_url ?? null, seen: o.seen_at?.slice(0, 10) ?? null });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, NEAR_ADS);
}

export const areaBand = (area: number): [number, number] => [Math.round(area * (1 - AREA_BAND)), Math.round(area * (1 + AREA_BAND))];

/** First day of the look-back window, counted from the newest loaded deed. */
export function dealsFrom(last: string): string {
  const d = new Date(`${last}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - DEAL_MONTHS); return d.toISOString().slice(0, 10);
}
