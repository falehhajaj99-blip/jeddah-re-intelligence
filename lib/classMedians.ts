import { unstable_cache } from 'next/cache';
import { q } from './db';
import { median } from './format';

/** Homes and shops are different markets, so every district price is worked out for each on its own.
 *  Same rule as the city's other published figures: priced deeds only, and no median from fewer than MIN_CLASS deals. */
export const MIN_CLASS = 5;
export type ClassMed = { res: number | null; res_n: number; res_prev: number | null; res_prev_n: number; com: number | null; com_n: number };
type Row = { district_id: number | null; price_per_m2: number | null };

/** change of the residential median against the period before, as a share */
export const resChange = (c?: ClassMed) => (c?.res && c.res_prev ? c.res / c.res_prev - 1 : null);

const PAGE = 1000; // the most rows the database returns at once
async function rows(cls: 'residential' | 'commercial', quarter: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let at = 0; ; at += PAGE) {
    const r = await q<Row[]>(`deeds?select=district_id,price_per_m2&property_class=eq.${cls}&quarter=eq.${quarter}&is_valid_for_pricing=is.true&order=ref&limit=${PAGE}&offset=${at}`);
    out.push(...r);
    if (r.length < PAGE) return out;
  }
}

const group = (rs: Row[]) => {
  const g = new Map<number, number[]>();
  for (const r of rs) if (r.district_id != null && r.price_per_m2 != null) { const a = g.get(r.district_id); if (a) a.push(Number(r.price_per_m2)); else g.set(r.district_id, [Number(r.price_per_m2)]); }
  return g;
};
const mid = (a?: number[]) => (a && a.length >= MIN_CLASS ? median(a) : null);

/** Residential and commercial medians by district id, for the current period and (residential) the one before. */
export const classMedians = unstable_cache(async (cur: string[], prev: string[]): Promise<Record<string, ClassMed>> => {
  const load = async (cls: 'residential' | 'commercial', qs: string[]) => group((await Promise.all(qs.map((k) => rows(cls, k)))).flat());
  // one after the other, so the small database never gets more than four of these at once
  const res = await load('residential', cur), old = await load('residential', prev), com = await load('commercial', cur);
  const out: Record<string, ClassMed> = {};
  for (const id of new Set([...res.keys(), ...old.keys(), ...com.keys()])) {
    const r = res.get(id), o = old.get(id), c = com.get(id);
    out[id] = { res: mid(r), res_n: r?.length ?? 0, res_prev: mid(o), res_prev_n: o?.length ?? 0, com: mid(c), com_n: c?.length ?? 0 };
  }
  return out;
}, ['class-medians-v1'], { revalidate: 86400, tags: ['db'] });
