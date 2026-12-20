// Read-only access to the public open-data tables through Supabase's REST API.
// Row-level security allows anonymous SELECT on open data only.
const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export async function q<T>(path: string, revalidate = 3600): Promise<T> {
  if (!URL_BASE || !KEY) throw new Error('Supabase environment variables are not set');
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json' },
    next: { revalidate },
  });
  if (!res.ok) throw new Error(`Data request failed (${res.status}): ${await res.text()}`);
  return res.json() as Promise<T>;
}

export type CityQuarter = { quarter: string; deals: number; value_sar: number; median_ppsm: number; inst_deals: number; inst_value_sar: number | null };
export type DistrictScore = {
  id: number; name_ar: string; name_en: string | null; deals25: number; val25: number; med25: number; med24: number;
  dpq25: number; dpq24: number; price_mom: number; activity_chg: number; p_mom: number; p_liq: number; p_act: number;
};
export type Deed = {
  ref: string; deal_date: string; property_class: string; property_type: string | null; area_m2: number; price_sar: number;
  price_per_m2: number | null; is_valid_for_pricing: boolean; quality_flag: string | null; source_file: string;
  districts: { name_ar: string; name_en: string | null } | null;
};
export type Dataset = { id: string; name_en: string; name_ar: string | null; source: string; licence: string; grade: string; update_frequency: string | null; resolution: string | null; status: string; coverage_from: string | null; coverage_to: string | null; last_ingest: string | null };
export type IngestRun = { id: number; source_file: string; rows_read: number | null; rows_loaded: number | null; rows_flagged: number | null; status: string; message: string | null; run_at: string };

export const cityQuarters = () => q<CityQuarter[]>('city_quarter_stats?select=*&order=quarter');
export const districtScores = () => q<DistrictScore[]>('district_scores_2025?select=*&order=val25.desc');

export type DistrictRef = { id: number; name_ar: string; name_en: string | null };
export const allDistricts = () => q<DistrictRef[]>('districts?select=id,name_ar,name_en&order=name_ar', 86400);

export type DeedFilter = { district?: string; cls?: string; min?: string; max?: string; from?: string };
export function deedQuery(f: DeedFilter, limit = 1000) {
  const p = new URLSearchParams();
  p.set('select', 'ref,deal_date,property_class,property_type,area_m2,price_sar,price_per_m2,is_valid_for_pricing,quality_flag,source_file,districts(name_ar,name_en)');
  if (f.district && /^\d+$/.test(f.district)) p.set('district_id', `eq.${f.district}`);
  if (f.cls && /^(residential|commercial|agricultural)$/.test(f.cls)) p.set('property_class', `eq.${f.cls}`);
  const area: string[] = [];
  if (f.min && /^\d+$/.test(f.min)) area.push(`area_m2.gte.${f.min}`);
  if (f.max && /^\d+$/.test(f.max)) area.push(`area_m2.lte.${f.max}`);
  if (area.length) p.set('and', `(${area.join(',')})`);
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) p.append('deal_date', `gte.${f.from}`);
  p.set('order', 'deal_date.desc,ref.desc');
  p.set('limit', String(limit));
  return `deeds?${p.toString()}`;
}
