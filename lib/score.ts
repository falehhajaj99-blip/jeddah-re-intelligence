import type { DistrictScore } from './db';

/** The opportunity points: five questions, each answered with the district's own figure against a fixed limit, 0 to 2
 *  points each. Fixed limits (not a rank among districts), so a district's points change only when its own figures do. */
export const TESTS = ['price', 'deals', 'demand', 'rent', 'place'] as const;
export type Test = (typeof TESTS)[number];
export type Points = 0 | 1 | 2;
type D = Pick<DistrictScore, 'price_mom' | 'deals_adj' | 'deals_prev_adj' | 'gross_yield' | 'apt_n' | 'sea_km' | 'road_km' | 'hospital_km' | 'mall_km'>;

/** At or above hi = 2 points, at or below lo = 0, in between = 1. */
export const LIMITS = { price: { lo: -5, hi: 5 }, deals: { lo: 14, hi: 30 }, demand: { lo: -10, hi: 10 }, rent: { lo: 4.9, hi: 6 }, place: { lo: 1, hi: 3 } } as const;
export const NEAR = { sea: 5, road: 2, hospital: 2, mall: 2 } as const; // km

const r1 = (x: number) => Math.round(x * 10) / 10;
/** The figure as the page shows it (rounded): the points always follow from the number the person sees. null = no reliable figure. */
export function figure(d: D, t: Test): number | null {
  switch (t) {
    case 'price': return r1(d.price_mom * 100);
    case 'deals': return Math.round(d.deals_adj / 12);
    case 'demand': return d.deals_prev_adj ? Math.round((d.deals_adj / d.deals_prev_adj - 1) * 100) : null;
    case 'rent': return d.gross_yield != null && (d.apt_n ?? 0) >= 50 ? r1(d.gross_yield * 100) : null;
    case 'place': return d.sea_km == null || d.road_km == null || d.hospital_km == null || d.mall_km == null ? null
      : [r1(d.sea_km) <= NEAR.sea, r1(d.road_km) <= NEAR.road, r1(d.hospital_km) <= NEAR.hospital, r1(d.mall_km) <= NEAR.mall].filter(Boolean).length;
  }
}
/** A question without a figure gets the middle point: the gap neither lifts nor sinks the district. */
export function pointsOf(d: D, t: Test): Points { const v = figure(d, t); return v == null ? 1 : v >= LIMITS[t].hi ? 2 : v <= LIMITS[t].lo ? 0 : 1; }
/** Out of 2 × the number of questions: out of 10 with all five. */
export const totalOf = (d: D, tests: readonly Test[] = TESTS) => tests.reduce((s, t) => s + pointsOf(d, t), 0);

export type Group = 'strong' | 'good' | 'mid' | 'weak';
export const groupOf = (points: number, max = 10): Group => { const x = points / max; return x >= 0.8 ? 'strong' : x >= 0.6 ? 'good' : x >= 0.4 ? 'mid' : 'weak'; };
