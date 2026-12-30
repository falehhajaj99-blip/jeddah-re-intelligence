/** Checks an imported ad's price and area against what its type can plausibly cost per m², and against its own text.
 *  Advertisers often type the whole project's land area (or drop / add zeros in the price). A figure is replaced only
 *  by one the ad itself states in words; otherwise it is marked and never used in a calculation. */
export type CheckRow = { source?: string | null; ptype?: string | null; price_sar: number | null; area_m2: number | null; title: string; notes: string | null };
export type Checked = { price_sar: number | null; area_m2: number | null; area_src?: 'text'; price_src?: 'text'; area_bad?: boolean; price_bad?: boolean };

/** Plausible SAR/m² by type in Jeddah: just outside the 0.2% and 99.8% points of ads whose area is a normal unit size. */
const PPM: Record<string, [number, number]> = { apartment: [2000, 26000], floor: [1500, 20000], villa: [1300, 32000], building: [1000, 38000], commercial: [1000, 90000], resthouse: [250, 20000], land: [60, 26000] };
const MAX_AREA: Record<string, number> = { apartment: 1000, floor: 1000, villa: 5000 };
/** The one area a Bayut title states ("بمساحة 125م"). Its rows carry no other text. A roof or a "from" size is not the flat's. */
export function titleArea(o: CheckRow): number | null {
  if (o.source !== 'bayut' || o.ptype !== 'apartment' || !o.price_sar) return null;
  const t = latin(o.title), xs = [...t.matchAll(/(\d{2,3})\s*(?:م(?![\u0621-\u064A])|متر)/g)].filter((m) => !/(?:سطح|حديق|من|شارع|بعد)[^\d]{0,8}$/.test(t.slice(0, m.index!))).map((m) => Number(m[1]));
  const a = one(xs); return a && a >= 30 && inRange('apartment', Number(o.price_sar), a) ? a : null;
}
/** The least a whole property of the type can cost. */
const MIN_PRICE: Record<string, number> = { apartment: 100_000, floor: 150_000, villa: 250_000, building: 450_000, land: 50_000, commercial: 80_000, resthouse: 100_000 };

const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/٫/g, '.').replace(/[٬]/g, ',').replace(/[*_\u200e\u200f\u2060-\u206f\u0640]/g, '');
const val = (s: string) => Number(s.replace(/[,،](?=\d{3}(?!\d))/g, '').replace(/[,،]/g, '.'));
const NUM = '(\\d{1,3}(?:[,،]\\d{3})+(?:\\.\\d+)?|\\d+(?:[.,،]\\d+)?)';
const words = (o: CheckRow) => latin((o.notes ?? '').startsWith(o.title) ? (o.notes ?? '').slice(o.title.length) : o.notes ?? '');

const inRange = (t: string, price: number, area: number) => { const r = PPM[t]; if (!r) return true; const p = price / area; return p >= r[0] && p <= r[1] && area <= (MAX_AREA[t] ?? Infinity); };
/** All figures agree within 3%: one statement, not a list of unit sizes. */
const one = (xs: number[]) => (xs.length && Math.max(...xs) / Math.min(...xs) <= 1.03 ? xs[0] : null);

/** Areas the text gives, most specific wording first. */
export function textAreas(text: string, t: string): number[][] {
  const land = t === 'villa' || t === 'building' || t === 'land' || t === 'resthouse';
  const least = t === 'apartment' || t === 'floor' ? 30 : 15;
  // "المساحات من 59 م² وتصل إلى 411" is a range of units, not this unit; "شارع 15 م", "بعرض 25 متر", "على بعد 300 متر" are widths and distances, not areas
  const grab = (re: RegExp) => [...text.matchAll(re)].filter((m) => !/(?:شارع|شوارع|عرض|عرضه|طريق|طول|ارتفاع|بعد|واجه[ةه]|ممر|ارتداد)[^\n\d]{0,12}$|مساحات[^\n\d]{0,14}$|(?:من|[إا]ل[ىي]|تبد[أا]|تصل)\s*:?\s*$/.test(text.slice(Math.max(0, m.index! - 26), m.index! + m[0].indexOf(m[1])))).map((m) => val(m[1])).filter((v) => v >= least && v <= 200_000);
  const lead = land ? '(?:مساح[ةه]\\s*(?:ال)?(?:[أا]رض|قطع[ةه])|المساح[ةه]\\s*(?:ال)?(?:[أا]رض))' : '(?:مساح[ةه]\\s*(?:ال)?(?:شق[ةه]|وحد[ةه]|روف|محل|معرض|دور|ملحق)|المساح[ةه]\\s*(?:ال)?(?:[إا]جمالي[ةه]|صافي[ةه]))';
  return [grab(new RegExp(`${lead}[^\\d\\n]{0,14}${NUM}`, 'g')), grab(new RegExp(`(?:ب?مساح[ةه]|المساح[ةه]|مساحته[ا]?)(?!\\s*(?:البناء|المباني|بناء|مباني|ال?سطح|الحوش|الميزان))[^\\d\\n]{0,10}${NUM}(?!\\s*(?:[-–إ]|الى|وحد|شق))`, 'g')),
    land ? [] : grab(new RegExp(`${NUM}\\s*(?:م²|م2|متر\\s*مربع|متر|م(?![\\u0621-\\u064A]))`, 'g'))];
}
/** Prices the text gives ("السعر 339 الف", "2,250,000 ريال"). */
export function textPrices(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(new RegExp(`(?<![\\d.,])${NUM}\\s*(مليون(?:\\s*و\\s*(?:(\\d{2,3})(?:\\s*[أا]لف|(?!\\d|\\s*(?:م|شق|غرف|سن)))|(نصف?|ربع)))?|[أا]لف|ريال|ر\\.?س)`, 'g'))) {
    const before = text.slice(Math.max(0, m.index! - 40), m.index!), after = text.slice(m.index! + m[0].length, m.index! + m[0].length + 14);
    if (/دخل|[إا]يجار|مؤجر|دفع[ةه]|عربون|قسط|تمويل|خصم|توفير|رهن|سعي|المتر/.test(before.split('\n').pop()!) || /للمتر|سنوي|شهري/.test(after)) continue;
    const u = m[2]; let v = val(m[1]);
    if (u.startsWith('مليون')) v = v * 1e6 + (m[3] ? Number(m[3]) * 1e3 : m[4] ? (m[4] === 'ربع' ? 250_000 : 500_000) : 0); else if (/لف$/.test(u) && v < 10_000) v *= 1e3;
    if (v >= 50_000 && v < 1e9) out.push(v);
  }
  return out;
}

export function checkAd(o: CheckRow): Checked {
  const t = o.ptype ?? '', price = o.price_sar ? Number(o.price_sar) : null, area = o.area_m2 ? Number(o.area_m2) : null;
  const base: Checked = { price_sar: price, area_m2: area };
  if (!PPM[t] || (o.source !== 'aqar' && o.source !== 'bayut')) return base;
  const text = words(o);
  const tp = textPrices(text);
  // a price no such property can have
  const low = price != null && price < MIN_PRICE[t];
  // an area that fits the price is right even if the price per m² is unusual, when the text says the same
  const ppm = price && area ? price / area : 0;
  const sane = area != null && area <= (MAX_AREA[t] ?? Infinity) && ppm >= PPM[t][0] / 2 && ppm <= PPM[t][1] * 1.5;
  const said = area != null && textAreas(text, t).some((xs) => xs.some((v) => Math.abs(v / area - 1) <= 0.03));
  if (price && area && !low && inRange(t, price, area)) return base;
  if (price == null) return area != null && area > (MAX_AREA[t] ?? Infinity) ? { ...base, ...fixArea(text, t, null) } : base;
  if (area == null) return low ? { ...base, price_bad: true } : base;
  if (said || low || t === 'land') {
    // the area is right (or it is a plot): the price is the odd one
    const okp = one(tp.filter((v) => v >= MIN_PRICE[t] && inRange(t, v, area)));
    if (okp) return { price_sar: okp, area_m2: area, price_src: 'text' };
    if (said && sane && !low && t !== 'land') return base; // stated twice: unusual, but the advertiser's own figure
    if (said && !sane && !low && t !== 'land') return { ...base, ...fixArea(text, t, price) };
    if (t === 'land') { const a = fixArea(text, t, price); if (a.area_src) return { ...base, ...a }; }
    return { ...base, price_bad: true };
  }
  const own = titleArea(o); if (own) return { ...base, area_m2: own, area_src: 'text' };
  return { ...base, ...fixArea(text, t, price) };
}
function fixArea(text: string, t: string, price: number | null): Partial<Checked> {
  for (const xs of textAreas(text, t)) {
    const a = one(xs.filter((v) => (price ? inRange(t, price, v) : v <= (MAX_AREA[t] ?? Infinity))));
    if (a) return { area_m2: a, area_src: 'text' };
  }
  // a list of units: the one listed at this ad's price
  const u = price && t === 'apartment' ? one(unitList(text).filter(([p, v]) => Math.abs(p / price - 1) < 0.004 && inRange(t, price, v)).map(([, v]) => v)) : null;
  return u ? { area_m2: u, area_src: 'text' } : { area_bad: true };
}

/** The units an ad lists with a price each ("4 غرف بمساحة 130 السعر 320 الف"), as [price, area]. An entry with two different areas is left out. */
export function unitList(raw: string): [number, number][] {
  const text = latin(raw), marks: { i: number; p?: number; a?: number }[] = [];
  for (const m of text.matchAll(new RegExp(`(?<![\\d.,])${NUM}\\s*(مليون(?:\\s*و\\s*(\\d{2,3})(?!\\d))?|[أا]لف|ريال|ر\\.?س)|(?:السعر|سعر|بسعر|بـ)[^\\d\\n]{0,14}${NUM}`, 'g'))) {
    const line = text.slice(Math.max(0, m.index! - 40), m.index!).split('\n').pop()!;
    if (/دخل|[إا]يجار|مؤجر|دفع[ةه]|عربون|قسط|خصم|توفير|سعي|المتر|السابق|كان|بدل/.test(line)) continue;
    let v = val(m[1] ?? m[4]); if (m[2]?.startsWith('مليون')) v = v * 1e6 + (m[3] ? Number(m[3]) * 1e3 : 0); else if (v < 10_000) v *= 1e3;
    if (v >= 100_000 && v < 2e7) marks.push({ i: m.index!, p: v });
  }
  for (const m of text.matchAll(new RegExp(`(?:مساح[ةه][^\\d\\n]{0,14})${NUM}|${NUM}\\s*(?:م²|م2|متر|م(?![\\u0621-\\u064A]))`, 'g'))) {
    const before = text.slice(Math.max(0, m.index! - 18), m.index!), v = val(m[1] ?? m[2]);
    if (/(?:شارع|عرض|طريق|طول|بعد|سطح|حوش|حديق[ةه]|واجه[ةه]|من|[إا]ل[ىي])[^\n\d]{0,10}$/.test(before) || /سطح|[أا]رض/.test(m[0])) continue;
    if (v >= 30 && v <= 600) marks.push({ i: m.index!, a: v });
  }
  marks.sort((x, y) => x.i - y.i);
  const areaFirst = marks[0]?.a != null, seq = areaFirst ? marks : [...marks].reverse(), out: [number, number][] = [];
  let areas: number[] = [];
  for (const k of seq) { if (k.a != null) areas.push(k.a); else { if (areas.length && Math.max(...areas) / Math.min(...areas) <= 1.03) out.push([k.p!, areas[0]]); areas = []; } }
  return out;
}
