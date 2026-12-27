import { getLang } from '@/lib/i18n';
import SatelliteMap from './SatelliteMap';

export default async function SatellitePage() {
  const ar = (await getLang()) === 'ar';
  return (
    <div className="mappage" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <header>
        <h1>{ar ? 'صورة القمر الصناعي والقطع' : 'Satellite image and plots'}</h1>
        <p className="sub">{ar
          ? 'عينة من شمال جدة. حدود القطع تقديرية من خطوط الشوارع والمباني المفتوحة، وليست حدود الصك أو المخطط المعتمد.'
          : 'Sample area in north Jeddah. Plot lines are estimates from open street and building outlines, not deed or approved-plan boundaries.'}</p>
      </header>
      <SatelliteMap ar={ar} />
    </div>
  );
}
