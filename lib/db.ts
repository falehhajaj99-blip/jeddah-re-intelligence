import seaDistance from './seaDistance.json';
// Read-only access to the public open-data tables through Supabase's REST API.
// Row-level security allows anonymous SELECT on open data only.
const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// The free database plan cuts a query at 3 s when it is busy (for example during a data refresh). The same query
// normally takes under 0.3 s, so a server-side failure is tried again before the page gives up.
// Nobody waits during a build, so it is more patient: one busy moment must not stop a publish.
const TRIES = process.env.NEXT_PHASE === 'phase-production-build' ? 6 : 3;
async function get(path: string, init: RequestInit & { next?: { revalidate?: number; tags?: string[] } }): Promise<Response> {
  for (let i = 0; ; i++) {
    const res = await fetch(`${URL_BASE}/rest/v1/${path}`, init);
    if (res.status < 500 || i >= TRIES - 1) return res;
    await new Promise((r) => setTimeout(r, 300 * (i + 1) * (TRIES > 3 ? 5 : 1)));
  }
}

export async function q<T>(path: string, revalidate = 3600): Promise<T> {
  if (!URL_BASE || !KEY) throw new Error('Supabase environment variables are not set');
  const res = await get(path, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json' },
    next: { revalidate, tags: ['db'] }, // one tag, so a data refresh can invalidate every cached query together
  });
  if (!res.ok) throw new Error(`Data request failed (${res.status}): ${await res.text()}`);
  return res.json() as Promise<T>;
}

export type CityQuarter = { quarter: string; deals: number; value_sar: number; median_ppsm: number; inst_deals: number; inst_value_sar: number | null };
export type DistrictScore = {
  id: number; name_ar: string; name_en: string | null;
  deals_cur: number; val_cur: number; med_cur: number; med_prev: number; deals_prev: number; val_prev: number;
  /** deals per quarter and their change leave out bulk sales at one price; price_mom compares the same type and size band */
  dpq_cur: number; dpq_prev: number; price_mom: number; activity_chg: number;
  /** false when too few comparable deals are left: listed without a score, and p_* are null */
  ranked: boolean; p_mom: number | null; p_liq: number | null; p_act: number | null;
  /** null when the district has no reliable figure; it then counts as the average of the others, 50 at most */
  p_inc: number | null; p_loc: number | null; score: number | null; n_factors: number | null; score_old: number | null;
  deals_adj: number; deals_prev_adj: number; priced_cur: number; priced_prev: number; bulk_n: number; bulk_rate: number | null;
  gross_yield: number | null; rent_year: number | null; rent_m2: number | null; rent_n: number | null; apt_med: number | null; apt_n: number | null; rent_from: string | null; rent_to: string | null;
  /** sea_km: from the middle of the district's built-up part; sea_near_km: from its nearest edge */
  sea_km: number | null; sea_near_km?: number | null; road_km: number | null; hospital_km: number | null; mall_km: number | null;
};
export type Deed = {
  ref: string; deal_date: string; property_class: string; property_type: string | null; area_m2: number; price_sar: number;
  price_per_m2: number | null; is_valid_for_pricing: boolean; quality_flag: string | null; source_file: string;
  districts: { name_ar: string; name_en: string | null } | null;
  district_id: number | null; property_count: number | null; plan_no: string | null; plot_no: string | null;
};
export type Dataset = { id: string; name_en: string; name_ar: string | null; source: string; licence: string; grade: string; update_frequency: string | null; resolution: string | null; status: string; coverage_from: string | null; coverage_to: string | null; last_ingest: string | null };
export type IngestRun = { id: number; source_file: string; rows_read: number | null; rows_loaded: number | null; rows_flagged: number | null; status: string; message: string | null; run_at: string };

export const cityQuarters = () => q<CityQuarter[]>('city_quarter_stats?select=*&order=quarter');
export const districtScores = async () => (await q<DistrictScore[]>('district_scores_fair?select=*&order=val_cur.desc')).map(withSea);
/** Distance to the sea, measured on lib/coast.json: [from the nearest edge, from the middle when the stored figure is wrong].
 *  26 districts were stored too near: OpenStreetMap draws the flood drain along Al Haramain Road as coast (way 1463901266).
 *  scripts/sea-distance.py makes the file. */
const SEA = seaDistance as Record<string, number[]>;
const withSea = (d: DistrictScore): DistrictScore => { const s = SEA[d.id]; return s ? { ...d, sea_near_km: s[0], sea_km: d.sea_km == null ? null : s[1] ?? d.sea_km } : d; };
/** The market figures behind the opportunity points as they stood `back` quarters ago, for today's districts. */
export type FactsAt = { id: number; upto: string; price_mom: number; deals_adj: number; deals_prev_adj: number };
export const factsAt = (back: number) => q<FactsAt[]>(`rpc/district_facts_at?back=${back}`);

// Rolling periods worked out in the database from whatever is loaded: latest 4 quarters vs the 4 before.
export type DataStatus = {
  latest_quarter: string; latest_date: string; first_quarter: string;
  cur_from: string; cur_to: string; prev_from: string; prev_to: string;
  cur_quarters: string[]; prev_quarters: string[]; missing: string[]; cur_from_date: string;
  sources: { id: string; grade: string; from: string; to: string }[];
};
export const dataStatus = () => q<DataStatus>('rpc/data_status');

export type DistrictRef = { id: number; name_ar: string; name_en: string | null };
export const allDistricts = () => q<DistrictRef[]>('districts?select=id,name_ar,name_en&same_as=is.null&order=name_ar', 86400);

export type DeedFilter = { district?: string; cls?: string; min?: string; max?: string; from?: string; to?: string; pmin?: string; pmax?: string; vmin?: string; vmax?: string; ref?: string; type?: string };
export const PROPERTY_TYPES = ['قطعة أرض', 'شقة', 'فيلا', 'بيت', 'معرض/محل', 'مركز تجاري', 'مرفق', 'أرض زراعية'] as const;
export const FILTER_KEYS = ['district', 'cls', 'min', 'max', 'from', 'to', 'pmin', 'pmax', 'vmin', 'vmax', 'ref', 'type'] as const;
const num = (v?: string) => (v && /^\d+(\.\d+)?$/.test(v) ? v : null);
export function deedQuery(f: DeedFilter, limit = 1000, select?: string) {
  const p = new URLSearchParams();
  p.set('select', select ?? 'ref,deal_date,property_class,property_type,area_m2,price_sar,price_per_m2,is_valid_for_pricing,quality_flag,source_file,district_id,property_count,plan_no,plot_no,districts(name_ar,name_en)');
  const ids = (f.district ?? '').split(',').filter((x) => /^\d+$/.test(x));
  if (ids.length === 1) p.set('district_id', `eq.${ids[0]}`);
  else if (ids.length > 1) p.set('district_id', `in.(${ids.join(',')})`);
  const classes = (f.cls ?? '').split(',').filter((c) => /^(residential|commercial|agricultural)$/.test(c));
  if (classes.length === 1) p.set('property_class', `eq.${classes[0]}`);
  else if (classes.length > 1) p.set('property_class', `in.(${classes.join(',')})`);
  const types = (f.type ?? '').split(',').filter((t) => (PROPERTY_TYPES as readonly string[]).includes(t));
  if (types.length) p.set('property_type', `in.(${types.map((t) => `"${t}"`).join(',')})`);
  const and: string[] = [];
  const range = (col: string, lo?: string, hi?: string) => { if (num(lo)) and.push(`${col}.gte.${num(lo)}`); if (num(hi)) and.push(`${col}.lte.${num(hi)}`); };
  range('area_m2', f.min, f.max);
  range('price_per_m2', f.pmin, f.pmax);
  range('price_sar', f.vmin ? String(Number(f.vmin) * 1e6) : undefined, f.vmax ? String(Number(f.vmax) * 1e6) : undefined);
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) and.push(`deal_date.gte.${f.from}`);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) and.push(`deal_date.lte.${f.to}`);
  if (and.length) p.set('and', `(${and.join(',')})`);
  if (f.ref && /^\d{3,20}$/.test(f.ref)) p.set('ref', `like.${f.ref}*`);
  p.set('order', 'deal_date.desc,ref.desc');
  p.set('limit', String(limit));
  return `deeds?${p.toString().replace(/\+/g, "%20")}`;
}

// Exact number of rows matching a PostgREST path (uses the Content-Range header).
export async function qCount(path: string, revalidate = 3600): Promise<number | null> {
  if (!URL_BASE || !KEY) return null;
  const res = await get(path, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Prefer: 'count=exact', Range: '0-0', 'Range-Unit': 'items' },
    next: { revalidate, tags: ['db'] }, // one tag, so a data refresh can invalidate every cached query together
  });
  const m = /\/(\d+)$/.exec(res.headers.get('content-range') ?? '');
  return m ? Number(m[1]) : null;
}

export type TrendRow = { quarter: string; deals: number; median: number; p25: number; p75: number; value_sar: number };
// The deed search filters as arguments of the database functions (without the date range).
const filterArgs = (f: DeedFilter) => {
  const p = new URLSearchParams();
  const ids = (f.district ?? '').split(',').filter((x) => /^\d+$/.test(x));
  if (ids.length) p.set('p_districts', `{${ids.join(',')}}`);
  const cls = (f.cls ?? '').split(',').filter((c) => /^(residential|commercial|agricultural)$/.test(c));
  if (cls.length) p.set('p_classes', `{${cls.join(',')}}`);
  const types = (f.type ?? '').split(',').filter((t) => (PROPERTY_TYPES as readonly string[]).includes(t));
  if (types.length) p.set('p_types', `{${types.map((t) => `"${t}"`).join(',')}}`);
  const put = (k: string, v?: string, mul = 1) => { if (v && /^\d+(\.\d+)?$/.test(v)) p.set(k, String(Number(v) * mul)); };
  put('p_amin', f.min); put('p_amax', f.max); put('p_pmin', f.pmin); put('p_pmax', f.pmax); put('p_vmin', f.vmin, 1e6); put('p_vmax', f.vmax, 1e6);
  return p;
};
const rpcPath = (name: string, p: URLSearchParams) => `rpc/${name}?${p.toString().replace(/\+/g, '%20')}`;
export const priceTrend = (f: DeedFilter) => q<TrendRow[]>(rpcPath('price_trend', filterArgs(f)));

export type DeedStats = { n: number; n_valid: number; median: number | null; p25: number | null; p75: number | null; below: number };
/** Count, median and quartiles over every matching deed. The REST API returns at most 1,000 rows, so never compute these from rows. */
export function deedStats(f: DeedFilter) {
  const p = filterArgs(f);
  for (const [k, v] of [['p_from', f.from], ['p_to', f.to]] as const) if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) p.set(k, v);
  if (f.ref && /^\d{3,20}$/.test(f.ref)) p.set('p_ref', f.ref);
  return q<DeedStats[]>(rpcPath('deed_stats', p)).then((r) => r[0]);
}
