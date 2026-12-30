import { n0, bn, qName } from '@/lib/format';
import { SO_FAR, BEFORE, BUSIEST, REPORT_URL, average, minus } from '@/lib/quarterSoFar';

/** Totals of the running quarter, kept apart from the medians used everywhere else. */
export default function QuarterSoFar({ ar }: { ar: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const now = qName(SO_FAR.quarter, ar), old = qName(BEFORE.quarter, ar);
  const homes = minus(SO_FAR.all, SO_FAR.commercial);
  const falah = BUSIEST[0];
  const money = (v: number) => (ar ? `${bn(v)} مليار ر.س` : `SAR ${bn(v)}bn`);
  const card = (l: string, t: typeof homes, b: typeof homes) => (
    <div className="card kpi"><span className="l">{l}</span><span className="v">{n0(t.deals)} <small>{T('صفقة', 'deals')}</small></span>
      <span className="d plain">{money(t.value)}</span>
      <span className="d plain">{T('متوسط المتر', 'Average per m²')} {n0(average(t))} {T('ر.س', 'SAR')} ({old}: {n0(average(b))})</span></div>
  );
  return (
    <>
      <div className="alert" role="note">{T(`غير مكتمل: من 1 أكتوبر إلى 29 نوفمبر 2026 فقط. هذه متوسطات (القيمة ÷ المساحة) وليست الوسيط المستخدم في بقية الموقع، فلا تقارنها به.`, `Incomplete: 1 October to 29 November 2026 only. These are averages (value ÷ area), not the medians used on the rest of the site, so do not compare the two.`)}</div>
      <div className="qsf">
        {card(T(`السكني، ${now}`, `Residential, ${now}`), homes, BEFORE.residential)}
        {card(T(`التجاري، ${now}`, `Commercial, ${now}`), SO_FAR.commercial, BEFORE.commercial)}
      </div>
      <div className="scroll"><table className="t"><thead><tr><th>{T('أنشط الأحياء (كل الأنواع)', 'Busiest districts (all types)')}</th><th className="num">{T('الصفقات', 'Deals')}</th><th className="num">{T('متوسط المتر', 'Average per m²')}</th><th className="num">{T(`المتوسط في ${old}`, `Average in ${old}`)}</th></tr></thead>
        <tbody>{BUSIEST.map((d) => <tr key={d.en}><td>{T(d.ar, d.en)}</td><td className="num">{n0(d.now.deals)}</td><td className="num">{n0(average(d.now))}</td><td className="num">{n0(average(d.before))}</td></tr>)}</tbody></table></div>
      <p className="note">{T(`صفقة كبيرة واحدة قد تغيّر المتوسط كثيراً. حي الفلاح وحده ${n0(falah.now.deals)} صفقة، مقابل ${n0(falah.before.deals)} في ${old} كاملاً. لا تدخل هذه الأرقام في أي رقم آخر في الموقع.`, `One large deal can move an average a lot. Al Falah alone has ${n0(falah.now.deals)} deals, against ${n0(falah.before.deals)} in all of ${old}. These figures are not part of any other figure on the site.`)}</p>
      <a className="src" href={REPORT_URL} target="_blank" rel="noreferrer"><i />{T(`المصدر: التقرير التفاعلي لوزارة العدل، قُرئ في ${SO_FAR.readOn}. المتوسط محسوب.`, `Source: Ministry of Justice interactive report, read on ${SO_FAR.readOn}. Average calculated.`)}</a>
    </>
  );
}
