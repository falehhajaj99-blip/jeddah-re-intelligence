import { preload } from 'react-dom';
import { cityQuarters, dataStatus, districtScores, q } from '@/lib/db';
import { classMedians, resChange } from '@/lib/classMedians';
import { period, qName, viaNote } from '@/lib/format';
import { totalOf } from '@/lib/score';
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
  preload('/api/offers', { as: 'fetch', crossOrigin: 'anonymous' }); // start the list together with the page, not after its scripts
  const ar = (await getLang()) === 'ar';
  const [fc0, st, qs, mixRaw, scores] = await Promise.all([
    q<DistrictFC>('rpc/district_map'), dataStatus(), cityQuarters(), q<MixRow[] | null>('rpc/class_mix').catch(() => null), districtScores(),
  ]);
  const cm = await classMedians(st.cur_quarters, st.prev_quarters);
  // one score everywhere: the map shows the same points as the opportunities page
  const sc = new Map(scores.filter((s) => s.ranked).map((s) => [s.id, totalOf(s)]));
  const fc: DistrictFC = { ...fc0, features: fc0.features.map((f) => ({ ...f, properties: { ...f.properties, score: sc.get(f.properties.id) ?? null, mom: resChange(cm[f.properties.id]), res: cm[f.properties.id]?.res ?? null, com: cm[f.properties.id]?.com ?? null, res_n: cm[f.properties.id]?.res_n ?? 0, com_n: cm[f.properties.id]?.com_n ?? 0 } })) };
  // sales widget: the last 8 quarters ending at the latest loaded quarter; a quarter missing from the data stays a gap
  const byQ = new Map(qs.map((r) => [r.quarter, r]));
  const q8: QPoint[] = quartersBack(st.latest_quarter, 8).map((k) => {
    const r = byQ.get(k);
    return { q: k, label: qName(k, ar), deals: r ? r.deals : null, med: r ? r.median_ppsm : null };
  });
  // market mix: deal value by property class over the current 4-quarter period
  const mix = mixRaw ?? [];
  return (
    <div className="mappage" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <header>
        <div className="eyebrow">{ar ? 'الخريطة' : 'Jeddah map'}</div>
        <h1>{ar ? 'خريطة الصفقات والعروض في جدة' : 'Jeddah deals and offers map'}</h1>
        <p className="sub">{ar
          ? `${fc.features.length} حياً. اختر "الصفقات" لأسعار الصفقات المسجلة في كل حي، أو "العروض" لإعلانات البيع ومواصفاتها ونظام البناء.`
          : `${fc.features.length} districts. Pick "Deals" for recorded deal prices by district, or "Offers" for ads for sale with their details and building rules.`}</p>
      </header>
      <Suspense><MapClient fc={fc} ar={ar} cur={period(st.cur_from, st.cur_to, ar)} prev={period(st.prev_from, st.prev_to, ar)} q8={q8} mix={mix} via={viaNote(st, ar)} /></Suspense>
    </div>
  );
}
