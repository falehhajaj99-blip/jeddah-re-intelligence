/** Facts an imported ad row lacks, taken from the ad's own page or from the same flat on the other platform.
 *  Bayut rows carry no description: most give the whole plot's area for one flat, while the description states the flat's own. */
export type FactRow = { id: string; source?: string | null; source_url?: string | null; ptype?: string | null; price_sar: number | null; area_m2: number | null; lng: number | null; lat: number | null;
  loc_kind?: string | null; area_ad?: number | null; area_bad?: boolean | null; area_src?: AreaSrc | null; fix?: string | null; units?: [number, number][] };
/** text: the ad's own text in our data; read: its description, read on the ad's page; list: the project's price list on such a page; twin: the same price at the same spot on Aqar */
export type AreaSrc = 'text' | 'read' | 'list' | 'twin';

const adNo = (o: FactRow) => Number(o.source_url?.match(/(\d{5,12})(?:\.html)?$/)?.[1] ?? 0);
const metres = (a: { lng: number | null; lat: number | null }, lng: number, lat: number) => Math.hypot((a.lat! - lat) * 110_700, (a.lng! - lng) * 103_500);

/** Ads whose own text names one district while their pin stands in another, 4 km or more away (all open ads compared, 30 Dec 2026, each read by hand).
 *  Left out: ads whose other copies confirm the pin, spelling slips (البوادي for البوادر) and area names in common use (الحمدانية, النور). The value is the district the ad names. */
const DOUBT: Record<number, string> = { 88100150: 'الروضة', 88100100: 'الروضة', 6691066: 'الفيحاء', 6999154: 'الربوة' };
export const pinDoubt = (o: FactRow): string | null => (o.loc_kind === 'pin' ? DOUBT[adNo(o)] ?? null : null);

/** The two sides of a plot as the ad states them ("20 × 30"), only when they multiply to the stated area within 4%. */
export function plotDims(text: string, area: number | null): [number, number] | null {
  if (!area) return null;
  const t = text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.');
  for (const m of t.matchAll(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:متر|م)?\s*[*×xX]\s*(\d{1,3}(?:[.,]\d{1,2})?)/g)) {
    const a = Number(m[1].replace(',', '.')), b = Number(m[2].replace(',', '.'));
    if (a >= 5 && b >= 5 && Math.abs((a * b) / Number(area) - 1) <= 0.04) return [a, b];
  }
  return null;
}

/** Areas read in the description of the ad itself (28 Dec 2026). */
const READ: Record<number, number> = { 88032085: 116, 88071472: 109, 88040823: 98 };

/** Aqar ads read by hand on 30 Dec 2026: ad number, the price it had then, the area its text gives for that price, and the price the text corrects it to.
 *  Used only while the price is still the one that was read, because an advertiser may change the unit. */
const READ_AQAR: Record<number, [price: number, area: number, right?: number]> = {
  7012137: [320_000, 130], 6736285: [290_000, 79], 6817520: [699_000, 148], 6939346: [410_000, 143], 6883165: [696_000, 58], 6876698: [360_000, 100], 6868346: [32_500_000, 6100],
  6543080: [50_000_000, 9982], 7003632: [309_000, 110], 7015405: [275_000, 77], 6957137: [290_000, 85], 6845131: [559_000, 118], 6812563: [395_000, 74.83], 6758924: [390_000, 165],
  7012918: [555_000, 130], 7010724: [529_000, 101], 6995864: [22_500_000, 1125], 6944631: [599_000, 210], 6976956: [5_000_000, 170, 500_000], 6828265: [480_000, 117.73],
  6890148: [550_000, 450], 7010520: [435_000, 101], 6988518: [239_999, 78], 6648706: [8_500_000, 835.5], 7018779: [3_200_000, 118],
};

/** One project whose ads are pinned in the street, on neighbours and up to 2 km away. The licence data of Bayut ads 88032085, 88071472 and 88040823
 *  (one from each group of pins) names one plot: 610/A of plan 3/238/ع, 22 x 30 m, a 20 m street on its east side. The empty plot of that size and
 *  position holds five more of its pins. `units`: price and area as listed in 88032085. */
const PROJECTS = [{
  no: '610/أ', lng: 39.151088, lat: 21.58649, plot: 660, reach: 250, far: [[39.147256, 21.60348]], prices: [340_000, 600_000],
  aqar: [6765457, 6765478, 6766087, 6781475, 6766182, 6766081, 6794807, 6852879, 6852784, 6737340, 6819265, 6820977, 6898614],
  units: [[565_000, 143], [465_000, 116], [360_000, 78], [350_000, 77]], near: 80,
}];

/** Puts the ads of a project whose plot is known on that plot. */
export function placeByDeed<T extends FactRow>(o: T): T {
  if (o.ptype !== 'apartment' || o.lng == null || o.lat == null || o.loc_kind !== 'pin' || !o.price_sar) return o;
  const price = Number(o.price_sar), area = Number(o.area_m2);
  for (const p of PROJECTS) {
    const mine = o.source === 'aqar' ? p.aqar.includes(adNo(o))
      : o.source === 'bayut' && area === p.plot && price >= p.prices[0] && price <= p.prices[1] && (metres(o, p.lng, p.lat) < p.reach || p.far.some(([a, b]) => metres(o, a, b) < 10));
    if (mine) return { ...o, lng: p.lng, lat: p.lat, fix: p.no };
  }
  return o;
}

/** The flat's own area where the row has only the plot's: read on the ad's page, or from the project's price list. `was`: the row before it was moved. */
export function readArea(o: FactRow, was: FactRow): { area: number; src?: AreaSrc; price?: number } | null {
  if (o.source === 'aqar') { const r = READ_AQAR[adNo(o)]; return r && Number(o.price_sar) === r[0] ? { area: r[1], src: r[1] === Number(was.area_m2) ? undefined : 'text', price: r[2] } : null; }
  if (o.source !== 'bayut') return null;
  const own = READ[adNo(o)]; if (own) return { area: own, src: 'read' };
  const p = o.fix ? PROJECTS.find((x) => x.no === o.fix) : null; if (!p || metres(was, p.lng, p.lat) > p.near) return null;
  const u = p.units.find(([price]) => Math.abs(Number(o.price_sar) / price - 1) < 0.0005); return u ? { area: u[1], src: 'list' } : null;
}

/** Bayut flats whose area cannot be right take it from Aqar ads with exactly the same price within about 60 m, when those agree within 3%.
 *  Tested on 2,022 Bayut flats whose own area is sound: 94% matched within 5%. The card says where the figure comes from. */
export function twinAreas<T extends FactRow>(all: T[]): T[] {
  const by = new Map<number, T[]>();
  for (const o of all) if (o.source === 'aqar' && o.ptype === 'apartment' && o.loc_kind === 'pin' && o.lng != null && o.price_sar && o.area_m2 && !o.area_bad) { const k = Number(o.price_sar); by.set(k, [...(by.get(k) ?? []), o]); }
  // wider evidence, closer in: any flat within 25 m with exactly this price, or a unit at this price in an ad's own list
  const spot = new Map<string, T[]>(), cell = (o: T, i = 0, j = 0) => `${Math.floor(o.lng! / 0.0003) + i}|${Math.floor(o.lat! / 0.0003) + j}`;
  for (const o of all) if (o.ptype === 'apartment' && (o.loc_kind === 'pin' || o.loc_kind === 'manual') && o.lng != null && o.lat != null) spot.set(cell(o), [...(spot.get(cell(o)) ?? []), o]);
  const sameSpot = (o: T): number[] => [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => spot.get(cell(o, i, j)) ?? [])).filter((q) => q.id !== o.id && metres(q, o.lng!, o.lat!) <= 25).flatMap((q) => {
    const plot = !q.area_src && Number(q.area_m2) >= 300; // may itself be the plot's
    return [...(!q.area_bad && !plot && q.area_m2 && Number(q.price_sar) === Number(o.price_sar) ? [Number(q.area_m2)] : []), ...(q.units ?? []).filter(([p]) => p === Number(o.price_sar)).map(([, a]) => a)];
  }).filter((a) => Number(o.price_sar) / a >= 2000 && Number(o.price_sar) / a <= 26_000).sort((a, b) => a - b);
  return all.map((o) => {
    if (o.source !== 'bayut' || o.ptype !== 'apartment' || !o.area_bad || o.loc_kind !== 'pin' || o.lng == null || o.lat == null || !o.price_sar) return o;
    const xs = (by.get(Number(o.price_sar)) ?? []).filter((q) => Math.abs(q.lng! - o.lng!) < 0.0006 && Math.abs(q.lat! - o.lat!) < 0.00055).map((q) => Number(q.area_m2)).sort((a, b) => a - b);
    if (!xs.length) xs.push(...sameSpot(o)); // 94% right within 5% in the same kind of test (5,213 flats, 30 Dec 2026)
    if (!xs.length || xs[xs.length - 1] / xs[0] > 1.03) return o;
    return { ...o, area_m2: xs[xs.length >> 1], area_bad: undefined, area_src: 'twin' as const };
  });
}
