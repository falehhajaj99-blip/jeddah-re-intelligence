import Link from 'next/link';
import { cityQuarters, dataStatus, districtScores } from '@/lib/db';
import { getLang, dname } from '@/lib/i18n';
import { n0, bn, pct, period, qName, viaNote } from '@/lib/format';
import Src from '@/components/Src';
import QuarterChart from '@/components/QuarterChart';
import JeddahHero from '@/components/JeddahHero';
import MarketCharts, { type Overview } from '@/components/MarketCharts';
import { q } from '@/lib/db';

export const revalidate = 3600;

export default async function Dashboard() {
  const lang = await getLang(); const ar = lang === 'ar';
  const [qs, ds, ov, st] = await Promise.all([cityQuarters(), districtScores(), q<Overview>('rpc/market_overview').catch(() => null), dataStatus()]);
  // Every period below comes from the data itself: the latest 4 quarters loaded vs the 4 before them.
  const P = period(st.cur_from, st.cur_to, ar), PP = period(st.prev_from, st.prev_to, ar);
  const sum = (qq: string[]) => {
    const rs = qs.filter((r) => qq.includes(r.quarter));
    return { n: rs.length, deals: rs.reduce((s, r) => s + r.deals, 0), value: rs.reduce((s, r) => s + r.value_sar, 0), inst: rs.reduce((s, r) => s + r.inst_deals, 0), instV: rs.reduce((s, r) => s + (r.inst_value_sar ?? 0), 0) };
  };
  const cur = sum(st.cur_quarters), prev = sum(st.prev_quarters);
  // per-quarter rates, so a missing quarter in either period does not distort the change
  const rate = (a: number, an: number, b: number, bn_: number) => (an && bn_ ? (a / an) / (b / bn_) - 1 : null);
  const movers = ds.filter((d) => d.deals_cur >= 40 && d.med_prev > 0 && d.med_cur > 0).map((d) => ({ id: d.id, name: dname(lang, d), med_prev: d.med_prev, med_cur: d.med_cur, deals_cur: d.deals_cur }));
  const years = new Map<string, { deals: number; value: number; inst: number; instV: number; quarters: number }>();
  for (const r of qs) {
    const y = r.quarter.slice(0, 4); const a = years.get(y) ?? { deals: 0, value: 0, inst: 0, instV: 0, quarters: 0 };
    a.deals += r.deals; a.value += r.value_sar; a.inst += r.inst_deals; a.instV += r.inst_value_sar ?? 0; a.quarters++; years.set(y, a);
  }
  const last = qs.at(-1)!; const lastYoY = qs.find((r) => r.quarter === `${+last.quarter.slice(0, 4) - 1}${last.quarter.slice(4)}`);
  const missing = st.missing;
  const via = viaNote(st, ar);
  const ksald = st.sources.find((s) => s.id === 'moj_sales_ksald' && s.from);
  const qnote = (qq: string[]) => (qq.length < 4 ? (ar ? ` (${qq.length} أرباع متاحة)` : ` (${qq.length} quarters available)`) : '');
  const L = ar ? {
    eb: 'نظرة عامة', h: 'سوق العقار في جدة', sub: `جميع صفقات البيع المسجلة في مدينة جدة وفق بيانات وزارة العدل. آخر تحديث: ${st.latest_date}.`,
    k1: `صفقات البيع، ${P}`, k2: `قيمة الصفقات، ${P}`, k3: `متوسط سعر المتر (الوسيط)، ${qName(last.quarter, true)}`, k4: `صفقات ≥ 10 ملايين، ${P}`,
    vsq: `للربع مقارنة بـ ${PP}`, chart: 'قيمة الصفقات الفصلية، مليار ريال', inst: 'الصفقات بحجم مؤسسي (≥ 10 ملايين)', year: 'السنة', deals: 'الصفقات', val: 'القيمة، مليار', top: `أكبر الأحياء حسب قيمة الصفقات، ${P}`, dist: 'الحي', med: 'الوسيط ر.س/م²', chg: `مقابل ${PP}`, open: 'عرض على الخريطة',
    foot: `آخر 12 شهراً متاحة (${P})${qnote(st.cur_quarters)} مقابل الـ12 شهراً السابقة (${PP})${qnote(st.prev_quarters)}. تتحدث الفترات تلقائياً مع كل ربع جديد. الوسيط يجمع الأراضي والمباني.`,
  } : {
    eb: 'Executive dashboard', h: 'Jeddah market overview', sub: `Every registered sale in Jeddah city, from Ministry of Justice deed data. Latest data: ${st.latest_date}.`,
    k1: `Registered sales, ${P}`, k2: `Deal value, ${P}`, k3: `Median SAR/m², ${qName(last.quarter, false)}`, k4: `Deals ≥ SAR 10m, ${P}`,
    vsq: `per quarter vs ${PP}`, chart: 'Quarterly deal value, SAR bn', inst: 'Institutional-size deals (≥ SAR 10m)', year: 'Year', deals: 'Deals', val: 'SAR bn', top: `Top districts by deal value, ${P}`, dist: 'District', med: 'Median SAR/m²', chg: `vs ${PP}`, open: 'Open on map',
    foot: `Latest 12 months available (${P})${qnote(st.cur_quarters)} against the 12 months before (${PP})${qnote(st.prev_quarters)}. Periods move forward automatically with each new quarter. Medians mix land and built units.`,
  };
  const alert = [
    missing.length ? (ar ? `ربع غير متاح: ${missing.map((m) => qName(m, true)).join('، ')}. الملف المنشور كان مكرراً من ربع سابق فرفضه نظام الإدخال تلقائياً، لذلك تُقارن الفترات بمعدل الصفقات للربع.` : `Quarter not available: ${missing.map((m) => qName(m, false)).join(', ')}. The published file repeated an earlier quarter, so the importer rejected it; periods are compared per quarter.`) : '',
    ksald ? (ar ? `صفقات ${ksald.from} إلى ${ksald.to} من نسخة برخصة مفتوحة لبيانات بوابة وزارة العدل (درجة B) لأن النسخة المعتادة لم تُحدَّث بعد؛ الشهر الأخير قد يكون أولياً.` : `Deals from ${ksald.from} to ${ksald.to} come from an open-licence copy of the Ministry's portal data (grade B), because our usual mirror has not been updated yet; the last month may be preliminary.`) : '',
  ].filter(Boolean).join(' ');
  return (
    <>
      <JeddahHero ar={ar} eyebrow={L.eb} title={L.h} sub={L.sub} stats={[
        { l: ar ? 'صكوك بيع في القاعدة' : 'Sale deeds in the database', v: n0(qs.reduce((s, r) => s + r.deals, 0)) },
        { l: ar ? `صفقات ${P}` : `Deals, ${P}`, v: n0(cur.deals) },
        { l: ar ? `الوسيط ر.س/م²، ${qName(last.quarter, true)}` : `Median SAR/m², ${qName(last.quarter, false)}`, v: n0(last.median_ppsm) },
      ]} note={<Src k="moj" ar={ar} via={via} />} />
      <div className="grid4">
        <div className="card kpi"><span className="l">{L.k1}</span><span className="v">{n0(cur.deals)}</span><span className={`d ${(rate(cur.deals, cur.n, prev.deals, prev.n) ?? 0) < 0 ? 'neg' : ''}`}>{pct(rate(cur.deals, cur.n, prev.deals, prev.n))} {L.vsq}</span><Src k="moj" ar={ar} how={ar ? 'عدد الصكوك' : 'count of deeds'} /></div>
        <div className="card kpi"><span className="l">{L.k2}</span><span className="v">SAR {bn(cur.value)}bn</span><span className={`d ${(rate(cur.value, cur.n, prev.value, prev.n) ?? 0) < 0 ? 'neg' : ''}`}>{pct(rate(cur.value, cur.n, prev.value, prev.n))} {L.vsq}</span><Src k="moj" ar={ar} how={ar ? 'مجموع أسعار الصكوك' : 'sum of deed prices'} /></div>
        <div className="card kpi"><span className="l">{L.k3}</span><span className="v">{n0(last.median_ppsm)}</span><span className={`d ${lastYoY && last.median_ppsm < lastYoY.median_ppsm ? 'neg' : ''}`}>{lastYoY ? `${pct(last.median_ppsm / lastYoY.median_ppsm - 1)} ${ar ? 'مقارنة بـ' : 'vs'} ${qName(lastYoY.quarter, ar)}` : ''}</span><Src k="calc" ar={ar} how={ar ? 'الوسيط = السعر ÷ المساحة' : 'median of price ÷ area'} /></div>
        <div className="card kpi"><span className="l">{L.k4}</span><span className="v">{n0(cur.inst)}</span><span className="d">SAR {bn(cur.instV)}bn</span><Src k="moj" ar={ar} how={ar ? 'صكوك بقيمة 10 ملايين فأكثر' : 'deeds of SAR 10m+'} /></div>
      </div>
      <div className="row">
        <section className="card" style={{ flex: '999 1 560px' }}><h2>{ar ? 'الأداء الفصلي' : 'Quarterly performance'}</h2><QuarterChart data={qs} missing={missing} label={L.chart} /><Src k="moj" ar={ar} via={via} /></section>
        <section className="card" style={{ flex: '1 1 280px' }}>
          <h2>{L.inst}</h2>
          <table className="t"><thead><tr><th>{L.year}</th><th className="num">{L.deals}</th><th className="num">{L.val}</th></tr></thead>
            <tbody>{[...years.entries()].map(([y, a]) => <tr key={y}><td>{y}{a.quarters < 4 ? ` (${a.quarters}${ar ? ' أرباع' : 'Q'})` : ''}</td><td className="num">{n0(a.inst)}</td><td className="num">{bn(a.instV)}</td></tr>)}</tbody></table>
          <Src k="moj" ar={ar} />
        </section>
      </div>
      {ov && <MarketCharts o={ov} movers={movers} ar={ar} cur={P} prev={PP} via={via} />}
      {alert && <div className="alert" role="note">{alert} <Link href="/data">{ar ? 'التفاصيل' : 'Details'}</Link></div>}
      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><h2>{L.top}</h2><Link href="/map">{L.open}</Link></div>
        <table className="t"><thead><tr><th>{L.dist}</th><th className="num">{L.deals}</th><th className="num">{L.val}</th><th className="num">{L.med}</th><th className="num">{L.chg}</th></tr></thead>
          <tbody>{ds.slice(0, 12).map((d) => <tr key={d.id}><td><span className="dcell"><Link href={`/map?d=${d.id}`} className="mapico" title={L.open} aria-label={L.open}>◎</Link><Link href={`/transactions?district=${d.id}`}>{dname(lang, d)}</Link></span></td><td className="num">{n0(d.deals_cur)}</td><td className="num">{(d.val_cur / 1e9).toFixed(2)}</td><td className="num">{n0(d.med_cur)}</td><td className={`num ${d.price_mom >= 0 ? 'pos' : 'neg'}`}>{pct(d.price_mom)}</td></tr>)}</tbody></table>
        <p className="note">{L.foot}</p>
        <Src k="calc" ar={ar} how={ar ? 'الصفقات والقيمة من الصكوك، والوسيط والتغير محسوبان' : 'deals and value from deeds; median and change calculated'} via={via} />
      </section>
    </>
  );
}
