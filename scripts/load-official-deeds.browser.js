// Loads one quarter of the Ministry of Justice's own deed file. The database cannot reach open.data.gov.sa, so this runs in
// a browser page opened on that site (any dataset page), using the portal's documented API.
//  1. in SQL: select v from ops.settings where k = 'official_deeds_key';
//  2. set DATASET (id in the dataset's address), QUARTER, KEY and ANON below and run this in the page
//  3. in SQL: select ops.apply_official_deeds('YYYY-Qn'); select refresh_stats(); select ops.revalidate_site();
//  4. in SQL: update ops.settings set v = encode(extensions.gen_random_bytes(24),'hex') where k = 'official_deeds_key';
// Never save the key in this file.
const DATASET = '', QUARTER = '', KEY = '', ANON = '', DB = 'https://gqazxregllzezeahjvwo.supabase.co';
const csv = (t) => { const R = []; let r = [], f = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; } else if (c === '\n') { r.push(f.replace(/\r$/, '')); R.push(r); r = []; f = ''; } else f += c; } if (f || r.length) { r.push(f); R.push(r); } return R; };
const res = (await (await fetch(`/data/api/datasets/resources?dataset=${DATASET}&version=-1`)).json()).resources.find((x) => x.format === 'CSV');
const R = csv((await (await fetch(`/data/api/v1/datasets/${DATASET}/resources/${res.id}/download`)).text()).replace(/^\uFEFF/, ''));
const H = R[0].map((x) => x.trim()), ix = (n) => { const i = H.indexOf(n); if (i < 0) throw new Error(`column missing: ${n}`); return i; };
const I = { c: ix('المدينة'), d: ix('المدينة / الحي'), r: ix('الرقم المرجعي للصفقة'), t: ix('تاريخ الصفقة ميلادي'), k: ix('تصنيف العقار'), n: ix('عدد العقارات'), p: ix('السعر'), a: ix('المساحة') };
const num = (s) => s.replace(/,/g, '').trim();
const J = R.slice(1).filter((x) => /^\s*(جده|جدة)\s*$/.test(x[I.c] ?? '')).map((x) => [x[I.r].trim(), x[I.t].trim().replaceAll('/', '-'), x[I.d].split('/').slice(1).join('/').trim(), x[I.k].trim(), num(x[I.n]), num(x[I.p]), num(x[I.a])]);
let sent = 0;
for (let i = 0; i < J.length; i += 2000) {
  const r = await fetch(`${DB}/rest/v1/rpc/import_official_deeds`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: ANON }, body: JSON.stringify({ p_key: KEY, p_quarter: QUARTER, p_updated: res.updatedAt.slice(0, 10), p_rows: J.slice(i, i + 2000) }) });
  if (!r.ok) throw new Error(await r.text());
  sent += await r.json();
}
({ jeddahRows: J.length, sent });
