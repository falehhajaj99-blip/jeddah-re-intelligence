/** Reads a pasted property ad (Arabic or English) into offer fields. Every value is a guess the person checks before saving. */
export type PType = 'land' | 'apartment' | 'villa' | 'floor' | 'building' | 'commercial' | 'resthouse' | 'other';
export type DistrictName = { id: number; ar: string; en: string };
export type Parsed = {
  title: string; kind: 'sale' | 'investment'; ptype: PType | null; price: number | null; area: number | null;
  ppm: number | null; priceFromPpm: boolean; district: number | null; streetW: number | null; url: string | null;
};

export const PTYPES: { k: PType; ar: string; en: string }[] = [
  { k: 'land', ar: 'أرض', en: 'Land' }, { k: 'apartment', ar: 'شقة', en: 'Apartment' }, { k: 'villa', ar: 'فيلا', en: 'Villa' }, { k: 'floor', ar: 'دور', en: 'Floor' },
  { k: 'building', ar: 'عمارة', en: 'Building' }, { k: 'commercial', ar: 'تجاري (محل، معرض، مركز، مكتب)', en: 'Commercial (shop, showroom, centre, office)' },
  { k: 'resthouse', ar: 'استراحة', en: 'Rest house' }, { k: 'other', ar: 'أخرى', en: 'Other' },
];

const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
/** "1,500,000" / "1٬500٬000" / "1.5" → number */
const toNum = (s: string) => Number(s.replace(/[,،٬\s]/g, '').replace('٫', '.'));
const N = '(\\d{1,3}(?:[,،٬]\\d{3})+|\\d+(?:[.٫]\\d+)?)';
export const normName = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\s\-'’ـ]+/g, '').replace(/^(حي)/, '').replace(/^(al|ال)/, '');

function scaled(n: number, unit: string | undefined) {
  if (!unit) return n;
  if (/مليون|million|m\b/i.test(unit)) return n * 1e6;
  if (/الف|ألف|k\b|thousand/i.test(unit)) return n * 1e3;
  return n;
}

export function parseListing(raw: string, districts: DistrictName[]): Parsed {
  const t = digits(raw).replace(/\u00a0/g, ' ');
  const url = t.match(/https?:\/\/[^\s"'<>]+/)?.[0] ?? null;
  const body = t.replace(/https?:\/\/[^\s"'<>]+/g, ' ');
  const low = body.toLowerCase();

  // area: a number next to m² / متر مربع / م2, or after "المساحة"
  let area: number | null = null;
  const am = body.match(new RegExp(`(?:المساحه|المساحة|مساحة|مساحه|area)\\s*[:：]?\\s*${N}`, 'i'));
  if (am) { const v = toNum(am[1]); if (v >= 10 && v < 10_000_000) area = v; }
  if (area == null) {
    const unit = new RegExp(`${N}\\s*(?:م²|م2|م\\s?2|متر\\s*مربع|مترمربع|متر(?![\\u0600-\\u06FF])|م(?![\\u0600-\\u06FF])|m²|m2|sqm|sq\\.?\\s*m)(?!\\s*(?:شارع|street))`, 'gi');
    for (const m of body.matchAll(unit)) {
      const before = body.slice(Math.max(0, (m.index ?? 0) - 14), m.index ?? 0);
      if (/(?:شارع|street|عرض|بعرض)\s*$/i.test(before)) continue;
      const v = toNum(m[1]); if (v >= 10 && v < 10_000_000) { area = v; break; }
    }
  }

  // price per m²
  let ppm: number | null = null;
  const pm = body.match(new RegExp(`(?:سعر\\s*المتر|المتر\\s*ب|للمتر|ريال\\s*للمتر|per\\s*m²?|/\\s*م²?)\\s*[:：]?\\s*${N}\\s*(الف|ألف|k)?`, 'i'))
    ?? body.match(new RegExp(`${N}\\s*(?:ريال|ر\\.?س|sar)?\\s*(?:للمتر|/\\s*م²|/\\s*م2|/m²|/m2|per\\s*m)`, 'i'));
  if (pm) { const v = scaled(toNum(pm[1]), pm[2]); if (v >= 50 && v < 200_000) ppm = v; }

  // total price: after "السعر"/"price", or a number with مليون/ألف/ريال/SAR that is not the per-metre price
  let price: number | null = null;
  const cands: number[] = [];
  const re = new RegExp(`(?:(?:السعر|سعر|بسعر|المطلوب|price|asking)\\s*(?:الاجمالي|الإجمالي|الكلي|total)?\\s*[:：]?\\s*(?:sar|ريال|ر\\.?\\s?س)?\\s*)?${N}\\s*(مليون|million|الف|ألف|k|ريال|ر\\.?\\s?س|sar)?`, 'gi');
  for (const m of body.matchAll(re)) {
    const lead = /^(?:السعر|سعر|بسعر|المطلوب|price|asking)/i.test(m[0]);
    if (!m[2] && !lead) continue;
    const after = body.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 12);
    if (/^\s*(?:للمتر|\/\s*م|\/m|per)/i.test(after)) continue;
    if (/^سعر\s*المتر/.test(m[0])) continue;
    const v = scaled(toNum(m[1]), m[2]);
    if (v >= 10_000 && v < 5_000_000_000) cands.push(v);
  }
  if (cands.length) price = Math.max(...cands);
  let priceFromPpm = false;
  if (!price && ppm && area) { price = Math.round(ppm * area); priceFromPpm = true; }

  // property type
  const has = (re: RegExp) => re.test(low);
  let ptype: PType | null = null;
  if (has(/عماره|عمارة|مبنى|بنايه|بناية|building/)) ptype = 'building';
  else if (has(/فيلا|فله|فلة|دبلكس|دوبلكس|قصر|villa|duplex/)) ptype = 'villa';
  else if (has(/شقه|شقة|apartment|flat/)) ptype = 'apartment';
  else if (has(/محل|معرض|مركز|مكتب|مستودع|تجاري|مول|showroom|shop|office|warehouse|commercial/)) ptype = 'commercial';
  else if (has(/ارض|أرض|land|plot|بلك|بلوك/)) ptype = 'land';

  const kind: Parsed['kind'] = has(/استثمار|استثماري|invest|للاستثمار|شراكه|شراكة/) && !has(/للبيع|for sale/) ? 'investment' : 'sale';

  // street width: "شارع 20" / "شارع عرض 30 م" / "30m street"
  let streetW: number | null = null;
  const sm = body.match(/(?:شارع|street)\s*(?:عرض|بعرض|width)?\s*[:：]?\s*(\d{1,3})\s*(?:م|متر|m)?/i) ?? body.match(/(\d{1,3})\s*(?:م|m)\s*(?:street|شارع)/i);
  if (sm) { const v = Number(sm[1]); if (v >= 6 && v <= 120) streetW = v; }

  // district: the longest district name found in the text
  const nt = normName(body);
  let district: number | null = null, best = 0;
  for (const d of districts) {
    for (const nm of [d.ar, d.en]) {
      const k = normName(nm);
      if (k.length >= 3 && k.length > best && nt.includes(k)) { district = d.id; best = k.length; }
    }
  }

  const first = body.split(/\n/).map((s) => s.trim()).find((s) => s.length > 3) ?? '';
  const title = first.slice(0, 120);
  return { title, kind, ptype, price, area, ppm: ppm ?? (price && area ? Math.round(price / area) : null), priceFromPpm, district, streetW, url };
}
