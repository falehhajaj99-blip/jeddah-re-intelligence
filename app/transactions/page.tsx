import Link from 'next/link';
import { allDistricts, deedQuery, q, type Deed, type DeedFilter } from '@/lib/db';
import { getLang, dname } from '@/lib/i18n';
import { n0, median, quantile } from '@/lib/format';

export const revalidate = 3600;

export default async function Transactions({ searchParams }: { searchParams: Promise<DeedFilter> }) {
  const f = await searchParams; const lang = await getLang(); const ar = lang === 'ar';
  const from = f.from ?? '2025-01-01';
  const [districts, rows] = await Promise.all([allDistricts(), q<Deed[]>(deedQuery({ ...f, from }))]);
  const ppsm = rows.filter((r) => r.is_valid_for_pricing && r.price_per_m2).map((r) => Number(r.price_per_m2));
  const qs = new URLSearchParams(Object.entries({ ...f, from }).filter(([, v]) => v) as [string, string][]).toString();
  const cls = { residential: ar ? 'سكني' : 'Residential', commercial: ar ? 'تجاري' : 'Commercial', agricultural: ar ? 'زراعي' : 'Agricultural', other: ar ? 'أخرى' : 'Other' } as Record<string, string>;
  const L = ar ? { eb: 'قاعدة الصفقات', h: 'البحث عن صفقات مقارنة', sub: 'صكوك البيع في جدة من وزارة العدل. اختر الحي والمساحة لبناء مجموعة أدلة.', d: 'الحي', all: 'كل الأحياء', c: 'التصنيف', min: 'أقل مساحة م²', max: 'أكبر مساحة م²', from: 'من تاريخ', go: 'بحث', csv: 'تصدير CSV', n: 'صفقات مطابقة', med: 'الوسيط ر.س/م²', iqr: 'الربيع الأدنى إلى الأعلى', ref: 'رقم الصك', date: 'التاريخ', area: 'المساحة م²', price: 'السعر ر.س', p: 'ر.س/م²', flag: 'مستبعد من التسعير', cap: 'يعرض أحدث 1,000 صفقة.' }
    : { eb: 'Transactions database', h: 'Comparable finder', sub: 'Ministry of Justice sale deeds for Jeddah. Filter by district and size to build an evidence set.', d: 'District', all: 'All districts', c: 'Class', min: 'Min area m²', max: 'Max area m²', from: 'From date', go: 'Search', csv: 'Export CSV', n: 'Matching deeds', med: 'Median SAR/m²', iqr: '25th to 75th percentile', ref: 'MoJ ref', date: 'Date', area: 'Area m²', price: 'Price SAR', p: 'SAR/m²', flag: 'Excluded from pricing', cap: 'Shows the latest 1,000 deeds.' };
  return (
    <>
      <header><div className="eyebrow">{L.eb}</div><h1>{L.h}</h1><p className="sub">{L.sub}</p></header>
      <form className="card" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="f">{L.d}<select name="district" defaultValue={f.district ?? ''}><option value="">{L.all}</option>{districts.map((d) => <option key={d.id} value={d.id}>{dname(lang, d)}</option>)}</select></label>
        <label className="f">{L.c}<select name="cls" defaultValue={f.cls ?? ''}><option value="">–</option>{['residential', 'commercial', 'agricultural'].map((c) => <option key={c} value={c}>{cls[c]}</option>)}</select></label>
        <label className="f">{L.min}<input name="min" inputMode="numeric" defaultValue={f.min ?? ''} style={{ width: 120 }} /></label>
        <label className="f">{L.max}<input name="max" inputMode="numeric" defaultValue={f.max ?? ''} style={{ width: 120 }} /></label>
        <label className="f">{L.from}<input name="from" type="date" defaultValue={from} /></label>
        <button className="btn" type="submit">{L.go}</button>
        <a className="btn ghost" href={`/api/deeds?${qs}`}>{L.csv}</a>
      </form>
      <div className="grid4">
        <div className="card kpi"><span className="l">{L.n}</span><span className="v">{n0(rows.length)}</span><span className="note">{rows.length === 1000 ? L.cap : ''}</span></div>
        <div className="card kpi"><span className="l">{L.med}</span><span className="v">{n0(median(ppsm))}</span><span className="note">n = {ppsm.length}</span></div>
        <div className="card kpi"><span className="l">{L.iqr}</span><span className="v" style={{ fontSize: 20 }}>{n0(quantile(ppsm, 0.25))} – {n0(quantile(ppsm, 0.75))}</span></div>
      </div>
      <section className="card">
        <div className="scroll">
          <table className="t"><thead><tr><th>{L.ref}</th><th>{L.date}</th><th>{L.d}</th><th>{L.c}</th><th className="num">{L.area}</th><th className="num">{L.price}</th><th className="num">{L.p}</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.ref} style={r.is_valid_for_pricing ? undefined : { color: '#8A8F98' }} title={r.is_valid_for_pricing ? undefined : L.flag}>
                <td style={{ fontFamily: 'IBM Plex Mono, monospace' }}>{r.ref}</td><td>{r.deal_date}</td><td>{dname(lang, r.districts)}</td>
                <td>{cls[r.property_class]}{r.property_type ? ` · ${r.property_type}` : ''}</td>
                <td className="num">{n0(r.area_m2)}</td><td className="num">{n0(r.price_sar)}</td><td className="num">{r.is_valid_for_pricing ? n0(r.price_per_m2) : '–'}</td>
              </tr>))}</tbody></table>
        </div>
        <p className="note">{ar ? 'المصدر: وزارة العدل، صكوك البيع (درجة A). الصفقات متعددة العقارات أو غير المعقولة تظهر رمادية ولا تدخل في الإحصاءات. لا تتضمن الملفات أسماء الملاك.' : 'Source: Ministry of Justice sale deeds (Grade A). Multi-property or implausible deeds are greyed and left out of the statistics. Files carry no owner names.'} <Link href="/data">{ar ? 'مركز البيانات' : 'Data hub'}</Link></p>
      </section>
    </>
  );
}
