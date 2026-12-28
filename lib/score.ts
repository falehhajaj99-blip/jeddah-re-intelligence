import type { DistrictScore } from './db';

/** Opportunity score factors: m price momentum, l liquidity, a activity trend, i rental yield, g location. */
export const FACTORS = ['m', 'l', 'a', 'i', 'g'] as const;
export type Factor = (typeof FACTORS)[number];
export type Weights = Record<Factor, number>;
export const START_WEIGHTS: Weights = { m: 1, l: 1, a: 1, i: 1, g: 1 };
/** Price, liquidity and activity only, without rents and location. */
export const THREE_WEIGHTS: Weights = { m: 1, l: 1, a: 1, i: 0, g: 0 };
type P = Pick<DistrictScore, 'p_mom' | 'p_liq' | 'p_act' | 'p_inc' | 'p_loc'>;
const pick = (d: P): Record<Factor, number | null> => ({ m: d.p_mom, l: d.p_liq, a: d.p_act, i: d.p_inc, g: d.p_loc });

/** Weighted mean of the percentile ranks. A factor without data must neither hurt nor help: it counts as the average of
 *  the factors the district has, 50 at most (the middle district). Same rule as district_scores_fair in the database. */
export function scoreOf(d: P, w: Weights): number {
  const p = pick(d); let sum = 0, tot = 0;
  let gap = 0;
  for (const k of FACTORS) if (p[k] != null) { sum += p[k]! * w[k]; tot += w[k]; } else gap += w[k];
  return tot ? Math.round((sum + gap * Math.min(50, sum / tot)) / (tot + gap)) : 0;
}
export const factorsUsed = (d: P, w: Weights) => { const p = pick(d); return FACTORS.filter((k) => w[k] > 0 && p[k] != null).length; };

/** Eleven fair ways to weigh the factors: equal, then each one left out, then each one doubled. */
export const WAYS: Weights[] = [START_WEIGHTS, ...FACTORS.map((k) => ({ ...START_WEIGHTS, [k]: 0 })), ...FACTORS.map((k) => ({ ...START_WEIGHTS, [k]: 2 }))];
/** Best and worst rank of each district over WAYS: a narrow range means its place does not hang on our choice of weights. */
export function rankRanges(list: (P & { id: number })[]): Map<number, { lo: number; hi: number }> {
  const out = new Map(list.map((d) => [d.id, { lo: Infinity, hi: 0 }]));
  for (const w of WAYS) {
    const s = list.map((d) => scoreOf(d, w));
    list.forEach((d, i) => { const r = 1 + s.filter((x) => x > s[i]).length, o = out.get(d.id)!; o.lo = Math.min(o.lo, r); o.hi = Math.max(o.hi, r); });
  }
  return out;
}
