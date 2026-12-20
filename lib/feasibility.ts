// Residential development appraisal with a monthly cash flow.
// Land at month 0 (plus 5% Real Estate Transaction Tax), construction spread over the first
// two-thirds of the programme, sales spread over the second half, debt drawn against
// construction and repaid from sales.
export type Inputs = {
  area: number; land: number; far: number; eff: number; build: number; soft: number;
  price: number; mkt: number; ltc: number; rate: number; months: number; disc: number;
};
export const DEFAULTS: Inputs = { area: 10000, land: 2600, far: 2.4, eff: 80, build: 2200, soft: 12, price: 6000, mkt: 3, ltc: 50, rate: 7.5, months: 36, disc: 12 };
export const SCENARIOS = { conservative: { pr: 0.9, co: 1.1, mo: 6 }, base: { pr: 1, co: 1, mo: 0 }, optimistic: { pr: 1.08, co: 0.95, mo: 0 } } as const;
export type Scenario = keyof typeof SCENARIOS;

const npvAt = (c: number[], r: number) => c.reduce((s, v, i) => s + v / Math.pow(1 + r, i), 0);
export function irr(c: number[]): number | null {
  let lo = -0.99, hi = 1;
  if (npvAt(c, lo) * npvAt(c, hi) > 0) return null;
  for (let k = 0; k < 100; k++) { const mid = (lo + hi) / 2; if (npvAt(c, lo) * npvAt(c, mid) <= 0) hi = mid; else lo = mid; }
  return Math.pow(1 + (lo + hi) / 2, 12) - 1; // monthly to annual
}

export function appraise(p: Inputs) {
  const T = Math.max(12, Math.round(p.months));
  const gfa = p.area * p.far, sale = gfa * p.eff / 100;
  const landC = p.area * p.land * 1.05, hard = gfa * p.build, soft = hard * p.soft / 100, cont = (hard + soft) * 0.05;
  const gdv = sale * p.price, mkt = gdv * p.mkt / 100;
  const bEnd = Math.round(T * 2 / 3), sStart = Math.round(T / 2);
  const cf = Array(T + 1).fill(0) as number[];
  cf[0] -= landC;
  for (let m = 1; m <= bEnd; m++) cf[m] -= (hard + soft + cont) / bEnd;
  for (let m = sStart + 1; m <= T; m++) cf[m] += (gdv - mkt) / (T - sStart);
  let bal = 0, interest = 0; const eq = cf.slice(); const r = p.rate / 1200;
  for (let m = 1; m <= T; m++) {
    const it = bal * r; interest += it; bal += it; eq[m] -= it;
    if (m <= bEnd) { const d = (hard + soft + cont) / bEnd * p.ltc / 100; bal += d; eq[m] += d; }
    if (cf[m] > 0 && bal > 0) { const pay = Math.min(bal, cf[m]); bal -= pay; eq[m] -= pay; }
  }
  eq[T] -= bal;
  const cost = landC + hard + soft + cont + mkt + interest, profit = gdv - cost;
  const npv = npvAt(cf, Math.pow(1 + p.disc / 100, 1 / 12) - 1);
  const ein = -eq.filter((v) => v < 0).reduce((s, v) => s + v, 0), eout = eq.filter((v) => v > 0).reduce((s, v) => s + v, 0);
  const rlv = (gdv / 1.2 - (cost - landC)) / 1.05 / p.area, be = cost / sale;
  return { gdv, cost, profit, landC, hard, soft, cont, mkt, interest, pirr: irr(cf), eirr: irr(eq), npv, em: eout / (ein || 1), rlv, be };
}

export function withScenario(p: Inputs, s: Scenario): Inputs {
  const a = SCENARIOS[s];
  return { ...p, price: p.price * a.pr, build: p.build * a.co, months: p.months + a.mo };
}
