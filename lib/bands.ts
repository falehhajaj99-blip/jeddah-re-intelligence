import { median, quantile } from './format';

/** Deeds after 2023 name no property type, so deals are compared with offers inside the area range where the 2023 deeds,
 *  which do name it, are nearly all one type. The database function deal_bands() uses the same ranges. */
export const BANDS = {
  apartment: { min: 60, max: 200, share: 99.3, ar: 'شقق', en: 'Apartments' },
  land: { min: 300, max: 1200, share: 97.9, ar: 'أراضٍ سكنية', en: 'Residential land' },
} as const;
export type Band = keyof typeof BANDS;
export const BAND_KEYS = ['apartment', 'land'] as const;

export type DealBand = { district_id: number | null; band: Band; n: number; p25: number | null; med: number | null; p75: number | null; area: number | null; n_prev: number; med_prev: number | null };
export type OfferBand = { district_id: number | null; band: Band; n: number; p25: number; med: number; p75: number; area: number };

/** Below this many on either side the medians are shown but no difference is worked out. */
export const MIN_N = 10;
export const gapOf = (d?: { n: number; med: number | null }, o?: { n: number; med: number | null }) =>
  d && o && d.n >= MIN_N && o.n >= MIN_N && d.med && o.med ? o.med / d.med - 1 : null;

type Row = { ptype?: string | null; title: string; notes: string | null; land_use?: string | null; kind?: string; status?: string; price_sar: number | null; area_m2: number | null; area_bad?: boolean | null; area_src?: string | null; district_id: number | null; map_district_id?: number | null; gp?: string | null };

/** A plot sold as commercial. "Backs onto commercial land" or "near a commercial street" is not. */
export function commercialLand(o: Pick<Row, 'title' | 'notes' | 'land_use'>): boolean {
  if (o.land_use === 'تجاري') return true;
  const s = `${o.title}\n${o.notes ?? ''}`;
  for (const m of s.matchAll(/(?:أرض|ارض|الأرض|الارض|للأرض|أراضي|اراضي|قطعة)\s+(?:ال)?تجاري/gu)) {
    if (!/(?:خلفي\S*|ظهير\S*|ضهير\S*|بجوار|بجانب|قرب|قريب\S*|أمام|امام)\s*(?:من\s+)?$/u.test(s.slice(Math.max(0, m.index - 16), m.index))) return true;
  }
  return false;
}

export function bandOf(o: Row): Band | null {
  if (!o.price_sar || !o.area_m2 || o.area_bad || o.area_src === 'twin' || o.area_src === 'list' || (o.status && o.status !== 'open') || (o.kind && o.kind !== 'sale')) return null;
  const b = o.ptype === 'apartment' || o.ptype === 'land' ? o.ptype : null;
  if (!b || o.area_m2 < BANDS[b].min || o.area_m2 > BANDS[b].max) return null;
  // plots on the sea, the Corniche or a main street are a market of their own (lib/landPrices.ts)
  return b === 'land' && (commercialLand(o) || o.gp === 's' || o.gp === 'm' || o.gp === 'c') ? null : b;
}

/** Asking price per m² by district and type (district_id null = all Jeddah). Give it the cleaned list, never raw rows. */
export function offerBands(rows: Row[]): OfferBand[] {
  const g = new Map<string, { x: number[]; a: number[] }>();
  for (const o of rows) {
    const band = bandOf(o); if (!band) continue;
    const id = o.district_id ?? o.map_district_id ?? null;
    for (const k of id == null ? [`|${band}`] : [`|${band}`, `${id}|${band}`]) {
      const v = g.get(k) ?? { x: [], a: [] }; g.set(k, v);
      v.x.push(o.price_sar! / o.area_m2!); v.a.push(o.area_m2!);
    }
  }
  return [...g].map(([k, v]) => {
    const [id, band] = k.split('|');
    return { district_id: id ? Number(id) : null, band: band as Band, n: v.x.length, p25: quantile(v.x, 0.25)!, med: median(v.x)!, p75: quantile(v.x, 0.75)!, area: median(v.a)! };
  });
}
