/** How far an ad can be relied on, item by item. There is no score: each item says what was found, and the items are only counted.
 *  Everything comes from the ad itself, the recorded deeds or other real ads. What is not known is said to be missing. */
import { adFeatures } from './listing';
import { posName, type LandRow, type Pos } from './landPrices';
import { n0 } from './format';

/** ok = nothing to question · ask = needs confirming · none = not stated · info = for reading only, no judgement */
export type Mark = 'ok' | 'ask' | 'none' | 'info';
export type Check = { k: string; s: Mark; t: string; d: string; url?: string; q?: string };
/** The Real Estate General Authority's public check of an ad licence. */
export const LICENCE_CHECK = 'https://my.gov.sa/ar/services/20774';
/** Days since we last saw the ad after which it may well be sold or changed. */
export const STALE_DAYS = 7;

export type StudyAd = {
  id: string; ptype?: string | null; title: string; notes: string | null; source?: string | null; price_sar: number | null; area_m2: number | null; price_ad?: number | null; price_bad?: boolean;
  area_src?: string | null; street_w?: number | null; land_use?: string | null; zone?: string | null; district_id: number | null; map_district_id?: number | null; loc_sure?: boolean | null; loc_doubt?: string | null;
  fix?: string | null; seen_at?: string | null; repeats?: number; op?: number | null; gp?: Pos | null; dim?: [number, number] | null;
};
/** Similar recorded deeds: 'wait' while they load, 'mixed' where deeds cannot tell this type apart. */
export type Deals = 'wait' | 'err' | 'mixed' | { n: number; q1: number; med: number; q3: number } | { n: number };
export type Context = { ar: boolean; ppm: number | null; doubt: boolean; loc: 'pin' | 'street' | 'district' | 'manual'; deals: Deals; land?: LandRow; rules: string | null; why?: string | null; today: string };

const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
/** The ad's licence number as its text gives it. A broker's own licence (Fal) is a different number and is not taken. */
export const licenceNo = (text: string): string | null => latin(text).match(/(?:ترخيص|رخصة|رخصه)\s*(?:ال)?(?:إعلان|اعلان)[^\d\n]{0,20}(\d{8,12})(?!\d)/)?.[1] ?? null;
export const saysMortgage = (text: string) => /(?:رهن|مرهون)/.test(text.replace(/(?:غير|ليس|ليست|بدون|لا يوجد|خالي من|خالية من)\s+(?:عليه\s+|عليها\s+|أي\s+|اي\s+)?(?:ال)?(?:رهن|مرهون)\S*/g, ' '));
/** Phone numbers never leave with the ad's details. */
export const noPhones = (s: string) => latin(s).replace(/(?:\+?966|00966|0)[\s-]?5(?:[\s-]?\d){8}/g, '').trim();
export const daysSince = (from: string, to: string) => Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 864e5);

/** Asking prices of the other plots standing the same way in the district (the ad itself left out). */
export function peers(row: LandRow | undefined, pos: Pos | null | undefined, id: string): { n: number; lo: number; hi: number } | null {
  if (!row || !pos || pos === 'i') return null;
  const x = (row[pos]?.ads ?? []).filter((a) => a.id !== id).map((a) => a.ppm);
  return x.length ? { n: x.length, lo: Math.min(...x), hi: Math.max(...x) } : null;
}

type Fact = { ar: string; en: string; has: boolean };
function facts(o: StudyAd): Fact[] {
  const s = `${o.title}\n${o.notes ?? ''}`, f = adFeatures(s), has = (r: RegExp) => r.test(s);
  const street = { ar: 'عرض الشارع', en: 'street width', has: !!o.street_w || f.widths.length > 0 }, facade = { ar: 'الواجهة', en: 'facade', has: f.facade.length > 0 };
  const rooms = { ar: 'عدد الغرف', en: 'rooms', has: has(/غرف|bed/i) }, age = { ar: 'عمر البناء', en: 'building age', has: has(/جديد|تشطيب|عمر\s*(?:العقار|المبنى|البناء|الشقة|الفيلا|العمارة)|سنوات/) || !!o.op };
  if (o.ptype === 'land') return [street, facade, { ar: 'الأضلاع', en: 'side lengths', has: !!f.dims || !!o.dim }, { ar: 'رقم المخطط أو القطعة', en: 'plan or plot number', has: !!f.plan || !!f.plot || !!o.fix }, { ar: 'الاستخدام', en: 'land use', has: !!o.land_use || !!o.zone || has(/سكني|تجاري/) }];
  if (o.ptype === 'apartment' || o.ptype === 'floor') return [rooms, { ar: 'رقم الدور', en: 'floor', has: has(/(?:الدور|دور)\s+(?:ال)?(?:أرضي|ارضي|أول|اول|ثان|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر|أخير|اخير|\d)|روف|ملحق/) }, age, facade];
  if (o.ptype === 'villa') return [rooms, age, street, facade];
  if (o.ptype === 'building') return [{ ar: 'عدد الشقق', en: 'number of units', has: has(/شقق|شقة|شقه|وحد(?:ة|ات)/) }, { ar: 'الدخل السنوي', en: 'yearly income', has: has(/(?:الدخل|دخل(?:ها|ه)?|مدخول|إيجار|ايجار)[^\d٠-٩\n]{0,25}[\d٠-٩]/) }, age, street];
  return [street, facade, age];
}

/** Only the ad's title reached us (Bayut), so what its description says cannot be judged. */
export const titleOnly = (o: StudyAd) => o.source === 'bayut' && (o.notes ?? '').length < 200;

export function studyAd(o: StudyAd, c: Context): Check[] {
  const T = (a: string, e: string) => (c.ar ? a : e), list = (x: string[]) => x.join(c.ar ? '، ' : ', ');
  const out: Check[] = [], add = (k: string, s: Mark, t: string, d: string, x: Partial<Check> = {}) => out.push({ k, s, t, d, ...x });
  const text = `${o.title}\n${o.notes ?? ''}`;

  // price against the market
  const pt = T('السعر مقابل السوق', 'Price against the market'), d = c.deals, front = o.ptype === 'land' && !!o.gp && o.gp !== 'i';
  const ask = T(`كيف وصلتم إلى سعر ${n0(c.ppm)} ر.س للمتر، وهل هو قابل للتفاوض؟`, `How was SAR ${n0(c.ppm)} per m² set, and is it negotiable?`);
  if (!o.price_sar) add('price', 'none', pt, T('الإعلان لا يذكر سعراً.', 'The ad gives no price.'), { q: T('كم السعر المطلوب؟', 'What is the asking price?') });
  else if (!c.ppm) add('price', 'none', pt, T('لا يمكن حساب سعر المتر لأن المساحة غير مؤكدة.', 'The price per m² cannot be worked out because the area is not confirmed.'));
  else if (front) {
    const p = peers(c.land, o.gp, o.id), pos = posName(o.gp!, c.ar);
    if (!p) add('price', 'none', pt, T(`لا يوجد عرض آخر في الحي بالموقع نفسه (${pos})، والصكوك لا تذكر موقع القطعة، فلا مرجع نقارن به.`, `No other ad in the district stands the same way (${pos}) and deeds do not state position, so there is nothing to compare with.`), { q: ask });
    else {
      const lo = c.ppm < p.lo, hi = c.ppm > p.hi, same = p.lo === p.hi ? n0(p.lo) : T(`من ${n0(p.lo)} إلى ${n0(p.hi)}`, `${n0(p.lo)} to ${n0(p.hi)}`);
      add('price', lo || hi ? 'ask' : 'info', pt, T(`${n0(c.ppm)} ر.س/م². ${p.n === 1 ? 'العرض الآخر الوحيد' : `العروض الأخرى (${p.n})`} بالموقع نفسه في الحي (${pos}): ${same}. ${hi ? 'هذا أعلى منها.' : lo ? 'هذا أقل منها.' : 'هذا ضمنها.'} هذه أسعار مطلوبة وليست صفقات.`,
        `SAR ${n0(c.ppm)}/m². The ${p.n === 1 ? 'one other ad' : `${p.n} other ads`} standing the same way in the district (${pos}): ${same}. This one is ${hi ? 'above' : lo ? 'below' : 'within'} that. These are asking prices, not deals.`), lo || hi ? { q: ask } : {});
    }
  } else if (d === 'wait') add('price', 'info', pt, T('جارٍ البحث في الصفقات…', 'Searching the deals…'));
  else if (d === 'err') add('price', 'none', pt, T('تعذّر تحميل الصفقات الآن.', 'The deals could not be loaded just now.'));
  else if (d === 'mixed') add('price', 'none', pt, T('الصكوك لا تذكر نوع العقار ولا مساحة البناء، فلا توجد صفقات مماثلة موثّقة لهذا النوع.', 'Deeds state neither the property type nor the built area, so there are no documented like-for-like deals for this type.'), { q: ask });
  else if (!('med' in d)) add('price', 'none', pt, T(`الصفقات المشابهة في الحي قليلة (${d.n})، فلا نحكم على السعر.`, `Too few similar deals in the district (${d.n}) to judge the price.`), { q: ask });
  else {
    const gap = (c.ppm / d.med - 1) * 100, side = c.ppm > d.q3 ? 'hi' : c.ppm < d.q1 ? 'lo' : 'in';
    const diff = Math.abs(gap) < 1 ? T('يساوي الوسيط تقريباً', 'about the median') : T(`${gap > 0 ? 'أعلى' : 'أقل'} من الوسيط بنسبة ${Math.abs(gap).toFixed(0)}%`, `${Math.abs(gap).toFixed(0)}% ${gap > 0 ? 'above' : 'below'} the median`);
    const base = T(`${n0(c.ppm)} ر.س/م²، ${diff}. نصف الصفقات المشابهة (${n0(d.n)}) بين ${n0(d.q1)} و${n0(d.q3)}.`, `SAR ${n0(c.ppm)}/m², ${diff}. Half of the ${n0(d.n)} similar deals lie between ${n0(d.q1)} and ${n0(d.q3)}.`);
    add('price', side === 'in' ? 'ok' : 'ask', pt, `${base} ${side === 'hi' ? T('السعر أعلى من المعتاد.', 'The price is above the usual range.') : side === 'lo' ? T('السعر أقل من المعتاد، فاعرف السبب.', 'The price is below the usual range: find out why.') : T('السعر ضمن المعتاد.', 'The price is within the usual range.')}`,
      side === 'hi' ? { q: ask } : side === 'lo' ? { q: T('ما سبب انخفاض السعر عن صفقات الحي؟ وهل على العقار رهن أو نزاع أو شراكة؟', 'Why is the price below the district\'s deals? Is there a mortgage, dispute or co-owner?') } : {});
  }

  // figures the ad gives
  const at = T('السعر والمساحة في الإعلان', 'Price and area in the ad'), qa = T('كم المساحة في الصك بالضبط؟', 'What exact area does the deed state?');
  if (!o.area_m2) add('area', 'none', at, T('الإعلان لا يذكر المساحة.', 'The ad gives no area.'), { q: qa });
  else if (c.doubt || o.price_bad) add('area', 'ask', at, T('الأرقام المكتوبة لا تناسب نوع العقار، فلا نعتمد عليها.', 'The figures typed do not fit the property type, so they are not relied on.'), { q: qa });
  else if (o.area_src || o.price_ad) add('area', 'ask', at, T('خانات الإعلان تخالف وصفه، وأخذنا الرقم الأقرب للصحة كما هو موضح أعلى النافذة.', 'The ad\'s fields disagree with its own text; the likelier figure is used, as noted at the top of the card.'), { q: qa });
  else add('area', 'ok', at, T('السعر والمساحة مذكوران ومعقولان لهذا النوع. المساحة الرسمية في الصك.', 'Both are stated and plausible for this type. The official area is in the deed.'));

  // location
  const lt = T('الموقع', 'Location'), ql = T('أرسل الموقع الدقيق للعقار على الخريطة.', 'Please send the exact map location.');
  const other = o.district_id != null && o.map_district_id != null && o.district_id !== o.map_district_id;
  if (o.loc_doubt || other) add('loc', 'ask', lt, T('الدبوس يقع في حي غير الحي المذكور في الإعلان.', 'The pin is in a different district from the one the ad names.'), { q: ql });
  else if (c.loc === 'manual') add('loc', 'ok', lt, T('حدده فريق المنصة يدوياً.', 'Placed by hand by the team.'));
  else if (o.fix) add('loc', 'ask', lt, T(`وضعناه على القطعة ${o.fix} من بيانات الترخيص، وهو تقدير.`, `Placed on plot ${o.fix} from the licence data, an estimate.`), { q: ql });
  else if (c.loc === 'pin' && o.loc_sure) add('loc', 'ok', lt, T('أكد المعلن أن الموقع دقيق، والدبوس داخل الحي المذكور.', 'The advertiser marked the spot as exact, and the pin is inside the named district.'));
  else if (c.loc === 'pin') add('loc', 'ask', lt, T('دبوس وضعه المعلن داخل الحي المذكور، لكنه لم يؤكد أنه دقيق.', 'A pin the advertiser set inside the named district, not confirmed as exact.'), { q: ql });
  else add('loc', 'none', lt, T('الإعلان لا يحدد موقع العقار، ونعرف الحي أو الشارع فقط.', 'The ad does not give the spot; only the district or street is known.'), { q: ql });

  // what can be built (land only)
  if (o.ptype === 'land') {
    const rt = T('نظام البناء', 'Building rules');
    const line = c.rules?.replace(/ · (?:معامل|FAR) –/, '');
    if (!line) add('rules', c.why ? 'ask' : 'none', rt, c.why ?? T('لا نستطيع تحديد نظام القطعة من المعلومات المتوفرة.', 'The plot\'s rules cannot be worked out from what is known.'), { q: T('ما نظام البناء المعتمد للقطعة؟ أرسل القرار المساحي أو تقرير بلدي.', 'What are the approved building rules? Please send the survey decision or Balady report.') });
    else if (o.zone) add('rules', 'ok', rt, T(`${line}. حسب النطاق الذي أدخله الفريق.`, `${line}. By the zone the team entered.`));
    else add('rules', 'ask', rt, T(`${line}. تقدير من موقع القطعة وأنظمة 1447هـ، ويؤكده تقرير بلدي.`, `${line}. Estimated from the spot and the 1447 AH regulations; a Balady report confirms it.`), { q: T('ما نظام البناء المعتمد للقطعة؟ أرسل القرار المساحي أو تقرير بلدي.', 'What are the approved building rules? Please send the survey decision or Balady report.') });
  }

  // how much the ad tells
  const ft = T('اكتمال المعلومات', 'Completeness'), fs = facts(o), yes = fs.filter((x) => x.has).map((x) => (c.ar ? x.ar : x.en)), no = fs.filter((x) => !x.has).map((x) => (c.ar ? x.ar : x.en));
  const stated = yes.length ? T(`مذكور: ${list(yes)}. `, `Stated: ${list(yes)}. `) : '', qf = no.length ? { q: T(`أرسل التفاصيل الناقصة: ${list(no)}.`, `Please send what is missing: ${list(no)}.`) } : {};
  if (o.notes == null) add('facts', 'info', ft, T('نص الإعلان غير محمّل.', 'The ad\'s text is not loaded.'));
  else if (titleOnly(o)) add('facts', no.length ? 'none' : 'ok', ft, `${stated}${no.length ? T(`غير موجود في العنوان: ${list(no)}. لدينا عنوان هذا الإعلان فقط، فافتح الإعلان لقراءة وصفه.`, `Not in the title: ${list(no)}. Only this ad's title is held, so open the ad for its description.`) : ''}`.trim(), qf);
  else add('facts', no.length ? 'none' : 'ok', ft, `${stated}${no.length ? T(`غير مذكور: ${list(no)}.`, `Not stated: ${list(no)}.`) : ''}`.trim(), qf);

  // licence
  const no1 = licenceNo(text), kt = T('ترخيص الإعلان', 'Ad licence'), ql1 = T('ما رقم ترخيص الإعلان من الهيئة العامة للعقار؟', 'What is the ad\'s licence number from the Real Estate General Authority?');
  if (no1) add('lic', 'ask', kt, T(`رقم الترخيص كما في النص: ${no1}. تحقق من حالته لدى الهيئة العامة للعقار.`, `Licence number as the text gives it: ${no1}. Check its status with the Authority.`), { url: LICENCE_CHECK });
  else add('lic', 'none', kt, T('لا يوجد رقم ترخيص في النص الذي لدينا، وقد يظهر في صفحة الإعلان. تحقق منه لدى الهيئة العامة للعقار.', 'No licence number in the text held here; the ad\'s page may show it. Check it with the Authority.'), { url: LICENCE_CHECK, q: ql1 });

  // is it still there
  const st = T('حداثة الإعلان', 'Freshness'), qs = T('هل العقار ما زال متاحاً بالسعر نفسه؟', 'Is the property still available at the same price?'), rep = o.repeats ? T(` نُشر ${o.repeats} مرات بالبيانات نفسها.`, ` Posted ${o.repeats} times with the same details.`) : '';
  if (!o.seen_at) add('seen', 'info', st, T('عرض أدخله الفريق، بلا تاريخ ظهور في موقع إعلانات.', 'Entered by the team, with no date from an ad site.') + rep);
  else { const n = Math.max(0, daysSince(o.seen_at, c.today)), old = n > STALE_DAYS; const w = n === 0 ? T('اليوم', 'today') : T(n === 1 ? 'قبل يوم' : n === 2 ? 'قبل يومين' : n <= 10 ? `قبل ${n} أيام` : `قبل ${n} يوماً`, `${n} day${n === 1 ? '' : 's'} ago`);
    add('seen', old ? 'ask' : 'ok', st, `${T(`شاهدناه آخر مرة ${w}.`, `Last seen ${w}.`)}${old ? T(' قد يكون بيع أو تغير سعره.', ' It may be sold or repriced.') : ''}${rep}`, { q: old ? qs : undefined }); }

  if (saysMortgage(text)) add('mort', 'ask', T('رهن', 'Mortgage'), T('نص الإعلان يذكر رهناً.', 'The ad\'s text mentions a mortgage.'), { q: T('هل على العقار رهن قائم، ومتى يُفك؟', 'Is there a current mortgage, and when will it be released?') });
  if (o.op && o.ptype !== 'land') add('op', 'ask', T('بيع قبل اكتمال البناء', 'Sold before completion'), T('العقار على الخارطة أو قيد الإنشاء حسب الإعلان.', 'Off-plan or under construction, by the ad.'), { q: T('ما رقم ترخيص المشروع في «وافي»، وما موعد التسليم في العقد؟', 'What is the project\'s Wafi licence number, and what handover date is in the contract?') });
  return out;
}

export const tally = (x: Check[]) => ({ ok: x.filter((c) => c.s === 'ok').length, ask: x.filter((c) => c.s === 'ask').length, none: x.filter((c) => c.s === 'none').length });
export const questions = (x: Check[]) => [...new Set(x.flatMap((c) => (c.q ? [c.q] : [])))];

/** One CSV cell, safe to open in Excel (a leading = + - @ would run as a formula). */
export const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
