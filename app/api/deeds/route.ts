import { NextRequest } from 'next/server';
import { deedQuery, q, FILTER_KEYS, type Deed, type DeedFilter } from '@/lib/db';
import { officialFile } from '@/lib/mojFiles';

const esc = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const f: DeedFilter = {}; for (const k of FILTER_KEYS) { const v = sp.get(k); if (v) f[k] = v; }
  // the REST API returns at most 1,000 rows per request
  const parts = await Promise.all([0, 1, 2, 3, 4].map((i) => q<Deed[]>(`${deedQuery(f, 1000)}&offset=${i * 1000}`, 3600)));
  const rows = parts.flat();
  const head = ['moj_ref', 'deal_date', 'district_ar', 'district_en', 'class', 'type', 'area_m2', 'price_sar', 'price_per_m2', 'valid_for_pricing', 'quality_flag', 'source_file', 'official_file'];
  const lines = rows.map((r) => [r.ref, r.deal_date, r.districts?.name_ar, r.districts?.name_en, r.property_class, r.property_type, r.area_m2, r.price_sar, r.price_per_m2, r.is_valid_for_pricing, r.quality_flag, r.source_file, officialFile(r.deal_date)].map(esc).join(','));
  const body = '\uFEFF' + [head.join(','), ...lines, '', '# Source: Ministry of Justice open data (sale deeds). Preliminary analysis, not a valuation.'].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="jeddah-comparables.csv"' } });
}
