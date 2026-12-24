import { preload } from 'react-dom';
import { allDistricts, dataStatus, q } from '@/lib/db';
import { period } from '@/lib/format';
import { getLang } from '@/lib/i18n';
import OffersClient from './OffersClient';

export const revalidate = 3600;

export default async function OffersPage() {
  preload('/api/offers', { as: 'fetch', crossOrigin: 'anonymous' }); // start the list together with the page, not after its scripts
  const ar = (await getLang()) === 'ar';
  const [ds, pts, st] = await Promise.all([allDistricts(), q<{ id: number; cx: number; cy: number; med: number | null }[]>('rpc/district_points'), dataStatus()]);
  // same district median and inside-the-district point the map uses
  const P = new Map(pts.map((x) => [x.id, x]));
  const districts = ds.filter((d) => d.name_ar !== 'أخرى').map((d) => {
    const x = P.get(d.id);
    return { id: d.id, ar: d.name_ar, en: d.name_en ?? d.name_ar, med: x?.med != null ? Number(x.med) : null, cx: x ? Number(x.cx) : null, cy: x ? Number(x.cy) : null };
  });
  return (
    <>
      <header>
        <div className="eyebrow">{ar ? 'عروض البيع والفرص الاستثمارية' : 'Sale and investment offers'}</div>
        <h1>{ar ? 'العروض المتوفرة' : 'Available offers'}</h1>
        <p className="sub">{ar ? 'أسعار مطلوبة من المعلنين، وليست صفقات مسجلة.' : 'Asking prices from advertisers, not recorded deals.'}</p>
        <details className="fdet"><summary>{ar ? 'من أين تأتي العروض؟' : 'Where do the offers come from?'}</summary><p className="note">{ar
          ? 'عروض البيع في جدة من إعلانات عقار وبيوت، إضافة إلى ما يدخله الفريق، مع فلاتر للبحث. الأسعار هنا أسعار مطلوبة من المعلنين، وليست صفقات مسجلة، وتُقارن بوسيط صفقات الحي المسجلة في وزارة العدل. للاستخدام الداخلي فقط.'
          : 'Jeddah offers for sale from Aqar and Bayut ads plus those the team adds, with search filters. Prices are asking prices, not recorded deals, compared with the district median of Ministry of Justice deeds. Internal use only.'}</p></details>
      </header>
      <OffersClient ar={ar} districts={districts} per={period(st.cur_from, st.cur_to, ar)} />
    </>
  );
}
