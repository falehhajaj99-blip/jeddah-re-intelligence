import Link from 'next/link';
import { allDistricts, deedQuery, q, type Deed, type DeedFilter } from '@/lib/db';
import { getLang, dname } from '@/lib/i18n';
import FilterBar from './FilterBar';
import { n0, median, quantile } from '@/lib/format';

export const revalidate = 3600;

export default async function Transactions({ searchParams }: { searchParams: Promise<DeedFilter> }) {
  const f = await searchParams; const lang = await getLang(); const ar = lang === 'ar';
  const from = f.from ?? '2025-01-01';
  const [districts, rows, last] = await Promise.all([allDistricts(), q<Deed[]>(deedQuery({ ...f, from })), q<{ deal_date: string }[]>('deeds?select=deal_date&order=deal_date.desc&limit=1')]);
  const init = Object.fromEntries(Object.entries({ ...f, from }).filter(([, v]) => typeof v === 'string' && v)) as Record<string, string>;
  const ppsm = rows.filter((r) => r.is_valid_for_pricing && r.price_per_m2).map((r) => Number(r.price_per_m2));
  const qs = new URLSearchParams(Object.entries({ ...f, from }).filter(([, v]) => v) as [string, string][]).toString();
  const cls = { residential: ar ? 'سكني' : 'Residential', commercial: ar ? 'تجاري' : 'Commercial', agricultural: ar ? 'زراعي' : 'Agricultural', other: ar ? 'أخرى' : 'Other' } as Record<string, string>;
  const L = ar ? { eb: 'قاعدة الصفقات', h: 'البحث عن صفقات مقارنة', sub: 'صكوك البيع في جدة من وزارة العدل. اختر الحي والمساحة لبناء مجموعة أدلة.', d: 'الحي', all: 'كل الأحياء', c: 'التصنيف', min: 'أقل مساحة م²', max: 'أكبر مساحة م²', from: 'من تاريخ', go: 'بحث', csv: 'تصدير CSV', n: 'صفقات مطابقة', med: 'الوسيط ر.س/م²', iqr: 'الربيع الأدنى إلى الأعلى', ref: 'رقم الصك', date: 'التاريخ', area: 'المساحة م²', price: 'السعر ر.س', p: 'ر.س/م²', flag: 'مستبعد من التسعير', cap: 'يعرض أحدث 1,000 صفقة.' }
    : { eb: 'Transactions database', h: 'Comparable finder', sub: 'Ministry of Justice sale deeds for Jeddah. Filter by district and size to build an evidence set.', d: 'District', all: 'All districts', c: 'Class', min: 'Min area m²', max: 'Max area m²', from: 'From date', go: 'Search', csv: 'Export CSV', n: 'Matching deeds', med: 'Median SAR/m²', iqr: '25th to 75th percentile', ref: 'MoJ ref', date: 'Date', area: 'Area m²', price: 'Price SAR', p: 'SAR/m²', flag: 'Excluded from pricing', cap: 'Shows the latest 1,000 deeds.' };
  return (
    <>
      <header><div className="eyebrow">{L.eb}</div><h1>{L.h}</h1><p className="sub">{L.sub}</p></header>
      <FilterBar districts={districts.filter((d) => d.name_ar !== 'أخرى')} init={init} ar={ar} dataEnd={last[0]?.deal_date ?? '2026-03-31'} />
      <div className="grid4">
        <div className="card kpi"><span className="l">{L.n}</span><span className="v">{n0(rows.length)}</span><span className="note">{rows.length === 1000 ? L.cap : ''}</span></div>
        <div className="card kpi"><span className="l">{L.med}</span><span className="v">{n0(median(ppsm))}</span><span className="note">n = {ppsm.length}</span></div>
        <div className="card kpi"><span className="l">{L.iqr}</span><span className="v" style={{ fontSize: 20 }}><bdi dir="ltr">{n0(quantile(ppsm, 0.25))} – {n0(quantile(ppsm, 0.75))}</bdi></span></div>
        <div className="card kpi"><span className="l">{L.csv}</span><a className="btn ghost" href={`/api/deeds?${qs}`} style={{ alignSelf: 'flex-start' }}>↓ CSV</a><span className="note">{ar ? 'حتى 5,000 صفقة بالفلاتر الحالية' : 'Up to 5,000 deeds with current filters'}</span></div>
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
