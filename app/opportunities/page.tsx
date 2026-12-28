import { dataStatus, districtScores } from '@/lib/db';
import { period } from '@/lib/format';
import { getLang } from '@/lib/i18n';
import OppClient from './OppClient';
import Src from '@/components/Src';
import More from '@/components/More';

export const revalidate = 3600;

export default async function Opportunities({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const ar = (await getLang()) === 'ar'; const sp = await searchParams;
  const [data, ds] = await Promise.all([districtScores(), dataStatus()]);
  const grades = [...new Set(ds.sources.filter((s) => s.to >= ds.cur_from_date).map((s) => s.grade))].sort().join(' + ');
  return (
    <>
      <header style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
        <div><div className="eyebrow">{ar ? 'الفرص الاستثمارية' : 'Investment opportunities'}</div><h1>{ar ? 'أيّ الأحياء أكثر جاذبية للاستثمار؟' : 'District opportunity scores'}</h1><p className="sub">{ar ? 'جاذبية نسبية من 0 إلى 100 بناءً على البيانات المتاحة. كل درجة تُظهر مدخلاتها ومصادرها.' : 'Relative attractiveness, 0 to 100, on available evidence. Every score opens to its inputs and sources.'}</p></div>
      </header>
      <OppClient data={data} ar={ar} initial={sp.d ? Number(sp.d) : undefined} cur={period(ds.cur_from, ds.cur_to, ar)} prev={period(ds.prev_from, ds.prev_to, ar)} grade={grades} />
      <div className="mores"><More id="o-basis" title={ar ? 'على ماذا تعتمد الدرجة؟' : 'What is the score based on?'} hint={ar ? 'المصادر والحدود' : 'Sources and limits'}>
        <p style={{ margin: 0 }}>{ar ? 'مؤشر أولي: يشمل السعر والسيولة والنشاط، والإيجار والموقع حيث تتوفر بياناتهما، ولا يشمل نظام البناء والعرض. يُفصل البيع الجماعي بسعر واحد (20 صفقة فأكثر تبلغ خُمس صفقات الحي)، ويُقارن السعر لنفس النوع وفئة المساحة، ولا يأخذ الحي درجة إذا قلّت صفقاته المقارنة عن 50 في أي من السنتين.' : 'Early indicator: covers price, liquidity and activity, plus rents and location where data exists; not building rules or supply. Bulk sales at one price (20 or more deals making up a fifth of the district) are left out, prices are compared for the same type and size band, and a district with fewer than 50 comparable deals in either year gets no score.'}</p>
      <Src k="score" ar={ar} how={ar ? 'مع الإيجارات من الهيئة العامة للعقار والمسافات من Overture Maps' : 'with rents from the Real Estate General Authority and distances from Overture Maps'} />
      </More></div>
    </>
  );
}
