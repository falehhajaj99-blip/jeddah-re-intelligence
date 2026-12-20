import { districtScores } from '@/lib/db';
import { getLang } from '@/lib/i18n';
import MapClient from './MapClient';

export const revalidate = 3600;

export default async function MapPage() {
  const ar = (await getLang()) === 'ar';
  const data = await districtScores();
  return (
    <>
      <header><div className="eyebrow">{ar ? 'خريطة جدة' : 'Jeddah map'}</div><h1>{ar ? 'خريطة ذكاء الأحياء' : 'District intelligence map'}</h1><p className="sub">{ar ? 'اختر حياً لعرض الأدلة.' : 'Select a district to see its evidence.'}</p></header>
      <MapClient data={data} ar={ar} />
    </>
  );
}
