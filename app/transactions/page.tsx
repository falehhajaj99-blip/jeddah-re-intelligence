import Link from 'next/link';
import { allDistricts, dataStatus, deedQuery, deedStats, priceTrend, q, qCount, type Deed, type DeedFilter, type DeedStats, type TrendRow } from '@/lib/db';
import PriceTrend from '@/components/PriceTrend';
import More from '@/components/More';
import { getLang, dname } from '@/lib/i18n';
import FilterBar from './FilterBar';
import DealsTable from './DealsTable';
import { n0, viaNote } from '@/lib/format';
import Src from '@/components/Src';

export const revalidate = 3600;

export default async function Transactions({ searchParams }: { searchParams: Promise<DeedFilter> }) {
  const f = await searchParams; const lang = await getLang(); const ar = lang === 'ar';
  const st = await dataStatus();
  const from = f.from ?? st.cur_from_date;
  const cur: Record<string, string> = Object.fromEntries(Object.entries({ ...f, from }).filter(([, v]) => typeof v === 'string' && v)) as Record<string, string>;
  // MoJ recorded property type (land, apartment, villa...) only for Q1-Q3 2023 deals. For any other period a type
  // filter would silently return 0, so drop it and say so plainly above the results.
  const typeNA = !!cur.type && ((cur.from ?? '') > '2023-09-30' || (!!cur.to && cur.to < '2023-01-01'));
  const droppedType = typeNA ? cur.type : '';
  if (typeNA) delete cur.type;
  // homes and commercial deals differ in price, so a mixed median is always shown with each class's own median beside it
  const picked = (cur.cls ?? '').split(',').filter(Boolean);
  const split = ['residential', 'commercial'].filter((c) => picked.length !== 1 && (!picked.length || picked.includes(c)));
  const [districts, rows, last, stats, trend, parts] = await Promise.all([
    allDistricts(), q<Deed[]>(deedQuery(cur, 200)), q<{ deal_date: string }[]>('deeds?select=deal_date&order=deal_date.desc&limit=1'),
    deedStats(cur),
    priceTrend(cur).catch(() => [] as TrendRow[]),
    Promise.all(split.map(async (c) => ({ c, s: await deedStats({ ...cur, cls: c }) }))),
  ]);
  const init = cur;
  const total = stats.n;
  const dataEnd = last[0]?.deal_date ?? st.latest_date;

  // active filters as removable chips, and (when nothing matches) how many deals each removal would bring back
  const dmap = new Map(districts.map((d) => [String(d.id), d]));
  const href = (drop: string[], extra: Record<string, string> = {}) => {
    const p = new URLSearchParams(Object.entries({ ...cur, ...extra }).filter(([k]) => !drop.includes(k)));
    return `/transactions?${p.toString()}`;
  };
  type Chip = { label: string; drop: string[]; extra?: Record<string, string> };
  const chips: Chip[] = [];
  for (const id of (cur.district ?? '').split(',').filter((x) => dmap.has(x))) {
    const rest = (cur.district ?? '').split(',').filter((x) => x !== id).join(',');
    chips.push({ label: dname(lang, dmap.get(id)!), drop: rest ? [] : ['district'], extra: rest ? { district: rest } : {} });
  }
  if (cur.cls) chips.push({ label: cur.cls.split(',').map((c) => ({ residential: ar ? 'سكني' : 'Residential', commercial: ar ? 'تجاري' : 'Commercial', agricultural: ar ? 'زراعي' : 'Agricultural' } as Record<string, string>)[c] ?? c).join('، '), drop: ['cls'] });
  if (cur.type) chips.push({ label: cur.type.split(',').join('، '), drop: ['type'] });
  if (cur.min || cur.max) chips.push({ label: `${cur.min ?? '0'}–${cur.max ?? '∞'} ${ar ? 'م²' : 'm²'}`, drop: ['min', 'max'] });
  if (cur.pmin || cur.pmax) chips.push({ label: `${cur.pmin ?? '0'}–${cur.pmax ?? '∞'} ${ar ? 'ر.س/م²' : 'SAR/m²'}`, drop: ['pmin', 'pmax'] });
  if (cur.vmin || cur.vmax) chips.push({ label: `${cur.vmin ?? '0'}–${cur.vmax ?? '∞'} ${ar ? 'مليون ر.س' : 'SAR m'}`, drop: ['vmin', 'vmax'] });
  if (cur.ref) chips.push({ label: `${ar ? 'صك' : 'Deed'} ${cur.ref}…`, drop: ['ref'] });
  chips.push({ label: `${cur.from ?? ''} → ${cur.to ?? (ar ? 'الآن' : 'now')}`, drop: ['to'], extra: { from: '2021-01-01' } });
  const relax = total === 0
    ? await Promise.all(chips.map(async (c) => {
        const p = Object.fromEntries(Object.entries({ ...cur, ...(c.extra ?? {}) }).filter(([k]) => !c.drop.includes(k)));
        return { ...c, n: await qCount(deedQuery(p, 1, 'ref')) };
      }))
    : [];
  const qs = new URLSearchParams(Object.entries({ ...f, from }).filter(([, v]) => v) as [string, string][]).toString();
  const cls = { residential: ar ? 'سكني' : 'Residential', commercial: ar ? 'تجاري' : 'Commercial', agricultural: ar ? 'زراعي' : 'Agricultural', other: ar ? 'أخرى' : 'Other' } as Record<string, string>;
  const L = ar ? { eb: 'سجل الصفقات', h: 'ابحث عن صفقات مشابهة لعقارك', sub: 'صكوك البيع المسجلة في جدة لدى وزارة العدل. اختر الحي والمساحة ونوع العقار، فتظهر لك الصفقات المشابهة التي تستند إليها في المقارنة والتسعير.', d: 'الحي', all: 'كل الأحياء', c: 'التصنيف', min: 'أقل مساحة م²', max: 'أكبر مساحة م²', from: 'من تاريخ', go: 'بحث', csv: 'تصدير CSV', n: 'صفقات مطابقة', med: 'الوسيط ر.س/م²', iqr: 'الربيع الأدنى إلى الأعلى', ref: 'رقم الصك', date: 'التاريخ', area: 'المساحة م²', price: 'السعر ر.س', p: 'ر.س/م²', flag: 'مستبعد من التسعير', cap: 'يعرض أحدث 1,000 صفقة.' }
    : { eb: 'Transactions database', h: 'Comparable finder', sub: 'Ministry of Justice sale deeds for Jeddah. Filter by district and size to build an evidence set.', d: 'District', all: 'All districts', c: 'Class', min: 'Min area m²', max: 'Max area m²', from: 'From date', go: 'Search', csv: 'Export CSV', n: 'Matching deeds', med: 'Median SAR/m²', iqr: '25th to 75th percentile', ref: 'MoJ ref', date: 'Date', area: 'Area m²', price: 'Price SAR', p: 'SAR/m²', flag: 'Excluded from pricing', cap: 'Shows the latest 1,000 deeds.' };
  const scope = picked.length === 1 ? cls[picked[0]] ?? '' : picked.length ? picked.map((c) => cls[c] ?? c).join(' + ') : (ar ? 'كل التصنيفات' : 'all classes');
  const byClass = (v: (x: DeedStats) => React.ReactNode) => parts.filter((x) => x.s.n_valid > 0).map((x) => (
    <Link key={x.c} className="kcls" href={href([], { cls: x.c })} scroll={false}><span>{cls[x.c]}</span><b>{v(x.s)}</b></Link>
  ));
  return (
    <>
      <header><div className="eyebrow">{L.eb}</div><h1>{L.h}</h1><p className="sub">{L.sub}</p></header>
      <FilterBar districts={districts.filter((d) => d.name_ar !== 'أخرى')} init={init} ar={ar} dataEnd={dataEnd} defaultFrom={st.cur_from_date} />
      {droppedType && (
        <div className="card warnbox" role="status">
          <strong>{ar ? `لا يمكن فرز «${droppedType}» في هذه الفترة` : `“${droppedType}” can't be filtered for this period`}</strong>
          <p style={{ margin: '6px 0 0' }}>{ar
            ? 'وزارة العدل لم تعد تذكر نوع العقار (أرض، شقة، فيلا…) في صكوك البيع بعد الربع الثالث من 2023، فلا يوجد مصدر يفصل صفقات الأراضي عن غيرها في هذه الفترة. لذلك نعرض كل صفقات الفترة المطابقة لبقية الفلاتر، بدل أن نعرض صفر. يمكنك تضييقها بالتصنيف (سكني/تجاري) وبالمساحة.'
            : 'The Ministry of Justice stopped stating property type (land, apartment, villa…) in sale deeds after Q3 2023, so no source separates land deals from others in this period. We show every deal matching your other filters instead of zero. Narrow it with class (residential/commercial) and area.'}</p>
          <p style={{ margin: '6px 0 0' }}><Link href={`/transactions?${new URLSearchParams({ ...cur, type: droppedType, from: '2023-01-01', to: '2023-09-30' }).toString()}`}>{ar ? `عرض صفقات «${droppedType}» المسجلة (الربع الأول إلى الثالث 2023) ←` : `See recorded “${droppedType}” deals (Q1–Q3 2023) →`}</Link></p>
        </div>
      )}
      <div className="activef">
        <span className="note">{ar ? 'الفلاتر الحالية:' : 'Active filters:'}</span>
        {chips.map((c) => <Link key={c.label} className="chip" href={href(c.drop, c.extra)} scroll={false} title={ar ? 'إزالة' : 'Remove'}><bdi>{c.label}</bdi><span aria-hidden="true">×</span></Link>)}
        <span className="note">{ar ? `البيانات متاحة حتى ${dataEnd}` : `Data available to ${dataEnd}`}</span>
      </div>
      {total === 0 && (
        <div className="alert empty">
          <b>{ar ? 'لا توجد صفقات تطابق كل هذه الفلاتر معاً.' : 'No deals match all of these filters together.'}</b>
          <span>{ar ? 'هذا ما ستجده إذا أزلت فلتراً واحداً:' : 'Here is what you get by removing one filter:'}</span>
          <div className="relax">{relax.filter((r) => (r.n ?? 0) > 0).map((r) => (
            <Link key={r.label} className="btn ghost" href={href(r.drop, r.extra)} scroll={false}>{ar ? 'بدون' : 'Without'} «<bdi>{r.label}</bdi>»: <b>{n0(r.n)}</b> {ar ? 'صفقة' : 'deals'}</Link>
          ))}</div>
          {cur.from && cur.from > dataEnd && <span>{ar ? `الفترة المختارة تبدأ بعد آخر بيانات متاحة (${dataEnd}).` : `The chosen period starts after the latest data (${dataEnd}).`}</span>}
          {cur.type && <span>{ar ? 'تذكير: نوع العقار مسجّل فقط في صفقات الربع الأول إلى الثالث من 2023.' : 'Reminder: property type is only recorded for Q1–Q3 2023 deals.'}</span>}
        </div>
      )}
      <div className="grid3">
        <div className="card kpi"><span className="l">{L.n}</span><span className="v">{n0(total)}</span>{byClass((x) => n0(x.n))}</div>
        <div className="card kpi"><span className="l">{L.med} · {scope}</span><span className="v">{n0(stats.median)}</span>{byClass((x) => n0(x.median))}</div>
        <div className="card kpi"><span className="l">{L.iqr}</span><span className="v sm"><bdi dir="ltr">{n0(stats.p25)} – {n0(stats.p75)}</bdi></span>{byClass((x) => <bdi dir="ltr">{n0(x.p25)} – {n0(x.p75)}</bdi>)}</div>
      </div>
      {stats.n_valid !== total && <span className="note">{ar ? `الوسيط والنطاق محسوبان من ${n0(stats.n_valid)} صفقة صالحة للتسعير.` : `Median and range use the ${n0(stats.n_valid)} deals valid for pricing.`}</span>}
      <section className="card">
        <p className="note" style={{ margin: 0 }}>{ar ? 'اضغط على أي صفقة لعرض تفاصيلها ومقارنتها بالصفقات المشابهة وموقع الحي.' : 'Tap any deal to see its details, how it compares with similar deals, and where the district is.'}</p>
        <DealsTable key={deedQuery(cur)} rows={rows} total={total} query={deedQuery(cur, 200)} ar={ar} />
        <p className="note">{ar ? 'المصدر: وزارة العدل، صكوك البيع (درجة A). الصفقات متعددة العقارات أو غير المعقولة تظهر رمادية ولا تدخل في الإحصاءات. لا تتضمن الملفات أسماء الملاك.' : 'Source: Ministry of Justice sale deeds (Grade A). Multi-property or implausible deeds are greyed and left out of the statistics. Files carry no owner names.'} <Link href="/data">{ar ? 'مركز البيانات' : 'Data hub'}</Link></p>
      </section>
      <PriceTrend data={trend} ar={ar} missing={st.missing} from={cur.from} to={cur.to} title={(ar ? 'اتجاه سعر المتر: ' : 'Price per m² trend: ') + (chips.length > 1 ? chips.slice(0, -1).map((c) => c.label).join(' · ') : (ar ? 'كل جدة' : 'all Jeddah'))} />
      <div className="mores">
        <More id="t-csv" title={L.csv} hint="CSV">
          <a className="btn ghost" href={`/api/deeds?${qs}`} style={{ alignSelf: 'flex-start' }}>↓ CSV</a><span className="note">{ar ? 'حتى 5,000 صفقة بالفلاتر الحالية' : 'Up to 5,000 deeds with current filters'}</span>
        </More>
        <More id="t-src" title={ar ? 'من أين جاءت هذه الأرقام؟' : 'Where do these figures come from?'} hint={ar ? 'وزارة العدل' : 'Ministry of Justice'}>
          <dl className="srcs">
            <dt>{L.n}</dt><dd><Src k="moj" ar={ar} how={ar ? 'عدد الصكوك المطابقة' : 'count of matching deeds'} />{total > rows.length && <span className="note">{ar ? `الجدول يعرض أحدث ${n0(rows.length)}؛ الإحصاءات تشمل الكل` : `Table shows the latest ${n0(rows.length)}; statistics use all`}</span>}</dd>
            <dt>{L.med}</dt><dd><Src k="calc" ar={ar} how={ar ? 'السعر ÷ المساحة' : 'price ÷ area'} /></dd>
            <dt>{L.iqr}</dt><dd><Src k="calc" ar={ar} /></dd>
            <dt>{ar ? 'اتجاه سعر المتر' : 'Price per m² trend'}</dt><dd><Src k="calc" ar={ar} how={ar ? 'الوسيط والنطاق محسوبان من الصكوك' : 'median and range calculated from deeds'} via={viaNote(st, ar)} /></dd>
          </dl>
        </More>
      </div>
    </>
  );
}
