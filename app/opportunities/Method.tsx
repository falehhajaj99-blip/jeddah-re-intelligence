import More from '@/components/More';
import Src from '@/components/Src';
import type { DistrictScore, RankAt } from '@/lib/db';
import { qName } from '@/lib/format';
import { WAYS, rankRanges } from '@/lib/score';

const OECD = 'https://www.oecd.org/en/publications/handbook-on-constructing-composite-indicators-methodology-and-user-guide_9789264043466-en.html';
const RBA = 'https://www.rba.gov.au/publications/rdp/2006/2006-04/stratification.html';

/** How the ranking is made and why the first district is first. Every name and figure below is worked out from the data. */
export default function Method({ data, past, latest, ar, cur, prev }: { data: DistrictScore[]; past: RankAt[][]; latest: string; ar: boolean; cur: string; prev: string }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const name = (d: DistrictScore) => (ar ? d.name_ar : d.name_en ?? d.name_ar);
  const list = data.filter((d) => d.ranked && d.score != null).sort((a, b) => b.score! - a.score!);
  const [a, b] = list;
  if (!a || !b) return null;
  const range = rankRanges(list);
  const rankNow = (d: DistrictScore) => 1 + list.filter((x) => x.score! > d.score!).length;
  const label: [keyof Pick<DistrictScore, 'p_mom' | 'p_liq' | 'p_act' | 'p_inc' | 'p_loc'>, string][] = [
    ['p_liq', T('عدد الصفقات', 'number of deals')], ['p_act', T('نمو الصفقات', 'growth in deals')], ['p_mom', T('تغير السعر', 'price change')], ['p_inc', T('عائد الإيجار', 'rental yield')], ['p_loc', T('الموقع', 'location')]];
  const said = label.filter(([k]) => a[k] != null).sort((x, y) => a[y[0]]! - a[x[0]]!).map(([k, l]) => `${l} ${a[k]}`);
  // rank at the end of each of the last quarters, oldest first; a gap when the district lacked enough deals then
  const hist = past.filter((p) => p.length).map((p) => ({ q: p[0].upto, r: new Map(p.map((x) => [x.id, x.rank])) })).reverse();
  const worst = (d: DistrictScore) => Math.max(rankNow(d), ...hist.map((h) => h.r.get(d.id) ?? 999));
  const steady = hist.length ? list.filter((d) => worst(d) <= 5 && range.get(d.id)!.hi <= 10) : [];
  const join = (x: string[]) => x.join(ar ? ' و' : ' and ');
  const ra = range.get(a.id)!;
  const facts: [string, string, string][] = [
    [T('تغير السعر', 'Price change'), T('سعر المتر لنفس النوع وفئة المساحة، هذه السنة مقابل السابقة', 'Price per m² for the same type and size band, this year against last'), T('صكوك وزارة العدل', 'Ministry of Justice deeds')],
    [T('السيولة', 'Liquidity'), T('عدد الصفقات في الربع', 'Deals per quarter'), T('صكوك وزارة العدل', 'Ministry of Justice deeds')],
    [T('نمو النشاط', 'Activity'), T('تغير عدد الصفقات عن السنة السابقة', 'Change in the number of deals from last year'), T('صكوك وزارة العدل', 'Ministry of Justice deeds')],
    [T('عائد الإيجار', 'Rental yield'), T('إيجار متر الشقة سنوياً ÷ سعر بيعه', 'Yearly apartment rent per m² ÷ sale price'), T('الهيئة العامة للعقار ووزارة العدل', 'Real Estate General Authority and deeds')],
    [T('الموقع', 'Location'), T('القرب من البحر والطريق السريع والمستشفى والمول', 'Distance to the sea, a motorway, a hospital and a mall'), T('خرائط Overture المفتوحة', 'Overture open maps')],
  ];
  const log: [string, string][] = [
    [T('الإصدار 3، 28 ديسمبر 2026', 'Version 3, 28 December 2026'), T('فُصل البيع الجماعي بسعر واحد، وصار السعر يقارن المتشابه فقط، واشتُرطت 50 صفقة في كل سنة، ولم يعد العامل الناقص يرفع الدرجة. الصفقات نفسها لم تتغير؛ تغيرت القواعد لأن القديمة كانت ترفع الياقوت بسبب بيع واحد كبير.', 'Bulk sales at one price are separated, prices compare like with like, 50 deals are needed in each year, and a missing factor no longer lifts a score. The deals did not change; the rules did, because the old ones lifted Al Yaqout on one large sale.')],
    [T('الإصدار 2، 24 ديسمبر 2026', 'Version 2, 24 December 2026'), T('أُضيف عائد الإيجار والموقع إلى العوامل الثلاثة.', 'Rental yield and location were added to the three factors.')],
    [T('الإصدار 1', 'Version 1'), T('ثلاثة عوامل فقط: السعر والسيولة والنشاط.', 'Three factors only: price, liquidity and activity.')],
  ];
  return (
    <section className="card" style={{ gap: 14 }}>
      <h2>{T('كيف نرتّب الأحياء؟', 'How are districts ranked?')}</h2>
      <p style={{ margin: 0, lineHeight: 1.7 }}>{T('بيانات الصفقات والإيجارات رسمية، أما المعادلة فمن وضع المنصة. لم نجد جهة رسمية تصدر ترتيباً لجاذبية أحياء جدة، لذلك نوضح هنا كل قاعدة وسببها.', 'Deals and rents are official data; the formula is the platform’s own. We found no official ranking of Jeddah districts, so every rule and its reason is set out here.')}</p>
      <ol className="help">
        <li>{T(`نأخذ أعلى 60 حياً في قيمة الصفقات خلال ${cur}، ونقارنها بـ ${prev}.`, `Take the 60 districts with the highest deal value in ${cur} and compare them with ${prev}.`)}</li>
        <li>{T(`نستبعد البيع الجماعي بسعر واحد، والحي الذي تقل صفقاته المقارنة عن 50 في أي سنة. يبقى ${list.length} حياً.`, `Leave out bulk sales at one price, and districts with fewer than 50 comparable deals in either year. ${list.length} districts remain.`)}</li>
        <li>{T('نرتب الأحياء في 5 عوامل، ويأخذ كل حي من 0 إلى 100 في كل عامل: 100 للأعلى و0 للأدنى.', 'Rank the districts on 5 factors. Each gets 0 to 100 per factor: 100 for the highest, 0 for the lowest.')}</li>
        <li>{T('الدرجة هي متوسط العوامل الخمسة بأوزان متساوية.', 'The score is the average of the five factors, equally weighted.')}</li>
      </ol>
      <div className="alert" role="note" style={{ background: 'var(--teal-l)', color: 'var(--ink)', lineHeight: 1.7 }}>
        <b>{T(`لماذا ${name(a)} أولاً؟`, `Why is ${name(a)} first?`)}</b>{' '}
        {T(`درجاته: ${said.join('، ')}. المتوسط ${a.score}، مقابل ${b.score} لحي ${name(b)}. وعند تغيير الأوزان بـ${WAYS.length} طريقة بقي ترتيبه بين ${ra.lo} و${ra.hi}.`, `It scores ${said.join(', ')}. The average is ${a.score}, against ${b.score} for ${name(b)}. Over ${WAYS.length} ways to set the weights its rank stays between ${ra.lo} and ${ra.hi}.`)}
        {steady.length > 0 && <>{' '}<b>{T('الأكثر ثباتاً:', 'Steadiest:')}</b> {T(`${join(steady.map(name))}، ضمن أعلى 5 في آخر ${hist.length + 1} أرباع.`, `${join(steady.map(name))}, in the top 5 in each of the last ${hist.length + 1} quarters.`)}</>}
      </div>
      <div>
        <More id="o-factors" title={T('العوامل الخمسة ومصادرها', 'The five factors and their sources')}>
          <div className="scroll"><table className="t"><thead><tr><th>{T('العامل', 'Factor')}</th><th>{T('ماذا يقيس', 'What it measures')}</th><th>{T('المصدر', 'Source')}</th></tr></thead>
            <tbody>{facts.map((f) => <tr key={f[0]}><td><b>{f[0]}</b></td><td>{f[1]}</td><td>{f[2]}</td></tr>)}</tbody></table></div>
          <Src k="score" ar={ar} how={T('مع الإيجارات من الهيئة العامة للعقار والمسافات من Overture Maps', 'with rents from the Real Estate General Authority and distances from Overture Maps')} />
        </More>
        {hist.length > 0 && <More id="o-steady" title={T('هل الترتيب ثابت؟', 'Is the ranking steady?')} hint={T(`آخر ${hist.length + 1} أرباع`, `Last ${hist.length + 1} quarters`)}>
          <p className="note" style={{ margin: 0 }}>{T('ترتيب أعلى 10 أحياء اليوم لو طُبقت القواعد نفسها في نهاية كل ربع سابق. الإيجار والموقع بقيمتهما الحالية. «المدى» أفضل وأضعف ترتيب عند حذف كل عامل أو مضاعفة وزنه. كلما ضاق المدى زادت الثقة في الترتيب.', 'Where today’s top 10 would have ranked at the end of each earlier quarter under the same rules, with rents and location as they are now. “Range” is the best and worst rank when each factor is dropped or doubled. The narrower it is, the more the rank can be trusted.')}</p>
          <div className="scroll"><table className="t"><thead><tr><th>{T('الحي', 'District')}</th>{hist.map((h) => <th key={h.q} className="num">{qName(h.q, ar)}</th>)}<th className="num">{qName(latest, ar)}</th><th className="num">{T('المدى', 'Range')}</th></tr></thead>
            <tbody>{list.slice(0, 10).map((d) => { const r = range.get(d.id)!; return <tr key={d.id}><td>{name(d)}</td>{hist.map((h) => <td key={h.q} className="num">{h.r.get(d.id) ?? '–'}</td>)}<td className="num"><b>{rankNow(d)}</b></td><td className="num"><bdi dir="ltr">{r.lo === r.hi ? r.lo : `${r.lo}–${r.hi}`}</bdi></td></tr>; })}</tbody></table></div>
        </More>}
        <More id="o-refs" title={T('المرجع المنهجي', 'Method references')}>
          <ul className="help">
            <li><a href={OECD} target="_blank" rel="noreferrer">{T('دليل بناء المؤشرات المركبة، OECD والمفوضية الأوروبية (2008)', 'Handbook on Constructing Composite Indicators, OECD and European Commission (2008)')}</a>: {T('مرجع خطوات بناء المؤشر: توحيد العوامل، والأوزان، ومعالجة البيانات الناقصة، واختبار ثبات الترتيب.', 'the steps of building an index: putting factors on one scale, weights, missing data, and testing how steady the ranking is.')}</li>
            <li><a href={RBA} target="_blank" rel="noreferrer">{T('دراسة البنك المركزي الأسترالي عن قياس أسعار المساكن (2006)', 'Reserve Bank of Australia paper on measuring housing prices (2006)')}</a>: {T('مرجع مقارنة الأسعار داخل مجموعات متشابهة بدل وسيط واحد للكل.', 'comparing prices within similar groups instead of one median for everything.')}</li>
            <li>{T('من تقديرنا وليست من مرجع: اختيار العوامل الخمسة، وتساوي الأوزان، وحد الـ50 صفقة، وحد البيع الجماعي (20 صفقة فأكثر بسعر واحد تبلغ خُمس صفقات الحي)، وسقف 50 للعامل الناقص.', 'Our own judgement, not from a reference: the choice of the five factors, equal weights, the 50-deal minimum, the bulk-sale limit (20 or more deals at one price making up a fifth of the district), and the cap of 50 for a missing factor.')}</li>
          </ul>
        </More>
        <More id="o-limits" title={T('ما الذي لا تقوله الدرجة؟', 'What does the score not say?')}>
          <p style={{ margin: 0, lineHeight: 1.7 }}>{T('هي ترتيب أولي لنشاط السوق بين الأحياء، وليست تقييماً ولا توصية شراء ولا توقعاً للأسعار. لا تشمل نظام البناء ولا المعروض الجديد ولا سعر أرض بعينها. قبل أي قرار افحص الأرض نفسها والصفقات المجاورة ودراسة الجدوى.', 'It is a first ranking of market activity between districts, not a valuation, a recommendation to buy or a price forecast. It leaves out building rules, new supply and the price of any single plot. Before deciding, check the plot itself, nearby deals and the feasibility study.')}</p>
        </More>
        <More id="o-log" title={T('سجل تغييرات الطريقة', 'Method change log')} hint={T('الإصدار 3', 'Version 3')}>
          <dl className="srcs">{log.map(([v, t]) => <div key={v}><dt>{v}</dt><dd className="note">{t}</dd></div>)}</dl>
        </More>
      </div>
    </section>
  );
}
