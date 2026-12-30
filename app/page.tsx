import Link from 'next/link';
import { cityQuarters, dataStatus, districtScores, priceTrend } from '@/lib/db';
import { classMedians, resChange } from '@/lib/classMedians';
import { getLang, dname } from '@/lib/i18n';
import { n0, bn, pct, period, qName, viaNote } from '@/lib/format';
import Src from '@/components/Src';
import QuarterChart from '@/components/QuarterChart';
import JeddahHero from '@/components/JeddahHero';
import MarketCharts, { type Overview } from '@/components/MarketCharts';
import More from '@/components/More';
import QuarterSoFar from '@/components/QuarterSoFar';
import { SO_FAR } from '@/lib/quarterSoFar';
import Icon from '@/components/Icon';
import SearchField from '@/components/SearchField';
import { q } from '@/lib/db';

export const revalidate = 3600;

export default async function Dashboard() {
  const lang = await getLang(); const ar = lang === 'ar';
  const [qs, ds, ov, st] = await Promise.all([cityQuarters(), districtScores(), q<Overview>('rpc/market_overview').catch(() => null), dataStatus()]);
  // homes and commercial property are priced apart: by district for the period, and city-wide by quarter
  const [cm, resQ, comQ] = await Promise.all([classMedians(st.cur_quarters, st.prev_quarters), priceTrend({ cls: 'residential' }), priceTrend({ cls: 'commercial' })]);
  // Every period below comes from the data itself: the latest 4 quarters loaded vs the 4 before them.
  const P = period(st.cur_from, st.cur_to, ar), PP = period(st.prev_from, st.prev_to, ar);
  const sum = (qq: string[]) => {
    const rs = qs.filter((r) => qq.includes(r.quarter));
    return { n: rs.length, deals: rs.reduce((s, r) => s + r.deals, 0), value: rs.reduce((s, r) => s + r.value_sar, 0), inst: rs.reduce((s, r) => s + r.inst_deals, 0), instV: rs.reduce((s, r) => s + (r.inst_value_sar ?? 0), 0) };
  };
  const cur = sum(st.cur_quarters), prev = sum(st.prev_quarters);
  // per-quarter rates, so a missing quarter in either period does not distort the change
  const rate = (a: number, an: number, b: number, bn_: number) => (an && bn_ ? (a / an) / (b / bn_) - 1 : null);
  const movers = ds.flatMap((d) => { const c = cm[d.id]; return c?.res && c.res_prev && c.res_n >= 40 ? [{ id: d.id, name: dname(lang, d), med_prev: c.res_prev, med_cur: c.res, deals_cur: c.res_n }] : []; });
  const years = new Map<string, { deals: number; value: number; inst: number; instV: number; quarters: number }>();
  for (const r of qs) {
    const y = r.quarter.slice(0, 4); const a = years.get(y) ?? { deals: 0, value: 0, inst: 0, instV: 0, quarters: 0 };
    a.deals += r.deals; a.value += r.value_sar; a.inst += r.inst_deals; a.instV += r.inst_value_sar ?? 0; a.quarters++; years.set(y, a);
  }
  const last = qs.at(-1)!; const lastYoY = qs.find((r) => r.quarter === `${+last.quarter.slice(0, 4) - 1}${last.quarter.slice(4)}`);
  const resNow = resQ.find((r) => r.quarter === last.quarter), resYoY = lastYoY && resQ.find((r) => r.quarter === lastYoY.quarter), comNow = comQ.find((r) => r.quarter === last.quarter);
  const missing = st.missing;
  const via = viaNote(st, ar);
  const ksald = st.sources.find((s) => s.id === 'moj_sales_ksald' && s.from);
  const qnote = (qq: string[]) => (qq.length < 4 ? (ar ? ` (${qq.length} أرباع متاحة)` : ` (${qq.length} quarters available)`) : '');
  const L = ar ? {
    eb: 'نظرة عامة', h: 'سوق العقار في جدة', sub: `جميع صفقات البيع المسجلة في مدينة جدة وفق بيانات وزارة العدل. آخر تحديث: ${st.latest_date}.`,
    k1: `صفقات البيع، ${P}`, k2: `قيمة الصفقات، ${P}`, k3: `سعر المتر السكني (الوسيط)، ${qName(last.quarter, true)}`, k4: `صفقات ≥ 10 ملايين، ${P}`,
    vsq: `للربع مقارنة بـ ${PP}`, chart: 'قيمة الصفقات الفصلية، مليار ريال', inst: 'الصفقات بحجم مؤسسي (≥ 10 ملايين)', year: 'السنة', deals: 'الصفقات', val: 'القيمة، مليار', top: `أكبر الأحياء حسب قيمة الصفقات، ${P}`, dist: 'الحي', chg: `مقابل ${PP}`, open: 'عرض على الخريطة',
    foot: `آخر 12 شهراً متاحة (${P})${qnote(st.cur_quarters)} مقابل الـ12 شهراً السابقة (${PP})${qnote(st.prev_quarters)}. تتحدث الفترات تلقائياً مع كل ربع جديد. الوسيط السكني يجمع الأراضي والمباني السكنية، والتجاري محسوب وحده. الشرطة تعني أقل من 5 صفقات.`,
  } : {
    eb: 'Executive dashboard', h: 'Jeddah market overview', sub: `Every registered sale in Jeddah city, from Ministry of Justice deed data. Latest data: ${st.latest_date}.`,
    k1: `Registered sales, ${P}`, k2: `Deal value, ${P}`, k3: `Residential median SAR/m², ${qName(last.quarter, false)}`, k4: `Deals ≥ SAR 10m, ${P}`,
    vsq: `per quarter vs ${PP}`, chart: 'Quarterly deal value, SAR bn', inst: 'Institutional-size deals (≥ SAR 10m)', year: 'Year', deals: 'Deals', val: 'SAR bn', top: `Top districts by deal value, ${P}`, dist: 'District', chg: `vs ${PP}`, open: 'Open on map',
    foot: `Latest 12 months available (${P})${qnote(st.cur_quarters)} against the 12 months before (${PP})${qnote(st.prev_quarters)}. Periods move forward automatically with each new quarter. The residential median mixes land and built homes; commercial is worked out on its own. A dash means fewer than 5 deals.`,
  };
  const alert = [
    missing.length ? (ar ? `ربع غير متاح: ${missing.map((m) => qName(m, true)).join('، ')}. الملف المنشور كان مكرراً من ربع سابق فرفضه نظام الإدخال تلقائياً، لذلك تُقارن الفترات بمعدل الصفقات للربع.` : `Quarter not available: ${missing.map((m) => qName(m, false)).join(', ')}. The published file repeated an earlier quarter, so the importer rejected it; periods are compared per quarter.`) : '',
    ksald ? (ar ? `صفقات ${ksald.from} إلى ${ksald.to} من نسخة برخصة مفتوحة لبيانات بوابة وزارة العدل (درجة B) لأن النسخة المعتادة لم تُحدَّث بعد؛ الشهر الأخير قد يكون أولياً.` : `Deals from ${ksald.from} to ${ksald.to} come from an open-licence copy of the Ministry's portal data (grade B), because our usual mirror has not been updated yet; the last month may be preliminary.`) : '',
  ].filter(Boolean).join(' ');
  // everyday tasks first; the other tools sit in a dropdown right below
  const T = (a: string, e: string) => (ar ? a : e);
  const go: [string, string, string, string][] = [
    ['/map', 'map', T('الخريطة', 'Map'), T('أسعار كل حي على خريطة جدة', 'Prices of every district')],
    ['/offers', 'offers', T('العروض', 'Offers'), T('أرض أو شقة أو فيلا للبيع', 'Land, flats and villas for sale')],
    ['/transactions', 'deals', T('الصفقات', 'Deals'), T('بكم بيع عقار مشابه؟', 'What did a similar one sell for?')],
    ['/analyst?q=two', 'ask', T('قارن بين الأحياء', 'Compare districts'), T('السعر والنشاط جنباً إلى جنب', 'Price and activity side by side')],
  ];
  const tools: [string, string, string, string, string][] = [
    ['/map?tool=plot', 'plot', T('فحص قطعة أرض', 'Plot check'), T('كم طابقاً يُسمح به؟ مع قياس الأرض على الصورة', 'How many floors are allowed, with measuring on the image'), 'P02'],
    ['/opportunities', 'star', T('الفرص الاستثمارية', 'Opportunities'), T('الأحياء القوية بنقاط من 10', 'Strong districts, points out of 10'), 'P04'],
    ['/feasibility', 'calc', T('دراسة الجدوى', 'Feasibility'), T('هل يربح المشروع؟ العائد والتكلفة', 'Does the project pay? Return and cost'), 'P04'],
    ['/analyst', 'ask', T('اسأل المحلل', 'Analyst'), T('الصفقات مقابل العروض، وتاريخ كل حي', 'Deals against offers, and district history'), 'P04'],
    ['/research', 'book', T('أبحاث السوق', 'Market research'), T('أرقام JLL وCBRE وغيرهما مع الروابط', 'Figures from JLL, CBRE and others, with links'), 'NEW'],
    ['/workspace', 'team', T('مساحة عمل الفريق', 'Workspace'), T('الفرص المحفوظة ومراحلها', 'Saved opportunities and their stages'), 'P05'],
    ['/data', 'data', T('مصادر البيانات', 'Data hub'), T('من أين جاء كل رقم ومدى موثوقيته', 'Where every figure comes from'), 'P02'],
  ];
  const chg = (v: number | null, txt: string) => <span className={`d ${(v ?? 0) < 0 ? 'neg' : ''}`}><bdi dir="ltr">{pct(v)}</bdi> {txt}</span>;
  return (
    <>
      <header className="hello">
        <h1>{L.h}</h1>
        <p className="sub">{L.sub}</p>
      </header>
      <SearchField label={T('ابحث عن حي أو صفحة', 'Search a district or a page')} />
      <nav className="tiles" aria-label={T('اختصارات', 'Shortcuts')}>
        {go.map(([href, ic, l, d]) => <Link key={href} href={href} className="tile"><span className="ti"><Icon n={ic} size={24} /></span><b>{l}</b><span>{d}</span></Link>)}
      </nav>
      <div className="mores">
        <More id="h-tools" title={T('أدوات أخرى', 'More tools')} hint={T('فحص قطعة، جدوى، فرص…', 'Plot check, feasibility…')}>
          <div className="lrows">{tools.map(([href, ic, l, d]) => <Link key={href} href={href} className="lrow"><span className="ti"><Icon n={ic} size={20} /></span><span className="lt"><b>{l}</b><small>{d}</small></span><i className="chev" aria-hidden="true" /></Link>)}</div>
        </More>
      </div>

      <h2 className="sech">{T('السوق الآن', 'The market now')}</h2>
      <div className="grid4">
        <div className="card kpi"><span className="l">{L.k1}</span><span className="v">{n0(cur.deals)}</span>{chg(rate(cur.deals, cur.n, prev.deals, prev.n), L.vsq)}</div>
        <div className="card kpi"><span className="l">{L.k2}</span><span className="v">{ar ? <>{bn(cur.value)} <small>مليار ر.س</small></> : `SAR ${bn(cur.value)}bn`}</span>{chg(rate(cur.value, cur.n, prev.value, prev.n), L.vsq)}</div>
        <div className="card kpi"><span className="l">{L.k3}</span><span className="v">{n0(resNow?.median)} <small>{T('ر.س/م²', 'SAR/m²')}</small></span>{resNow && resYoY ? chg(resNow.median / resYoY.median - 1, `${ar ? 'مقارنة بـ' : 'vs'} ${qName(resYoY.quarter, ar)}`) : <span className="d" />}<span className="d plain">{T('التجاري', 'Commercial')} {n0(comNow?.median)} {T('ر.س/م²', 'SAR/m²')}</span></div>
        <div className="card kpi"><span className="l">{L.k4}</span><span className="v">{n0(cur.inst)}</span><span className="d plain">{T('بقيمة', 'worth')} {ar ? `${bn(cur.instV)} مليار ر.س` : `SAR ${bn(cur.instV)}bn`}</span></div>
      </div>
      {alert && <div className="alert" role="note">{alert} <Link href="/data">{ar ? 'التفاصيل' : 'Details'}</Link></div>}

      <h2 className="sech">{T('التفاصيل', 'Details')}</h2>
      <div className="mores">
        {/* gone by itself once the deeds of that quarter are loaded */}
        {last.quarter < SO_FAR.quarter && <More id="h-sofar" title={T('الربع الرابع 2026 حتى 29 نوفمبر (غير مكتمل)', 'Q4 2026 up to 29 November (incomplete)')} hint={T('متوسطات من تقرير وزارة العدل', 'Averages from the Ministry\u2019s report')}><QuarterSoFar ar={ar} /></More>}
        <More id="h-quarters" title={ar ? 'الأداء الفصلي' : 'Quarterly performance'} hint={T('القيمة والعدد والوسيط', 'Value, count and median')}><QuarterChart data={qs} missing={missing} label={L.chart} /><Src k="moj" ar={ar} via={via} /></More>
        <More id="h-top" title={L.top} hint={ds[0] ? `${T('الأول', 'First')}: ${dname(lang, ds[0])}` : ''}>
          <Link href="/map">{L.open}</Link>
          <div className="scroll"><table className="t"><thead><tr><th>{L.dist}</th><th className="num">{L.deals}</th><th className="num">{L.val}</th><th className="num">{T('السكني ر.س/م²', 'Homes SAR/m²')}</th><th className="num">{T('التجاري ر.س/م²', 'Commercial SAR/m²')}</th><th className="num">{T(`تغير السكني ${L.chg}`, `Homes ${L.chg}`)}</th></tr></thead>
            <tbody>{ds.slice(0, 12).map((d) => <tr key={d.id}><td><span className="dcell"><Link href={`/map?d=${d.id}`} className="mapico" title={L.open} aria-label={L.open}>◎</Link><Link href={`/transactions?district=${d.id}`}>{dname(lang, d)}</Link></span></td><td className="num">{n0(d.deals_cur)}</td><td className="num">{(d.val_cur / 1e9).toFixed(2)}</td><td className="num">{n0(cm[d.id]?.res)}</td><td className="num">{n0(cm[d.id]?.com)}</td>{(() => { const g = resChange(cm[d.id]); return <td className={`num ${g == null ? '' : g >= 0 ? 'pos' : 'neg'}`}><bdi dir="ltr">{pct(g)}</bdi></td>; })()}</tr>)}</tbody></table></div>
          <p className="note">{L.foot}</p>
          <Src k="calc" ar={ar} how={ar ? 'الصفقات والقيمة من الصكوك، والوسيط والتغير محسوبان' : 'deals and value from deeds; median and change calculated'} via={via} />
        </More>
        <More id="h-inst" title={L.inst} hint={T('حسب السنة', 'By year')}>
          <table className="t"><thead><tr><th>{L.year}</th><th className="num">{L.deals}</th><th className="num">{L.val}</th></tr></thead>
            <tbody>{[...years.entries()].map(([y, a]) => <tr key={y}><td>{y}{a.quarters < 4 ? ` (${a.quarters}${ar ? ' أرباع' : 'Q'})` : ''}</td><td className="num">{n0(a.inst)}</td><td className="num">{bn(a.instV)}</td></tr>)}</tbody></table>
          <Src k="moj" ar={ar} />
        </More>
        {ov && <MarketCharts o={ov} movers={movers} ar={ar} cur={P} prev={PP} via={via} />}
      </div>

      <div className="mores">
        <More id="h-photo" title={T('جدة من الأعلى', 'Jeddah from above')} hint={T('صورة ثلاثية الأبعاد', '3D view')}>
          <JeddahHero ar={ar} eyebrow={L.eb} title={L.h} sub={L.sub} stats={[
            { l: ar ? 'صكوك بيع في القاعدة' : 'Sale deeds in the database', v: n0(qs.reduce((s, r) => s + r.deals, 0)) },
            { l: ar ? `صفقات ${P}` : `Deals, ${P}`, v: n0(cur.deals) },
            { l: L.k3, v: n0(resNow?.median) },
          ]} note={<Src k="moj" ar={ar} via={via} />} />
        </More>
        <More id="h-src" title={T('من أين جاءت هذه الأرقام؟', 'Where do these figures come from?')} hint={T('وزارة العدل', 'Ministry of Justice')}>
          <dl className="srcs">
            <dt>{L.k1}</dt><dd><Src k="moj" ar={ar} how={ar ? 'عدد الصكوك' : 'count of deeds'} /></dd>
            <dt>{L.k2}</dt><dd><Src k="moj" ar={ar} how={ar ? 'مجموع أسعار الصكوك' : 'sum of deed prices'} /></dd>
            <dt>{L.k3}</dt><dd><Src k="calc" ar={ar} how={ar ? 'الوسيط = السعر ÷ المساحة' : 'median of price ÷ area'} /></dd>
            <dt>{L.k4}</dt><dd><Src k="moj" ar={ar} how={ar ? 'صكوك بقيمة 10 ملايين فأكثر' : 'deeds of SAR 10m+'} /></dd>
          </dl>
        </More>
        <More id="h-help" title={T('كيف أستخدم المنصة؟', 'How do I use the platform?')}>
          <ol className="help">
            <li>{T('لمعرفة سعر حي: افتح الخريطة واضغط على الحي.', 'To see a district\u2019s price: open the map and tap the district.')}</li>
            <li>{T('لتقييم عرض: افتح العروض، ثم قارن سعر المتر بوسيط الحي بجانب كل عرض.', 'To judge an offer: open Offers and compare its SAR/m² with the district median next to it.')}</li>
            <li>{T('لتأكيد السعر: افتح الصفقات واختر الحي والمساحة لترى ما بيع فعلاً.', 'To confirm a price: open Deals, choose the district and size, and see what really sold.')}</li>
            <li>{T('في أي صفحة، اضغط على السهم لفتح تفاصيل أكثر. تبقى القوائم كما تركتها.', 'On any page, tap an arrow to open more detail. Lists stay the way you left them.')}</li>
          </ol>
          <p className="note">{T('مراحل خارطة الطريق', 'Roadmap phases')}: {T('الرئيسية', 'Home')} P03 · {T('الخريطة', 'Map')} P02 · {T('العروض', 'Offers')} NEW · {T('الصفقات', 'Deals')} P03 · {tools.slice(1).map((x) => `${x[2]} ${x[4]}`).join(' · ')}</p>
        </More>
      </div>
    </>
  );
}
