import { dataStatus, districtScores, factsAt } from '@/lib/db';
import { period } from '@/lib/format';
import { getLang } from '@/lib/i18n';
import OppClient from './OppClient';

export const revalidate = 3600;

export default async function Opportunities({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const ar = (await getLang()) === 'ar'; const sp = await searchParams;
  const [data, ds, ...past] = await Promise.all([districtScores(), dataStatus(), ...[4, 3, 2, 1].map((k) => factsAt(k).catch(() => []))]);
  return (
    <>
      <header>
        <div className="eyebrow">{ar ? 'الفرص الاستثمارية' : 'Investment opportunities'}</div><h1>{ar ? 'أيّ الأحياء أقوى للاستثمار؟' : 'Which districts are strongest?'}</h1>
        <p className="sub">{ar ? 'خمسة أسئلة لكل حي، لكل سؤال رقم فعلي ونقطتان كحد أقصى. المجموع من 10.' : 'Five questions per district, each with a real figure and up to 2 points. Total out of 10.'}</p>
      </header>
      <OppClient data={data} past={past} latest={ds.latest_quarter} ar={ar} initial={sp.d ? Number(sp.d) : undefined} cur={period(ds.cur_from, ds.cur_to, ar)} prev={period(ds.prev_from, ds.prev_to, ar)} />
    </>
  );
}
