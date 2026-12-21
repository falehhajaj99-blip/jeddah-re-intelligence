import { dataStatus, districtScores } from '@/lib/db';
import { period } from '@/lib/format';
import { getLang } from '@/lib/i18n';
import OffersClient from './OffersClient';

export const revalidate = 3600;

export default async function OffersPage() {
  const ar = (await getLang()) === 'ar';
  const [ds, st] = await Promise.all([districtScores(), dataStatus()]);
  const districts = ds.filter((d) => d.name_ar !== 'أخرى').map((d) => ({ id: d.id, ar: d.name_ar, en: d.name_en ?? d.name_ar, med: d.med_cur ?? null }));
  return (
    <>
      <header>
        <div className="eyebrow">{ar ? 'عروض الأراضي' : 'Land offers'}</div>
        <h1>{ar ? 'عروض البيع والفرص الاستثمارية' : 'Sale and investment offers'}</h1>
        <p className="sub">{ar
          ? 'كل العروض التي أدخلها الفريق، مع فلاتر للبحث. الأسعار هنا أسعار مطلوبة من المعلنين، وليست صفقات مسجلة، وتُقارن بوسيط صفقات الحي المسجلة في وزارة العدل.'
          : 'Every offer the team has entered, with search filters. Prices here are asking prices, not recorded deals, compared with the district median of Ministry of Justice deeds.'}</p>
      </header>
      <OffersClient ar={ar} districts={districts} per={period(st.cur_from, st.cur_to, ar)} />
    </>
  );
}
