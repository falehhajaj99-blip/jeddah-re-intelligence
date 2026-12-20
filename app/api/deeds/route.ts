import { NextRequest } from 'next/server';
import { deedQuery, q, type Deed } from '@/lib/db';

const esc = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rows = await q<Deed[]>(deedQuery({ district: sp.get('district') ?? undefined, cls: sp.get('cls') ?? undefined, min: sp.get('min') ?? undefined, max: sp.get('max') ?? undefined, from: sp.get('from') ?? undefined }, 5000), 3600);
  const head = ['moj_ref', 'deal_date', 'district_ar', 'district_en', 'class', 'type', 'area_m2', 'price_sar', 'price_per_m2', 'valid_for_pricing', 'quality_flag', 'source_file'];
  const lines = rows.map((r) => [r.ref, r.deal_date, r.districts?.name_ar, r.districts?.name_en, r.property_class, r.property_type, r.area_m2, r.price_sar, r.price_per_m2, r.is_valid_for_pricing, r.quality_flag, r.source_file].map(esc).join(','));
  const body = '\uFEFF' + [head.join(','), ...lines, '', '# Source: Ministry of Justice open data (sale deeds). Preliminary analysis, not a valuation.'].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="jeddah-comparables.csv"' } });
}
