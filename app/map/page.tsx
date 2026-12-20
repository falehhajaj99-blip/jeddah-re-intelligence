import { dataStatus, q } from '@/lib/db';
import { period } from '@/lib/format';
import { getLang } from '@/lib/i18n';
import { Suspense } from 'react';
import MapClient, { type DistrictFC } from './MapClient';

export const revalidate = 3600;

export default async function MapPage() {
  const ar = (await getLang()) === 'ar';
  const [fc, st] = await Promise.all([q<DistrictFC>('rpc/district_map'), dataStatus()]);
  return (
    <div className="mappage" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <header>
        <div className="eyebrow">{ar ? 'خريطة جدة' : 'Jeddah map'}</div>
        <h1>{ar ? 'خريطة ذكاء الأحياء' : 'District intelligence map'}</h1>
        <p className="sub">{ar
          ? `${fc.features.length} حياً بحدودها الفعلية فوق صور الأقمار الصناعية. مرّر على حي لقراءة سريعة، واضغط لعرض الأدلة.`
          : `${fc.features.length} districts with real boundaries on satellite imagery. Hover for a quick read, click for the evidence.`}</p>
      </header>
      <Suspense><MapClient fc={fc} ar={ar} cur={period(st.cur_from, st.cur_to, ar)} prev={period(st.prev_from, st.prev_to, ar)} /></Suspense>
    </div>
  );
}
