import { getLang } from '@/lib/i18n';
import { q } from '@/lib/db';
import SatelliteMap, { type Place } from './SatelliteMap';

type Row = { properties: { id: number; ar: string; en: string | null; cx?: number | null; cy?: number | null } };

export default async function SatellitePage() {
  const ar = (await getLang()) === 'ar';
  // district names and centres only; without them the map still works, just without the picker
  const places: Place[] = await q<{ features: Row[] }>('rpc/district_map').then((fc) => fc.features
    .filter((f) => f.properties.cx != null && f.properties.cy != null)
    .map(({ properties: p }) => ({ id: p.id, name: ar ? p.ar : p.en ?? p.ar, at: [p.cx!, p.cy!] as [number, number] }))
    .sort((a, b) => a.name.localeCompare(b.name, ar ? 'ar' : 'en'))).catch(() => []);
  return (
    <div className="mappage" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <header>
        <h1>{ar ? 'صورة القمر الصناعي والقطع' : 'Satellite image and plots'}</h1>
        <p className="note" style={{ margin: 0 }}>{ar
          ? 'حدود القطع تقديرية من خطوط الشوارع والمباني المفتوحة، وليست حدود الصك أو المخطط المعتمد.'
          : 'Plot lines are estimates from open street and building outlines, not deed or approved-plan boundaries.'}</p>
      </header>
      <SatelliteMap ar={ar} places={places} />
    </div>
  );
}
