import Link from 'next/link';
import { cityQuarters, districtScores } from '@/lib/db';
import { getLang, dname } from '@/lib/i18n';
import { n0, bn, pct } from '@/lib/format';
import QuarterChart from '@/components/QuarterChart';
import JeddahHero from '@/components/JeddahHero';
import MarketCharts, { type Overview } from '@/components/MarketCharts';
import { q } from '@/lib/db';

export const revalidate = 3600;

export default async function Dashboard() {
  const lang = await getLang(); const ar = lang === 'ar';
  const [qs, ds, ov] = await Promise.all([cityQuarters(), districtScores(), q<Overview>('rpc/market_overview').catch(() => null)]);
  const movers = ds.filter((d) => d.deals25 >= 40 && d.med24 > 0 && d.med25 > 0 && d.name_ar !== 'أخرى').map((d) => ({ id: d.id, name: dname(lang, d), med24: d.med24, med25: d.med25, deals25: d.deals25 }));
  const years = new Map<string, { deals: number; value: number; inst: number; instV: number; quarters: number }>();
  for (const r of qs) {
    const y = r.quarter.slice(0, 4); const a = years.get(y) ?? { deals: 0, value: 0, inst: 0, instV: 0, quarters: 0 };
    a.deals += r.deals; a.value += r.value_sar; a.inst += r.inst_deals; a.instV += r.inst_value_sar ?? 0; a.quarters++; years.set(y, a);
  }
  const y24 = years.get('2024')!, y23 = years.get('2023')!;
  const last = qs.at(-1)!; const lastYoY = qs.find((r) => r.quarter === `${+last.quarter.slice(0, 4) - 1}${last.quarter.slice(4)}`);
  const missing = ['2025-Q2'];
  const L = ar ? {
    eb: 'لوحة القيادة', h: 'نظرة عامة على سوق جدة', sub: 'كل صفقة بيع مسجلة في مدينة جدة، من بيانات وزارة العدل.',
    k1: 'صفقات البيع المسجلة، 2024', k2: 'قيمة الصفقات، 2024', k3: `متوسط سعر المتر (الوسيط)، ${last.quarter}`, k4: 'صفقات مؤسسية ≥ 10 مليون، 2024',
    vs: 'مقارنة بـ', chart: 'قيمة الصفقات الفصلية، مليار ريال', inst: 'الصفقات بحجم مؤسسي', year: 'السنة', deals: 'الصفقات', val: 'القيمة، مليار', top: 'أكبر الأحياء حسب قيمة الصفقات، 2025*', dist: 'الحي', med: 'الوسيط ر.س/م²', chg: 'مقابل 2024', open: 'عرض على الخريطة',
    alert: 'تنبيه جودة البيانات: ملف الربع الثاني 2025 المنشور يكرر بيانات الربع الثاني 2024، فرفضه نظام الإدخال تلقائياً. أرقام 2025 تغطي ثلاثة أرباع فقط.',
    foot: '* 2025 تشمل الربع الأول والثالث والرابع. المصدر: وزارة العدل، بعد التنظيف. الوسيط يجمع الأراضي والمباني.',
  } : {
    eb: 'Executive dashboard', h: 'Jeddah market overview', sub: 'Every registered sale in Jeddah city, from Ministry of Justice deed data.',
    k1: 'Registered sales, 2024', k2: 'Deal value, 2024', k3: `Median SAR/m², ${last.quarter}`, k4: 'Deals ≥ SAR 10m, 2024',
    vs: 'vs', chart: 'Quarterly deal value, SAR bn', inst: 'Institutional-size deals', year: 'Year', deals: 'Deals', val: 'SAR bn', top: 'Top districts by deal value, 2025*', dist: 'District', med: 'Median SAR/m²', chg: 'vs 2024', open: 'Open on map',
    alert: 'Data quality: the published Q2 2025 file repeats Q2 2024, so the importer rejected it automatically. 2025 figures cover three quarters.',
    foot: '* 2025 covers Q1, Q3 and Q4. Source: Ministry of Justice deeds, cleaned. Median SAR/m² mixes land and built units.',
  };
  return (
    <>
      <JeddahHero ar={ar} eyebrow={L.eb} title={L.h} sub={L.sub} stats={[
        { l: ar ? 'صكوك بيع في القاعدة' : 'Sale deeds in the database', v: n0(qs.reduce((s, r) => s + r.deals, 0)) },
        { l: ar ? 'حياً على الخريطة' : 'Districts mapped', v: '178' },
        { l: ar ? `الوسيط ر.س/م²، ${last.quarter}` : `Median SAR/m², ${last.quarter}`, v: n0(last.median_ppsm) },
      ]} />
      <div className="grid4">
        <div className="card kpi"><span className="l">{L.k1}</span><span className="v">{n0(y24.deals)}</span><span className="d">{pct(y24.deals / y23.deals - 1)} {L.vs} 2023</span></div>
        <div className="card kpi"><span className="l">{L.k2}</span><span className="v">SAR {bn(y24.value)}bn</span><span className="d">{pct(y24.value / y23.value - 1)} {L.vs} 2023</span></div>
        <div className="card kpi"><span className="l">{L.k3}</span><span className="v">{n0(last.median_ppsm)}</span><span className="d">{lastYoY ? `${pct(last.median_ppsm / lastYoY.median_ppsm - 1)} ${L.vs} ${lastYoY.quarter}` : ''}</span></div>
        <div className="card kpi"><span className="l">{L.k4}</span><span className="v">{n0(y24.inst)}</span><span className="d">SAR {bn(y24.instV)}bn</span></div>
      </div>
      <div className="row">
        <section className="card" style={{ flex: '999 1 560px' }}><h2>{ar ? 'الأداء الفصلي' : 'Quarterly performance'}</h2><QuarterChart data={qs} missing={missing} label={L.chart} /></section>
        <section className="card" style={{ flex: '1 1 280px' }}>
          <h2>{L.inst}</h2>
          <table className="t"><thead><tr><th>{L.year}</th><th className="num">{L.deals}</th><th className="num">{L.val}</th></tr></thead>
            <tbody>{[...years.entries()].map(([y, a]) => <tr key={y}><td>{y}{a.quarters < 4 ? ` (${a.quarters}Q)` : ''}</td><td className="num">{n0(a.inst)}</td><td className="num">{bn(a.instV)}</td></tr>)}</tbody></table>
        </section>
      </div>
      {ov && <MarketCharts o={ov} movers={movers} ar={ar} />}
      <div className="alert" role="note">{L.alert} <Link href="/data">{ar ? 'التفاصيل' : 'Details'}</Link></div>
      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><h2>{L.top}</h2><Link href="/map">{L.open}</Link></div>
        <table className="t"><thead><tr><th>{L.dist}</th><th className="num">{L.deals}</th><th className="num">{L.val}</th><th className="num">{L.med}</th><th className="num">{L.chg}</th></tr></thead>
          <tbody>{ds.slice(0, 12).map((d) => <tr key={d.id}><td><Link href={`/transactions?district=${d.id}`}>{dname(lang, d)}</Link> <Link href={`/map?d=${d.id}`} className="note" title={L.open}>◎</Link></td><td className="num">{n0(d.deals25)}</td><td className="num">{(d.val25 / 1e9).toFixed(2)}</td><td className="num">{n0(d.med25)}</td><td className={`num ${d.price_mom >= 0 ? 'pos' : 'neg'}`}>{pct(d.price_mom)}</td></tr>)}</tbody></table>
        <p className="note">{L.foot}</p>
      </section>
    </>
  );
}
