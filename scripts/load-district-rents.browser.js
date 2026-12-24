// Loads one quarter of district rents (Real Estate General Authority, "Rental indicators in Makkah region") from open.data.gov.sa.
// Run in a browser page opened on that site. Search there for "Rental indicators Makkah" to find a new quarter's dataset id.
// KEY: select v from ops.settings where k = 'official_deeds_key'; change it afterwards. Never save the key here.
// Then: select refresh_stats(); select ops.revalidate_site();
const DATASET = '', QUARTER = '', KEY = '', ANON = '', DB = 'https://gqazxregllzezeahjvwo.supabase.co';
const c = (await (await fetch(`/data/api/datasets/resources?dataset=${DATASET}&version=-1`)).json()).resources.find((x) => x.format === 'CSV');
const L = (await (await fetch(`/data/api/v1/datasets/${DATASET}/resources/${c.id}/download`)).text()).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
if (L.some((x) => x.includes('"'))) throw new Error('quoted fields: use a real CSV reader');
const R = L.slice(1).map((x) => x.split(',').map((s) => s.trim())).filter((x) => /^جد[ةه]$/.test(x[3] ?? ''));
if (R.some((x) => x.length !== 10 || `${x[0]}-Q${x[1]}` !== QUARTER)) throw new Error('layout or quarter does not match');
const r = await fetch(`${DB}/rest/v1/rpc/import_district_rents`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: ANON },
  body: JSON.stringify({ p_key: KEY, p_quarter: QUARTER, p_dataset: DATASET, p_updated: c.updatedAt.slice(0, 10), p_rows: R.map((x) => x.slice(4, 10).map((s, i) => (i > 3 && s === 'NULL' ? '0' : s))) }) });
({ rows: R.length, answer: await r.text() });
