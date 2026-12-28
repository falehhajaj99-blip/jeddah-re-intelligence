// Older Aqar ads (never imported): keep only those whose own text confirms the figures. Load after aqar-daily.browser.js, once AQ.crawl() and AQ.plan() are done.
// The first part is lib/adCheck.ts without its types (the site's own checks); rebuild it when that file changes.
(() => {
const PPM = { apartment: [2000, 26000], floor: [1500, 20000], villa: [1300, 32000], building: [1000, 38000], commercial: [1000, 90000], resthouse: [250, 20000], land: [60, 26000] };
const MAX_AREA = { apartment: 1000, floor: 1000, villa: 5000 };
const MIN_PRICE = { apartment: 100_000, floor: 150_000, villa: 250_000, building: 450_000, land: 50_000, commercial: 80_000, resthouse: 100_000 };
const latin = (s) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/٫/g, '.').replace(/[٬]/g, ',').replace(/[*_\u200e\u200f\u2060-\u206f\u0640]/g, '');
const val = (s) => Number(s.replace(/[,،](?=\d{3}(?!\d))/g, '').replace(/[,،]/g, '.'));
const NUM = '(\\d{1,3}(?:[,،]\\d{3})+(?:\\.\\d+)?|\\d+(?:[.,،]\\d+)?)';
const words = (o) => latin((o.notes ?? '').startsWith(o.title) ? (o.notes ?? '').slice(o.title.length) : o.notes ?? '');
const inRange = (t, price, area) => { const r = PPM[t]; if (!r)
    return true; const p = price / area; return p >= r[0] && p <= r[1] && area <= (MAX_AREA[t] ?? Infinity); };
const one = (xs) => (xs.length && Math.max(...xs) / Math.min(...xs) <= 1.03 ? xs[0] : null);
function textAreas(text, t) {
    const land = t === 'villa' || t === 'building' || t === 'land' || t === 'resthouse';
    const least = t === 'apartment' || t === 'floor' ? 30 : 15;
    const grab = (re) => [...text.matchAll(re)].filter((m) => !/(?:شارع|شوارع|عرض|عرضه|طريق|طول|ارتفاع|بعد|واجه[ةه]|ممر|ارتداد)[^\n\d]{0,12}$|مساحات[^\n\d]{0,14}$|(?:من|[إا]ل[ىي]|تبد[أا]|تصل)\s*:?\s*$/.test(text.slice(Math.max(0, m.index - 26), m.index + m[0].indexOf(m[1])))).map((m) => val(m[1])).filter((v) => v >= least && v <= 200_000);
    const lead = land ? '(?:مساح[ةه]\\s*(?:ال)?(?:[أا]رض|قطع[ةه])|المساح[ةه]\\s*(?:ال)?(?:[أا]رض))' : '(?:مساح[ةه]\\s*(?:ال)?(?:شق[ةه]|وحد[ةه]|روف|محل|معرض|دور|ملحق)|المساح[ةه]\\s*(?:ال)?(?:[إا]جمالي[ةه]|صافي[ةه]))';
    return [grab(new RegExp(`${lead}[^\\d\\n]{0,14}${NUM}`, 'g')), grab(new RegExp(`(?:ب?مساح[ةه]|المساح[ةه]|مساحته[ا]?)(?!\\s*(?:البناء|المباني|بناء|مباني|ال?سطح|الحوش|الميزان))[^\\d\\n]{0,10}${NUM}(?!\\s*(?:[-–إ]|الى|وحد|شق))`, 'g')),
        land ? [] : grab(new RegExp(`${NUM}\\s*(?:م²|م2|متر\\s*مربع|متر|م(?![\\u0621-\\u064A]))`, 'g'))];
}
function textPrices(text) {
    const out = [];
    for (const m of text.matchAll(new RegExp(`(?<![\\d.,])${NUM}\\s*(مليون(?:\\s*و\\s*(?:(\\d{2,3})(?:\\s*[أا]لف|(?!\\d|\\s*(?:م|شق|غرف|سن)))|(نصف?|ربع)))?|[أا]لف|ريال|ر\\.?س)`, 'g'))) {
        const before = text.slice(Math.max(0, m.index - 40), m.index), after = text.slice(m.index + m[0].length, m.index + m[0].length + 14);
        if (/دخل|[إا]يجار|مؤجر|دفع[ةه]|عربون|قسط|تمويل|خصم|توفير|رهن|سعي|المتر/.test(before.split('\n').pop()) || /للمتر|سنوي|شهري/.test(after))
            continue;
        const u = m[2];
        let v = val(m[1]);
        if (u.startsWith('مليون'))
            v = v * 1e6 + (m[3] ? Number(m[3]) * 1e3 : m[4] ? (m[4] === 'ربع' ? 250_000 : 500_000) : 0);
        else if (/لف$/.test(u) && v < 10_000)
            v *= 1e3;
        if (v >= 50_000 && v < 1e9)
            out.push(v);
    }
    return out;
}
function checkAd(o) {
    const t = o.ptype ?? '', price = o.price_sar ? Number(o.price_sar) : null, area = o.area_m2 ? Number(o.area_m2) : null;
    const base = { price_sar: price, area_m2: area };
    if (!PPM[t] || (o.source !== 'aqar' && o.source !== 'bayut'))
        return base;
    const text = words(o);
    const tp = textPrices(text);
    const low = price != null && price < MIN_PRICE[t];
    const ppm = price && area ? price / area : 0;
    const sane = area != null && area <= (MAX_AREA[t] ?? Infinity) && ppm >= PPM[t][0] / 2 && ppm <= PPM[t][1] * 1.5;
    const said = area != null && textAreas(text, t).some((xs) => xs.some((v) => Math.abs(v / area - 1) <= 0.03));
    if (price && area && !low && inRange(t, price, area))
        return base;
    if (price == null)
        return area != null && area > (MAX_AREA[t] ?? Infinity) ? { ...base, ...fixArea(text, t, null) } : base;
    if (area == null)
        return low ? { ...base, price_bad: true } : base;
    if (said || low || t === 'land') {
        const okp = one(tp.filter((v) => v >= MIN_PRICE[t] && inRange(t, v, area)));
        if (okp)
            return { price_sar: okp, area_m2: area, price_src: 'text' };
        if (said && sane && !low && t !== 'land')
            return base;
        if (said && !sane && !low && t !== 'land')
            return { ...base, ...fixArea(text, t, price) };
        if (t === 'land') {
            const a = fixArea(text, t, price);
            if (a.area_src)
                return { ...base, ...a };
        }
        return { ...base, price_bad: true };
    }
    return { ...base, ...fixArea(text, t, price) };
}
function fixArea(text, t, price) {
    for (const xs of textAreas(text, t)) {
        const a = one(xs.filter((v) => (price ? inRange(t, price, v) : v <= (MAX_AREA[t] ?? Infinity))));
        if (a)
            return { area_m2: a, area_src: 'text' };
    }
    return { area_bad: true };
}

  const PT = { 'شقق-للبيع': 'apartment', 'أراضي-للبيع': 'land', 'فلل-للبيع': 'villa', 'عمائر-للبيع': 'building', 'دور-للبيع': 'floor', 'محلات-للبيع': 'commercial', 'مستودعات-للبيع': 'commercial', 'مكاتب-للبيع': 'commercial', 'استراحة-للبيع': 'resthouse' };
  const O = window.AQ.O ?? { ok: [], why: {}, done: {}, q: null, groups: 0, sent: {} };
  const key = (cat, dist, price, area) => [PT[cat], dist, Math.round(price), Math.round(area)].join('|');
  const near = (a, b) => Math.abs(a / b - 1) <= 0.03;
  /** null when the ad may be added, otherwise the reason it is left out. */
  const judge = (a, r) => { const t = PT[a.cat];
    if (r.state !== 'live') return r.state;
    if (/طلب تسويق/.test(r.label + r.body)) return 'broker';
    if (/مدينة/.test(a.title) && !/مدينة\s*(جدة|جده)/.test(a.title)) return 'other_city';
    if (/تم البيع|تم بيع|مباع[ةه]?\b|محجوز/.test(r.body)) return 'sold';
    // a discounted ad shows the old price first and the current one at the start of the text; the list shows the current one
    const price = a.price, area = r.area; if (!price || !area) return 'no_figure';
    const c = checkAd({ source: 'aqar', ptype: t, price_sar: price, area_m2: area, title: a.title, notes: r.body });
    if (c.price_bad || c.price_src) return 'price'; if (c.area_bad || c.area_src) return 'area';
    const text = latin(r.body), ta = textAreas(text, t).flat(), tp = textPrices(text.replace(/^[\d,.]+\n§\nريال\nخصم\n(?:[\d.]+\n)?(?:%\n)?/, ''));
    if (!ta.length) return 'area_not_stated'; if (!ta.some((v) => near(v, area))) return 'area_differs';
    if (tp.length && !tp.some((v) => near(v, price))) return 'price_differs';
    a.saysPrice = tp.length > 0; return null; };
  const plan = (cut) => { const S = AQ.S, seen = new Set();
    const distOf = (u) => decodeURIComponent(u).split('/')[6]?.replace(/^حي-/, '').replace(/-/g, ' '), catOf = (u) => decodeURIComponent(u).split('/')[3];
    for (const k of Object.values(S.known)) if (!k.gone && k.price_sar && k.area_m2) seen.add(key(catOf(k.source_url), distOf(k.source_url), k.price_sar, k.area_m2));
    for (const a of S.fresh) if (a.price && a.area) seen.add(key(a.cat, a.dist, a.price, a.area));
    const g = new Map(); let held = 0;
    for (const a of S.unseen.filter((x) => +x.id <= cut).sort((x, y) => +y.id - +x.id)) { if (!a.price || !a.area) continue; const k = key(a.cat, a.dist, a.price, a.area); if (seen.has(k)) { held++; continue; } g.set(k, [...(g.get(k) ?? []), a]); }
    O.g = g; O.groups = g.size; O.q = [...g.keys()]; return { groups: g.size, copiesOfHeld: held }; };
  // the newest ad of a group speaks for it; a second one is tried when the first no longer stands
  const run = async (lanes = 3) => { await Promise.all([...Array(lanes)].map(async () => { while (O.q.length && !AQ.S.stop && !O.pause) { const k = O.q.shift(); let why = 'unread';
    for (const a of O.g.get(k).slice(0, 2)) { const x = await AQ.page(decodeURIComponent(new URL(a.href).pathname)); await AQ.wait(450); if (!x) break;
      const r = x.d ? AQ.read(x.d, a.id) : { id: a.id, state: 'not_found' }; why = judge(a, r); if (!why) { O.ok.push({ a, r: { ...r, price: r.price }, n: O.g.get(k).length }); break; } if (['price', 'area', 'broker', 'other_city'].includes(why)) break; }
    O.done[k] = why ?? 'ok'; if (why) O.why[why] = (O.why[why] ?? 0) + 1; } })); };
  const send = async () => { const L = O.ok.filter((x) => !O.sent[x.a.id]); for (let i = 0; i < L.length; i += 50) { const b = L.slice(i, i + 50); await AQ.rpc('import_listings', b.map(({ a: { n, saysPrice, ...a } }) => a)); b.forEach((x) => { O.sent[x.a.id] = 1; }); } return L.length; };
  const sendChecks = async () => { const L = O.ok.filter((x) => O.sent[x.a.id] === 1); let n = 0; for (let i = 0; i < L.length; i += 50) { const b = L.slice(i, i + 50); n += await AQ.rpc('import_ad_check', b.map((x) => x.r)); b.forEach((x) => { O.sent[x.a.id] = 2; }); } return n; };
  Object.assign(window.AQ, { O, OLD: { judge, plan, run, send, sendChecks, textAreas, textPrices, checkAd } });
})();
