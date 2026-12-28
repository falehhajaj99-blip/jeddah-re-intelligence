// Median rent asked for unfurnished apartments per district, from Aqar's public listing pages (allowed by its robots.txt).
// Run in a browser page opened on https://sa.aqar.fm/robots.txt, two lanes at most; stops on 403 or 429.
// Save the answer as lib/askingRents.json. D: district id -> Aqar's name of the district.
const D = {}, MIN = 20, PAGES = 5; // up to 100 ads per district
const S = { rows: [], stop: null }, Q = Object.entries(D);
const lane = async () => { while (Q.length && !S.stop) {
  const [d, nm] = Q.shift(), base = '/' + ['شقق-للإيجار', 'جدة', 'شمال-جدة', nm.replace(/ /g, '-')].map(encodeURIComponent).join('/');
  for (let p = 1; p <= PAGES; p++) {
    const r = await fetch(base + (p > 1 ? '/' + p : ''));
    if (r.status === 403 || r.status === 429) { S.stop = r.status; return; }
    if (!r.ok) break;
    let k = 0;
    for (const a of new DOMParser().parseFromString(await r.text(), 'text/html').querySelectorAll('a[href]')) {
      const id = decodeURIComponent(a.getAttribute('href')).match(/-(\d{6,8})$/)?.[1], t = a.textContent;
      if (id && /سنوي|شهري|يومي/.test(t)) { k++; S.rows.push({ d, nm, id, t }); }
    }
    if (k < 20) break;
    await new Promise((f) => setTimeout(f, 1200));
  } } };
await Promise.all([lane(), lane()]);
// kept: the district's own ads, yearly, unfurnished, SAR 10,000 or more (lower ones are monthly prices marked yearly), each text once
const agg = () => { const rows = {}; for (const d of Object.keys(D)) {
  const seen = new Set(), v = [];
  for (const x of S.rows.filter((r) => r.d === d)) {
    const pr = +(x.t.match(/([\d,]{4,})\s*§/)?.[1] ?? '').replace(/,/g, ''), txt = x.t.replace(/[^\u0621-\u064a]/g, ''), key = pr + txt.slice(60, 260);
    if (x.t.match(/حي [^,،]+(?=[,،])/)?.[0] !== x.nm || !/§\s*ريال\s*\/?\s*سنوي/.test(x.t) || !(pr >= 10000 && pr <= 600000)) continue;
    if (/مؤثث|مفروش/.test(x.t.replace(/(?:غير|بدون|ليست|مو)\s*(?:مؤثث|مفروش)/g, '')) || seen.has(x.id) || seen.has(key)) continue;
    seen.add(x.id); seen.add(key); v.push(pr);
  }
  v.sort((a, b) => a - b);
  const q = (p) => { const i = (v.length - 1) * p, l = Math.floor(i); return Math.round(v[l] + ((v[l + 1] ?? v[l]) - v[l]) * (i - l)); };
  if (v.length >= MIN) rows[d] = [v.length, q(0.5), q(0.25), q(0.75)];
} return rows; };
JSON.stringify({ date: new Date().toISOString().slice(0, 10), min: MIN, source: 'sa.aqar.fm', rows: agg() });
