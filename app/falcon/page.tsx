import type { Metadata } from 'next';
import { dataStatus, q } from '@/lib/db';
import { classMedians, resChange } from '@/lib/classMedians';
import { period } from '@/lib/format';
import { getLang } from '@/lib/i18n';
import type { DistrictFC } from '@/app/map/MapClient';
import FalconClient, { type FlyDistrict } from './FalconClient';

export const revalidate = 3600;
export const metadata: Metadata = { title: 'Falcon flight over Jeddah' };

export default async function FalconPage() {
  const ar = (await getLang()) === 'ar';
  const [fc, pts, st] = await Promise.all([q<DistrictFC>('rpc/district_map'), q<{ id: number; cx: number; cy: number }[]>('rpc/district_points'), dataStatus()]);
  const cm = await classMedians(st.cur_quarters, st.prev_quarters);
  const at = new Map(pts.map((p) => [p.id, p]));
  const ds: FlyDistrict[] = fc.features.flatMap((f) => {
    const p = f.properties, c = at.get(p.id); if (!c) return [];
    // the outline only tells which district a landing spot is in, so four decimals (about 10 m) are enough
    const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
    return [{ id: p.id, ar: p.ar, en: p.en, deals: p.deals, val: p.val, med: p.med, res: cm[p.id]?.res ?? null, com: cm[p.id]?.com ?? null, com_n: cm[p.id]?.com_n ?? 0, mom: resChange(cm[p.id]), lng: Number(c.cx), lat: Number(c.cy), rings: polys.map((r) => r[0].map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4] as [number, number])) }];
  });
  return (
    <div className="mappage">
      <header>
        <div className="eyebrow">{ar ? 'نسخة تجريبية' : 'Test copy'}</div>
        <h1>{ar ? 'تحليق الصقر فوق جدة' : 'Falcon flight over Jeddah'}</h1>
      </header>
      <FalconClient ar={ar} ds={ds} cur={period(st.cur_from, st.cur_to, ar)} prev={period(st.prev_from, st.prev_to, ar)} />
    </div>
  );
}
