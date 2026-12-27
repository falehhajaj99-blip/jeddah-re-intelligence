/** Land prices kept apart by position: on the sea or Corniche ('s'), on a main street ('m'), behind a named axis ('b'),
 *  a commercial plot inside the district ('c'), a residential one inside it ('i'). They are never compared with each other.
 *  Only real figures: recorded deeds and ads with a confirmed pin. Deeds carry no plot location, so a frontage plot has no
 *  recorded deal price here, and none is worked out for it (user, 2026-12-27: never calculated or invented). */
import type { DealBand } from './bands';
import { median, quantile } from './format';

export type Pos = 's' | 'm' | 'b' | 'c' | 'i';
export const POS: Pos[] = ['s', 'm', 'b', 'c', 'i'];
/** A stated street of this width or more counts as a main street: such ads ask clearly more than the rest of their district. */
export const MAIN_STREET = 40;
/** Fewer ads or deals than this and no median is shown, only the lowest and highest. */
export const MIN_POS = 5;

export type Group = { n: number; lo: number; hi: number; p25: number | null; med: number | null; p75: number | null; ads?: LandAd[] };
export type LandRow = { i?: Group; m?: Group; s?: Group; b?: Group; c?: Group; sea?: true; deal?: { n: number; p25: number | null; med: number | null; p75: number | null } };
/** One real ad behind a frontage figure. */
export type LandAd = { id: string; url: string | null; ppm: number; area: number; seen: string | null };
export type LandData = { d: Record<string, LandRow> };

type Row = { id?: string; source_url?: string | null; seen_at?: string | null; ptype?: string | null; kind?: string; status?: string; price_sar: number | null; area_m2: number | null; area_bad?: boolean | null; district_id: number | null; map_district_id?: number | null; gp?: Pos | null };
/** The district the pin stands in; the ad's own wording only when that is not known. */
export const landDistrict = (o: { district_id: number | null; map_district_id?: number | null }) => o.map_district_id ?? o.district_id ?? null;

const group = (x: number[]): Group => {
  const ok = x.length >= MIN_POS, r = (v: number | null) => (ok && v != null ? Math.round(v) : null);
  return { n: x.length, lo: Math.round(Math.min(...x)), hi: Math.round(Math.max(...x)), p25: r(quantile(x, 0.25)), med: r(median(x)), p75: r(quantile(x, 0.75)) };
};

/** Give it the cleaned list (no repeats), never raw rows. */
export function buildLand(rows: Row[], deals: DealBand[]): LandData {
  const by = new Map<number, Record<Pos, LandAd[]>>(), sea = new Set<number>();
  for (const o of rows) {
    const id = landDistrict(o);
    if (id == null || !o.gp) continue;
    if (o.gp === 's') sea.add(id);
    if (o.ptype !== 'land' || !o.price_sar || !o.area_m2 || o.area_bad || (o.status && o.status !== 'open') || (o.kind && o.kind !== 'sale')) continue;
    const g = by.get(id) ?? { s: [], m: [], b: [], c: [], i: [] }; by.set(id, g);
    g[o.gp].push({ id: o.id ?? '', url: o.source_url ?? null, ppm: Math.round(o.price_sar / o.area_m2), area: Math.round(o.area_m2), seen: o.seen_at?.slice(0, 10) ?? null });
  }
  const d: LandData['d'] = {};
  for (const [id, g] of by) {
    const e: LandRow = d[id] = {};
    for (const k of POS) if (g[k].length) e[k] = { ...group(g[k].map((x) => x.ppm)), ...(k === 'i' ? {} : { ads: g[k].sort((a, b) => b.ppm - a.ppm) }) };
  }
  for (const id of sea) (d[id] ??= {}).sea = true;
  for (const b of deals) if (b.band === 'land' && b.district_id != null && b.n > 0) (d[b.district_id] ??= {}).deal = { n: b.n, p25: b.p25, med: b.n >= MIN_POS ? b.med : null, p75: b.p75 };
  return { d };
}

/** Price to start a study with: the median of the district's recorded land deals. Frontage plots get no starting price. */
export const startPrice = (x: LandData, id: number | null): number | null => { const m = id == null ? null : x.d[id]?.deal?.med; return m != null ? Math.round(m) : null; };

/** What an ad's price per m² may be compared with. Only a residential plot inside its district has a like-for-like deal median. */
export function compareWith(o: { ptype?: string | null; gp?: Pos | null; district_id: number | null; map_district_id?: number | null }, districtMed: number | null, x: LandData | null): { kind: 'all' | 'land' | 'front' | 'wait'; med: number | null } {
  if (o.ptype !== 'land') return { kind: 'all', med: districtMed };
  if (o.gp && o.gp !== 'i') return { kind: 'front', med: null };
  if (!x) return { kind: 'wait', med: null };
  const m = x.d[landDistrict(o) ?? -1]?.deal?.med ?? null;
  return m != null ? { kind: 'land', med: m } : { kind: 'all', med: districtMed };
}

const NAME: Record<Pos, [string, string]> = {
  s: ['على البحر أو الكورنيش', 'On the sea or Corniche'], m: ['على شارع رئيسي', 'On a main street'], b: ['ظهير محور رئيسي', 'Behind a main road'],
  c: ['تجارية داخل الحي', 'Commercial, inside the district'], i: ['سكنية داخل الحي', 'Residential, inside the district'],
};
export const posName = (k: Pos, ar: boolean) => NAME[k][ar ? 0 : 1];
