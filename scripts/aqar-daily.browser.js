// Daily refresh of Aqar sale ads (Jeddah), internal use. Run in a browser page opened on https://sa.aqar.fm/robots.txt.
// Reads only public listing and ad pages that robots.txt allows, two or three lanes, and stops on any refusal (401, 403, 429).
// Sets window.AQ. Steps: AQ.crawl() -> AQ.known() -> AQ.plan() -> AQ.sendNew() -> [merge in the DB] -> AQ.check() -> AQ.pins() -> [merge again]
(() => {
  const SB = 'https://gqazxregllzezeahjvwo.supabase.co/rest/v1/', KEY = 'sb_publishable_-z4knO4aw3SBpviSxqraNA_F7qXeKTX';
  const H = { apikey: KEY, 'Content-Type': 'application/json' };
  // a hidden pane slows its own timers to about one a minute; a worker's timer keeps the intended pause
  const tick = new Worker(URL.createObjectURL(new Blob(['onmessage=(e)=>setTimeout(()=>postMessage(e.data[0]),e.data[1])']))), due = new Map(); let tickNo = 0;
  tick.onmessage = (e) => { due.get(e.data)?.(); due.delete(e.data); };
  const wait = (ms) => new Promise((f) => { due.set(++tickNo, f); tick.postMessage([tickNo, ms]); });
  const CATS = ['شقق-للبيع', 'أراضي-للبيع', 'فلل-للبيع', 'عمائر-للبيع', 'دور-للبيع', 'محلات-للبيع', 'استراحة-للبيع', 'مستودعات-للبيع', 'مكاتب-للبيع'];
  const dh = (a) => { try { return decodeURIComponent(a.getAttribute('href')); } catch { return ''; } };
  const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
  const num = (s) => { const v = parseFloat(String(s ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(v) ? v : null; };
  const S = window.AQ?.S ?? { ads: {}, jobs: {}, stop: null, err: [], req: 0, known: {}, todo: [], checked: {}, pinned: {}, nopin: [], phase: '' }; S.imgs ??= {};
  const rpc = async (fn, rows) => { for (let k = 0; k < 4; k++) { try { const r = await fetch(SB + 'rpc/' + fn, { method: 'POST', headers: H, body: JSON.stringify({ rows }, (_, v) => typeof v === 'string' ? v.toWellFormed() : v) }); // a cut emoji is refused by the database
    if (r.ok) return await r.json(); S.err.push([fn, r.status, (await r.text()).slice(0, 150)]); } catch (e) { S.err.push([fn, String(e)]); } await wait(2000 * (k + 1)); } throw new Error(fn); };
  const page = async (p) => { for (let k = 0; k < 3 && !S.stop; k++) { try { S.req++; const r = await fetch(enc(p));
    if ([401, 403, 429].includes(r.status)) { S.stop = r.status; return null; }
    if (r.status === 404 || r.status === 410) return { s: r.status };
    if (r.ok) return { s: 200, u: decodeURIComponent(r.url), d: new DOMParser().parseFromString(await r.text(), 'text/html') };
    S.err.push([p, r.status]); } catch (e) { S.err.push([p, String(e)]); } await wait(3000 * (k + 1)); } return null; };
  // an ad page carries its map point in its own scripts; it is trusted only when every mention agrees within about 20 m
  const point = (d) => { const h = [...d.querySelectorAll('script')].map((s) => s.textContent).join('\n');
    const pick = (re, lo, hi) => { const l = [...new Set(h.match(re) ?? [])].filter((v) => +v >= lo && +v <= hi), n = l.map(Number); return n.length && Math.max(...n) - Math.min(...n) < 0.0002 ? +l.sort((a, b) => b.length - a.length)[0] : null; };
    const lat = pick(/(?<![\d.])2[12]\.\d{3,}(?!\d)/g, 21, 22.3), lng = pick(/(?<![\d.])3[89]\.\d{3,}(?!\d)/g, 38.8, 39.6); return lat && lng ? { lat, lng } : null; };
  const lanes = (n, q, f, ms) => Promise.all([...Array(n)].map(async () => { while (q.length && !S.stop) { await f(q.shift()); await wait(ms); } }));

  const cards = (d) => [...d.querySelectorAll('a[href]')].filter((a) => /-\d{6,8}$/.test(dh(a)) && dh(a).split('/').length >= 6);
  const take = (d) => { let fresh = 0; for (const a of cards(d)) {
    const href = dh(a), seg = href.split('/'), id = href.match(/\d+$/)[0];
    if (!CATS.includes(seg[1]) || seg[2] !== 'جدة' || !a.querySelector('li, p')) continue;
    const ps = [...a.querySelectorAll('p')].map((p) => p.textContent.trim()), li = {};
    for (const l of a.querySelectorAll('li')) li[(l.querySelector('img')?.getAttribute('src') ?? '').split('/').pop()] = l.textContent;
    const prices = (ps.find((t) => t.includes('§')) ?? '').match(/[\d,.]+(?=\s*§)/g) ?? [];
    const title = (a.querySelector('p span')?.textContent ?? '').trim();
    const body = a.querySelector('div.hidden p')?.textContent ?? '';
    const img = a.innerHTML.match(/images\.aqar\.fm\/[^"' ]*\/props\/(\d+_\d+\.(?:jpe?g|png|webp))/)?.[1]; if (img) S.imgs[id] ??= img; // the ad's own first picture, by name only: the picture stays on Aqar
    if (!S.ads[id]) fresh++;
    // a promoted card is short: keep the fuller one
    if (!S.ads[id] || (S.ads[id].area == null && li['area.svg'])) S.ads[id] = { id, cat: seg[1], dist: seg[4].replace(/^حي-/, '').replace(/-/g, ' '),
      price: num(prices.at(-1)), n: prices.length, area: num(li['area.svg']?.replace('م²', '')), sw: num(li['street.svg']), use: li['pinned-note.svg'] ?? null, title, text: (title + ' ' + body).slice(0, 600).toWellFormed(), href: 'https://sa.aqar.fm' + href };
  } return fresh; };
  // every district of every type; the page says how many ads the list has
  const crawl = async (cats = CATS) => { S.phase = 'crawl'; const q = [];
    await lanes(2, cats.flatMap((c) => ['شمال-جدة', 'جنوب-جدة'].map((r) => `/${c}/جدة/${r}`)), async (p) => { const x = await page(p); if (!x?.d) return; take(x.d);
      for (const h of new Set([...x.d.querySelectorAll('a[href]')].map(dh))) if (/^\/[^/]+\/جدة\/[^/]+\/حي-[^/]+$/.test(h) && h.split('/')[1] === p.split('/')[1] && !/-\d{6,8}$/.test(h) && !(h in S.jobs)) { S.jobs[h] = null; q.push(h); } }, 700);
    S.districts = q.length;
    await lanes(2, q, async (p) => { const own = (d) => cards(d).filter((a) => dh(a).startsWith(p + '/')); const j = S.jobs[p] = { n: 0, got: 0, pages: 0 }, ids = new Set(); let dry = 0;
      for (let i = 1; i <= 260 && !S.stop; i++) { const x = await page(i > 1 ? p + '/' + i : p); if (!x?.d) { j.fail = i; break; }
        const o = own(x.d); if (i === 1) j.n = num(o.find((a) => a.getAttribute('count'))?.getAttribute('count')) ?? 0;
        const before = ids.size; o.forEach((a) => ids.add(dh(a).match(/\d+$/)[0])); take(x.d); j.pages = i; j.got = ids.size;
        dry = ids.size === before ? dry + 1 : 0; if (dry >= 8 || i * 20 >= j.n) break; // some pages repeat ads already seen
        await wait(1100); } }, 1100); // slower since Aqar answered 429 on 29 Dec
    S.phase = 'crawled'; };
  const known = async () => { S.known = {}; for (let last = '0';;) { const r = await fetch(`${SB}offers?select=ext_id,price_sar,area_m2,gone,source_url&source=eq.aqar&ext_id=gt.${last}&order=ext_id.asc&limit=1000`, { headers: H });
    if (!r.ok) throw new Error('known ' + r.status); const a = await r.json(); a.forEach((x) => { S.known[x.ext_id] = x; }); if (a.length < 1000) break; last = a.at(-1).ext_id; } return Object.keys(S.known).length; };
  // since: the highest ad number of the last import; older ads we never held are counted in unseen, not added
  const plan = (since = Math.max(...Object.keys(S.known).map(Number))) => { const near = (a, b) => a == null || b == null || Math.abs(a - b) <= Math.max(1, b * 0.001), A = Object.values(S.ads), K = S.known;
    S.unseen = A.filter((a) => !K[a.id]); S.fresh = S.unseen.filter((a) => +a.id > since); S.back = A.filter((a) => K[a.id]?.gone); S.changed = A.filter((a) => K[a.id] && !K[a.id].gone && !(near(a.price, +(K[a.id].price_sar ?? NaN) || null) && near(a.area, K[a.id].area_m2)));
    S.missing = Object.values(K).filter((k) => !k.gone && !S.ads[k.ext_id]);
    S.todo = [...S.missing.map((k) => [k.ext_id, k.source_url]), ...[...S.fresh, ...S.back, ...S.changed].map((a) => [a.id, a.href])];
    return { listed: A.length, known: Object.keys(K).length, unseen: S.unseen.length, fresh: S.fresh.length, back: S.back.length, changed: S.changed.length, missing: S.missing.length }; };
  const sendNew = async () => { let n = 0; for (let i = 0; i < S.fresh.length; i += 50) n += await rpc('import_listings', S.fresh.slice(i, i + 50).map(({ n: _, ...a }) => a)); return n; };

  const sendImages = async () => { let n = 0; const q = Object.entries(S.imgs).map(([id, img]) => ({ id, img })); for (let i = 0; i < q.length; i += 500) n += await rpc('import_ad_images', q.slice(i, i + 500)); return n; };

  // one line per piece of text, as shown on the page
  const lines = (d) => { const o = [], w = d.createTreeWalker(d.querySelector('main') ?? d.body, 4); for (let t; (t = w.nextNode());) { if (t.parentElement.closest('script,style')) continue; const s = t.nodeValue.trim(); if (s) o.push(s); } return o; };
  const read = (d, id) => { const L = lines(d), at = (s, f = 0) => L.indexOf(s, f), T = L.join('\n');
    const no = L[at('رقم الإعلان') + 1], i = at('إعجاب'), end = at('تفاصيل الإعلان') > 0 ? at('تفاصيل الإعلان') : L.length, head = L.slice(0, i > 0 ? i + 12 : 60);
    const st = { 'محذوفة': 'deleted', 'محذوف': 'deleted', 'إعلان محذوف': 'deleted', 'مغلق': 'closed', 'ترخيص منتهي': 'licence_expired' }, bad = head.find((s) => st[s]);
    if (bad) return { id, state: st[bad] };
    if (at('رقم الإعلان') < 0 || no !== id || i < 0) return { id, state: 'odd', L: L.slice(0, 40) };
    let p = L.slice(i + 1, end).findIndex((s) => s === '§'), price = null, label, from;
    if (p > 0 && p < 8) { price = num(L[i + p]); label = L.slice(i + 1, i + p).join(' '); from = i + p + 2; if (L[from] === 'ريال') from++; } else { label = L.slice(i + 1, i + 3).join(' '); from = i + 1; }
    const body = L.slice(from, end).filter((s) => s !== 'المزيد' && s !== 'استكشف خيارات التمويل').join('\n'), dt = T.match(/تاريخ الإضافة\n(\d\d)\/(\d\d)\/(\d{4})/);
    const ar = L.slice(end).findIndex((s) => s === 'المساحة');
    return { id, state: 'live', price, area: ar >= 0 ? num(L.slice(end + ar + 1, end + ar + 2)[0].replace(/م.*$/, '')) : null, label, added: dt ? `${dt[3]}-${dt[2]}-${dt[1]}` : null, conf: /موقع دقيق|قام المعلن بتأكيد موقع/.test(body), body }; };
  const check = async () => { S.phase = 'check'; const q = S.todo.filter(([id]) => !S.checked[id]), out = []; const flush = async (min) => { while (out.length >= min && out.length) { const b = out.splice(0, 50); await rpc('import_ad_check', b.map(({ L, ...r }) => r)); b.forEach((r) => { S.checked[r.id] = r.L ? r : r.state; }); } };
    await lanes(3, q, async ([id, url]) => { const x = await page(decodeURIComponent(new URL(url).pathname)); if (!x) return; out.push(x.d ? read(x.d, id) : { id, state: 'not_found' }); await flush(50); }, 500); await flush(1); S.phase = 'checked'; };
  // ads that hide the place (طلب تسويق) are left without one
  const pins = async (list = S.fresh.map((a) => [a.id, a.href])) => { S.phase = 'pins'; const q = list.filter(([id]) => S.checked[id] === 'live' && !S.pinned[id] && !S.nopin.includes(id)), out = [];
    const flush = async (min) => { while (out.length >= min && out.length) { const b = out.splice(0, 40); await rpc('import_ad_pins', b); b.forEach((r) => { S.pinned[r.id] = 1; }); } };
    await lanes(3, q, async ([id, url]) => { const x = await page(decodeURIComponent(new URL(url).pathname)); if (!x) return; const g = x.d && !x.d.body.textContent.includes('طلب تسويق') ? point(x.d) : null;
      if (g) out.push({ source: 'aqar', id, ...g, url: `https://maps.google.com/?q=${g.lat},${g.lng}` }); else S.nopin.push(id); await flush(20); }, 450);
    await flush(1); S.phase = 'pinned'; };
  window.AQ = { S, page, point, take, read, lines, crawl, known, plan, sendNew, sendImages, check, pins, rpc, wait };
})();
