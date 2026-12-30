import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import { getLang } from '@/lib/i18n';
import type { Offer } from '@/app/map/Offers';
import { enrichFull } from '@/lib/buildFeed';
import { twinAreas } from '@/lib/adFacts';
import { landData } from '@/lib/bandData';
import ReportClient, { type Quarter } from './ReportClient';

export const dynamic = 'force-dynamic';

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ar = (await getLang()) === 'ar';
  const [row] = await q<Offer[]>(`offers?select=*&org_id=is.null&gone=is.null&id=eq.${id}`, 60);
  if (!row) notFound();
  let o = enrichFull(row);
  // the same flat on Aqar gives the area, as in the lists
  if (o.area_bad && o.source === 'bayut' && o.lng != null && o.lat != null && o.price_sar) {
    const near = await q<Offer[]>(`offers?select=*&org_id=is.null&gone=is.null&source=eq.aqar&ptype=eq.apartment&price_sar=eq.${Number(o.price_sar)}&lng=gte.${o.lng - 0.0006}&lng=lte.${o.lng + 0.0006}&lat=gte.${o.lat - 0.00055}&lat=lte.${o.lat + 0.00055}&limit=50`, 3600).catch(() => []);
    [o] = twinAreas([o, ...near.map(enrichFull)]);
  }
  const land = o.ptype === 'land' ? await landData().catch(() => null) : null;
  const cls = o.ptype === 'commercial' ? 'commercial' : 'residential';
  const [ds, tr] = o.district_id ? await Promise.all([
    q<{ name_ar: string; name_en: string | null }[]>(`districts?select=name_ar,name_en&id=eq.${o.district_id}`),
    q<Quarter[]>(`rpc/price_trend?p_districts=%7B${o.district_id}%7D&p_classes=%7B${cls}%7D`),
  ]) : [[], []];
  const d = ds[0];
  return <ReportClient ar={ar} o={o} land={land} district={d ? (ar ? d.name_ar : d.name_en ?? d.name_ar) : null} cls={cls} trend={tr.slice(-8)} today={new Date().toISOString().slice(0, 10)} />;
}
