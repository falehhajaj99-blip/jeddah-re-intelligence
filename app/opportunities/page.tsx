import { dataStatus, districtScores } from '@/lib/db';
import { period } from '@/lib/format';
import { getLang } from '@/lib/i18n';
import OppClient from './OppClient';
import Src from '@/components/Src';

export const revalidate = 3600;

export default async function Opportunities({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const ar = (await getLang()) === 'ar'; const sp = await searchParams;
  const [data, ds] = await Promise.all([districtScores(), dataStatus()]);
  const grades = [...new Set(ds.sources.filter((s) => s.to >= ds.cur_from_date).map((s) => s.grade))].sort().join(' + ');
  return (
    <>
      <header style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
        <div><div className="eyebrow">{ar ? 'الفرص الاستثمارية' : 'Investment opportunities'}</div><h1>{ar ? 'أيّ الأحياء أكثر جاذبية للاستثمار؟' : 'District opportunity scores'}</h1><p className="sub">{ar ? 'جاذبية نسبية من 0 إلى 100 بناءً على البيانات المتاحة. كل درجة تُظهر مدخلاتها ومصادرها.' : 'Relative attractiveness, 0 to 100, on available evidence. Every score opens to its inputs and sources.'}</p></div>
        <span className="pill wait" style={{ whiteSpace: "normal", maxWidth: "100%" }}>{ar ? 'مؤشر أولي: يشمل السعر والسيولة والنشاط، ولا يشمل الإيجار ونظام البناء والموقع والعرض' : 'Early indicator: covers price, liquidity and activity; not rents, building rules, location or supply'}</span>
      </header>
      <Src k="score" ar={ar} how={ar ? 'المدخلات: الزخم والسيولة والنشاط من صكوك الوزارة' : 'inputs: momentum, liquidity and activity from deeds'} />
      <OppClient data={data} ar={ar} initial={sp.d ? Number(sp.d) : undefined} cur={period(ds.cur_from, ds.cur_to, ar)} prev={period(ds.prev_from, ds.prev_to, ar)} grade={grades} />
    </>
  );
}
