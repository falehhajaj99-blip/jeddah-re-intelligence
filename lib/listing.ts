/** Reads a pasted property ad (Arabic or English) into offer fields. Every value is a guess the person checks before saving. */
export type PType = 'land' | 'apartment' | 'villa' | 'floor' | 'building' | 'commercial' | 'resthouse' | 'other';
export type DistrictName = { id: number; ar: string; en: string };
export type Parsed = {
  title: string; kind: 'sale' | 'investment'; ptype: PType | null; price: number | null; area: number | null;
  ppm: number | null; priceFromPpm: boolean; district: number | null; streetW: number | null; url: string | null;
};

export const PTYPES: { k: PType; ar: string; en: string }[] = [
  { k: 'land', ar: 'أرض', en: 'Land' }, { k: 'apartment', ar: 'شقة', en: 'Apartment' }, { k: 'villa', ar: 'فيلا', en: 'Villa' }, { k: 'floor', ar: 'دور سكني', en: 'Floor' },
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

/** Plot details an ad states in words: facade, corner, street widths, dimensions, plan and plot numbers, extras.
 *  Only what the ad text says; nothing is inferred. */
export type AdFeatures = {
  facade: string[]; streets: number | null; corner: boolean; widths: number[]; dims: [number, number] | null;
  plan: string | null; plot: string | null; extras: { k: string; ar: string; en: string }[];
};
const DIRS: [RegExp, string, string][] = [[/شمال/, 'شمالية', 'north'], [/جنوب/, 'جنوبية', 'south'], [/شرق/, 'شرقية', 'east'], [/غرب/, 'غربية', 'west']];
const EXTRAS: [RegExp, string, string, string][] = [
  [/(?:حديقه|حديقة|منتزه|ممشى)/, 'park', 'قريبة من حديقة أو ممشى', 'near a park or walkway'],
  [/(?:مسجد|جامع)/, 'mosque', 'قريبة من مسجد', 'near a mosque'],
  [/(?:مدرسه|مدرسة|مدارس)/, 'school', 'قريبة من مدارس', 'near schools'],
  [/(?:صك\s*(?:الكتروني|إلكتروني|الكترونى)|صك\s*الكتروني)/, 'edeed', 'صك إلكتروني', 'electronic deed'],
  [/(?:على|يطل\s*على|تطل\s*على)?\s*(?:البحر|الكورنيش|بحريه|بحرية)/, 'sea', 'قرب البحر أو الكورنيش', 'near the sea or corniche'],
  [/(?:مسوره|مسورة|سور)/, 'fenced', 'مسوّرة', 'fenced'],
  [/(?:مخطط\s*معتمد|معتمد)/, 'approved', 'مخطط معتمد', 'approved plan'],
  [/(?:خدمات\s*(?:متوفره|متوفرة|مكتمله|مكتملة)|كهرباء|صرف\s*صحي)/, 'services', 'الخدمات متوفرة (كما يذكر الإعلان)', 'utilities available (per the ad)'],
  [/(?:شارع\s*تجاري|تجاري)/, 'commercial', 'تجاري أو على شارع تجاري', 'commercial or on a commercial street'],
  [/(?:صافي|صافى|نهائي)/, 'net', 'السعر صافٍ أو نهائي', 'net or final price'],
  [/(?:قابل\s*للتفاوض|للتفاوض|سوم)/, 'nego', 'السعر قابل للتفاوض', 'price negotiable'],
  [/(?:رهن|مرهون)/, 'mortgage', 'يذكر رهناً', 'mentions a mortgage'],
];
export function adFeatures(raw: string | null | undefined): AdFeatures {
  const t = digits(raw ?? '').replace(/\u00a0/g, ' ').replace(/https?:\/\/\S+/g, ' ');
  const facade: string[] = [];
  // a facade word (واجهة/وجهه/الاتجاه) followed within ~30 characters by directions; else "شارع 16 شرقي"; else a lone direction adjective on its own line
  const near = [...t.matchAll(/(?:واجه|وجهه|وجهة|الاتجاه|اتجاه)[\u0621-\u064A]*\s*[:/：\-()]*\s*([^\n]{0,30})/g)].map((m) => m[1]).join(' ');
  const ftxt = near || (t.match(/شارع\s*\d{1,3}\s*(?:م|متر)?\s*((?:شمالي|جنوبي|شرقي|غربي)[هة]?)/)?.[1] ?? '') || (t.match(/(?:^|\n)\s*((?:شمالي|جنوبي|شرقي|غربي)[هة]?)\s*(?:$|\n)/)?.[1] ?? '');
  for (const [re, a] of DIRS) if (re.test(ftxt)) facade.push(a);
  let streets: number | null = null;
  if (/(?:اربع|أربع|4)\s*(?:شوارع)/.test(t)) streets = 4;
  else if (/(?:ثلاث|ثلاثة|ثلاثه|3)\s*(?:شوارع)/.test(t)) streets = 3;
  else if (/(?:شارعين|2\s*شوارع)/.test(t)) streets = 2;
  const corner = /(?:زاويه|زاوية|ناصيه|ناصية|ركنيه|ركنية|corner)/i.test(t);
  const widths: number[] = [];
  for (const m of t.matchAll(/(?:شارع|الشارع|street)\s*(?:تجاري\s*|امامي\s*|أمامي\s*|خلفي\s*|جانبي\s*)?(?:عرض|بعرض|عرضه|width)?\s*[:/：]?\s*(\d{1,3})(?:\s*(?:م|متر|m)(?![\u0621-\u064A])|\s*(?:امامي|أمامي|خلفي|جانبي)|(?=\s|$|[.,،*]))/gi)) {
    const v = Number(m[1]); if (v >= 6 && v <= 120 && !widths.includes(v)) widths.push(v);
  }
  let dims: [number, number] | null = null;
  const dm = t.match(/(\d{1,3}(?:\.\d+)?)\s*[*×xX]\s*(\d{1,3}(?:\.\d+)?)/);
  if (dm) { const a = Number(dm[1]), b = Number(dm[2]); if (a >= 5 && b >= 5 && a <= 500 && b <= 500) dims = [a, b]; }
  const pm = t.match(/(?:مخطط|رقم\s*المخطط)\s*(?:رقم)?\s*[:：(]?\s*([^\n،,.()\-:]{2,40})/);
  const STOP = /^(?:قطعه|قطعة|القطعه|القطعة|رقم|مساحه|مساحة|مساحتها|المساحه|المساحة|واجهه|واجهة|الواجهه|الواجهة|على|في|بسعر|السعر|شارع|حي|بحي|جزء|الجزء|مطلوب|المطلوب|بمساحة|بمساحه)$/;
  const pw: string[] = []; for (const w of (pm?.[1] ?? '').trim().split(/\s+/)) { if (STOP.test(w) || pw.length >= 3) break; pw.push(w); }
  const plan = pw.length ? pw.join(' ') : null;
  const plot = t.match(/(?:(?:قطعه|قطعة|القطعه|القطعة)\s*(?:رقم|رقمها|no\.?)|رقم\s*(?:ال)?(?:قطعه|قطعة))\s*[:：(]?\s*(\d{1,5})(?!\d)/)?.[1] ?? null;
  const extras = EXTRAS.filter(([re]) => re.test(t)).map(([, k, ar, en]) => ({ k, ar, en }));
  return { facade, streets, corner, widths, dims, plan, plot, extras };
}
