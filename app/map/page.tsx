import { cityQuarters, dataStatus, q } from '@/lib/db';
import { period, qName, viaNote } from '@/lib/format';
import { getLang } from '@/lib/i18n';
import { Suspense } from 'react';
import MapClient, { type DistrictFC, type MixRow, type QPoint } from './MapClient';

export const revalidate = 3600;

/** the n quarters ending at `last`, oldest first, e.g. 2026-Q3 → [2024-Q4 … 2026-Q3] */
function quartersBack(last: string, n: number): string[] {
  let [y, k] = last.split('-Q').map(Number);
  const out: string[] = [];
  for (let i = 0; i < n; i++) { out.unshift(`${y}-Q${k}`); k--; if (k === 0) { k = 4; y--; } }
  return out;
}

export default async function MapPage() {
  const ar = (await getLang()) === 'ar';
  const [fc, st, qs, mixRaw] = await Promise.all([
    q<DistrictFC>('rpc/district_map'), dataStatus(), cityQuarters(), q<MixRow[] | null>('rpc/class_mix').catch(() => null),
  ]);
  // sales widget: the last 8 quarters ending at the latest loaded quarter; a quarter missing from the data stays a gap
  const byQ = new Map(qs.map((r) => [r.quarter, r]));
  const q8: QPoint[] = quartersBack(st.latest_quarter, 8).map((k) => {
    const r = byQ.get(k);
    return { q: k, label: qName(k, ar), deals: r ? r.deals : null, med: r ? r.median_ppsm : null };
  });
  // market mix: deal value by property class over the current 4-quarter period
  const mix = mixRaw ?? [];
  return (
    <div className="mappage" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <header>
        <div className="eyebrow">{ar ? 'الخريطة' : 'Jeddah map'}</div>
        <h1>{ar ? 'خريطة أسعار الأحياء في جدة' : 'District intelligence map'}</h1>
        <p className="sub">{ar
          ? `${fc.features.length} حياً فوق صور الأقمار الصناعية ومبانٍ ثلاثية الأبعاد. اضغط على دبوس السعر لعرض بطاقة الحي وآخر صفقة، أو اختر "خريطة عادية" لإخفاء الحدود والألوان.`
          : `${fc.features.length} districts on satellite imagery with 3D buildings. Tap a price pin for the district card and latest deal, or pick "Normal map" to hide borders and colours.`}</p>
      </header>
      <Suspense><MapClient fc={fc} ar={ar} cur={period(st.cur_from, st.cur_to, ar)} prev={period(st.prev_from, st.prev_to, ar)} q8={q8} mix={mix} via={viaNote(st, ar)} /></Suspense>
    </div>
  );
}
