'use client';
import { ASKING_DATE, askingRent } from '@/lib/askingRents';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { DistrictScore, FactsAt } from '@/lib/db';
import More from '@/components/More';
import Src from '@/components/Src';
import { qName } from '@/lib/format';
import { TESTS, figure, groupOf, pointsOf, totalOf, type Group, type Test } from '@/lib/score';

const OECD = 'https://www.oecd.org/en/publications/handbook-on-constructing-composite-indicators-methodology-and-user-guide_9789264043466-en.html';
const RBA = 'https://www.rba.gov.au/publications/rdp/2006/2006-04/stratification.html';
const GROUPS: Group[] = ['strong', 'good', 'mid', 'weak'];

export default function OppClient({ data, past, latest, ar, initial, cur: P, prev: PP }: { data: DistrictScore[]; past: FactsAt[][]; latest: string; ar: boolean; initial?: number; cur: string; prev: string }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [on, setOn] = useState<Test[]>([...TESTS]);
  const max = on.length * 2;
  const name = (d: DistrictScore) => (ar ? d.name_ar : d.name_en ?? d.name_ar);
  const num = (x: number | null | undefined) => (x == null ? '–' : Math.round(x).toLocaleString('en-US'));
  const sign = (x: number) => `${x > 0 ? '+' : ''}${x}%`;
  const km = (x: number | null) => (x == null ? '–' : `${x.toFixed(1)} ${T('كم', 'km')}`);
  const sea = (d: DistrictScore) => (d.sea_near_km == null ? T(`البحر ${km(d.sea_km)}`, `Sea ${km(d.sea_km)}`)
    : d.sea_near_km < 0.05 ? T(`الحي على البحر، ووسطه يبعد عنه ${km(d.sea_km)}`, `The district is on the sea, its middle ${km(d.sea_km)} away`)
    : T(`البحر ${km(d.sea_near_km)} من أقرب طرف للحي و${km(d.sea_km)} من وسطه`, `Sea ${km(d.sea_near_km)} from the nearest edge and ${km(d.sea_km)} from the middle`));
  const list = useMemo(() => data.filter((d) => d.ranked).map((d) => ({ d, p: totalOf(d, on) })).sort((a, b) => b.p - a.p || b.d.deals_adj - a.d.deals_adj), [data, on]);
  const none = data.filter((d) => !d.ranked);
  const blank = none.find((d) => d.id === initial);

  // question, short label, what gives 2 / 1 / 0 points
  const Q: Record<Test, { q: string; l: string; two: string; one: string; zero: string; src: string }> = {
    price: { q: T('هل السعر يرتفع؟', 'Is the price rising?'), l: T('السعر', 'Price'), two: T('ارتفع 5% فأكثر', 'Up 5% or more'), one: T('مستقر بين −5% و+5%', 'Steady, −5% to +5%'), zero: T('نزل 5% فأكثر', 'Down 5% or more'), src: T('وزارة العدل', 'Ministry of Justice') },
    deals: { q: T('هل البيع سهل؟', 'Is it easy to sell?'), l: T('البيع', 'Sales'), two: T('30 صفقة فأكثر في الشهر', '30 or more deals a month'), one: T('من 15 إلى 29', '15 to 29'), zero: T('أقل من 15', 'Fewer than 15'), src: T('وزارة العدل', 'Ministry of Justice') },
    demand: { q: T('هل الطلب يزيد؟', 'Is demand growing?'), l: T('الطلب', 'Demand'), two: T('الصفقات زادت 10% فأكثر', 'Deals up 10% or more'), one: T('قريبة من السنة الماضية', 'Close to last year'), zero: T('نقصت 10% فأكثر', 'Down 10% or more'), src: T('وزارة العدل', 'Ministry of Justice') },
    rent: { q: T('هل الإيجار مجزٍ؟', 'Does the rent pay?'), l: T('الإيجار', 'Rent'), two: T('عائد الشقة 6% فأكثر', 'Apartment yield 6% or more'), one: T('من 5% إلى أقل من 6%', '5% to under 6%'), zero: T('أقل من 5%', 'Under 5%'), src: T('الهيئة العامة للعقار', 'Real Estate General Authority') },
    place: { q: T('هل الموقع مخدوم؟', 'Is it well placed?'), l: T('الموقع', 'Place'), two: T('قريب من 3 أو 4 خدمات*', 'Near 3 or 4 of the four*'), one: T('قريب من خدمتين', 'Near 2'), zero: T('خدمة واحدة أو لا شيء', 'Near 1 or none'), src: T('خرائط Overture، والبحر على أطلس أمانة جدة 1445هـ', 'Overture maps; sea checked on the Jeddah Atlas 1445H') },
  };
  const val = (d: DistrictScore, t: Test) => { const v = figure(d, t); return v == null ? T('لا بيانات', 'No data') : t === 'price' || t === 'demand' ? sign(v) : t === 'rent' ? `${v}%` : t === 'place' ? T(`${v} من 4`, `${v} of 4`) : T(`${v} شهرياً`, `${v}/month`); };
  const GN: Record<Group, string> = { strong: T('قوي', 'Strong'), good: T('جيد', 'Good'), mid: T('متوسط', 'Medium'), weak: T('ضعيف', 'Weak') };
  const from = (g: Group) => Math.ceil(max * { strong: 0.8, good: 0.6, mid: 0.4, weak: 0 }[g]);
  const to = (g: Group) => (g === 'strong' ? max : from(GROUPS[GROUPS.indexOf(g) - 1]) - 1);

  const bulk = (d: DistrictScore) => T(`${num(d.bulk_n)} صفقة بسعر واحد (${num(d.bulk_rate)} ر.س للمتر) لم تُحسب، لأنها بيع جماعي وليست طلباً على الحي كله`, `${num(d.bulk_n)} deals at one price (SAR ${num(d.bulk_rate)} per m²) are not counted: a bulk sale, not demand across the district`);
  const per = (a: string | null, b: string | null) => [a, b].map((x) => (x ? T(`ر${x[6]} ${x.slice(0, 4)}`, `Q${x[6]} ${x.slice(0, 4)}`) : '')).join(' – ');
  const day = new Date(`${ASKING_DATE}T12:00:00Z`).toLocaleDateString(ar ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  // asking rents sit beside the official average and never change the points
  const asked = (id: number) => {
    const a = askingRent(id);
    return a && <p className="note"><b>{T('المطلوب في الإعلانات:', 'Asked in ads:')}</b> {T(`الوسيط ${num(a.med)} ر.س سنوياً، ونصف الإعلانات بين ${num(a.q1)} و${num(a.q3)}. من ${num(a.n)} إعلان شقة غير مؤثثة في عقار، ${day}. أسعار مطلوبة وليست عقوداً، ولا تدخل في النقاط.`, `median SAR ${num(a.med)} a year, half of the ads between ${num(a.q1)} and ${num(a.q3)}. From ${num(a.n)} unfurnished apartment ads on Aqar, ${day}. Asking prices, not contracts, and not used in the points.`)}</p>;
  };
  const why = (d: DistrictScore) => (d.name_ar === 'خارج حدود الاحياء' ? T('تصنيف في ملفات الوزارة، وليس حياً', 'A label in the Ministry files, not a district')
    : Math.min(d.priced_cur, d.priced_prev) < 50 ? T(`صفقاته ${num(d.priced_cur)} هذه السنة و${num(d.priced_prev)} قبلها، ونحتاج 50 في كل سنة`, `${num(d.priced_cur)} deals this year and ${num(d.priced_prev)} before; 50 needed in each`)
    : T('لا توجد صفقات متشابهة كافية بين السنتين', 'Not enough matching deals between the two years'));
  const explain = (d: DistrictScore, t: Test): string => {
    if (t === 'price') return T(`سعر المتر لنفس نوع العقار وفئة المساحة، ${P} مقابل ${PP}.`, `Price per m² for the same type and size band, ${P} against ${PP}.`);
    if (t === 'deals') return T(`${num(d.deals_adj)} صفقة في ${P}، مقسومة على 12 شهراً.`, `${num(d.deals_adj)} deals in ${P}, over 12 months.`);
    if (t === 'demand') return T(`${num(d.deals_adj)} صفقة مقابل ${num(d.deals_prev_adj)} في السنة السابقة.`, `${num(d.deals_adj)} deals against ${num(d.deals_prev_adj)} the year before.`);
    if (t === 'rent') return figure(d, t) != null ? T(`متوسط عقود الشقق المسجلة ${num(d.rent_year)} ر.س سنوياً (${num(d.rent_m2)} للمتر)، من ${num(d.rent_n)} عقداً في مؤشر الهيئة العامة للعقار، ${per(d.rent_from, d.rent_to)}. المؤشر لا يفصل المباني القديمة عن الجديدة. وسيط بيع المتر ${num(d.apt_med)} ر.س. العائد قبل المصاريف والشواغر.`, `Average of registered apartment contracts SAR ${num(d.rent_year)} a year (${num(d.rent_m2)} per m²), from ${num(d.rent_n)} contracts in the Real Estate General Authority index, ${per(d.rent_from, d.rent_to)}. The index does not separate old buildings from new. Median sale SAR ${num(d.apt_med)} per m². Yield before costs and vacancy.`)
      : d.rent_year == null ? T('لا توجد صفقات إيجار شقق كافية. يأخذ نقطة واحدة، وهي الوسط.', 'Not enough apartment rent deals. It gets 1 point, the middle.')
      : T(`بيع الشقق ${num(d.apt_n ?? 0)} صفقة فقط، ونحتاج 50 لحساب العائد. يأخذ نقطة واحدة، وهي الوسط.`, `Only ${num(d.apt_n ?? 0)} apartment sales; 50 needed for a yield. It gets 1 point, the middle.`);
    return figure(d, t) != null ? T(`${sea(d)}، الطريق السريع ${km(d.road_km)}، المستشفى ${km(d.hospital_km)}، المول ${km(d.mall_km)}.`, `${sea(d)}, motorway ${km(d.road_km)}, hospital ${km(d.hospital_km)}, mall ${km(d.mall_km)}.`)
      : T('لا توجد حدود مؤكدة لهذا الحي. يأخذ نقطة واحدة، وهي الوسط.', 'No confirmed boundary for this district. It gets 1 point, the middle.');
  };
  // points at the end of earlier quarters: the same rules on the figures of that time (rent and place as now)
  const hist = past.filter((p) => p.length).map((p) => ({ q: p[0].upto, by: new Map(p.map((f) => [f.id, f])) }));
  const full = data.filter((d) => d.ranked).map((d) => ({ d, p: totalOf(d) })).sort((a, b) => b.p - a.p || b.d.deals_adj - a.d.deals_adj);
  const then = (d: DistrictScore, h: (typeof hist)[number]) => { const f = h.by.get(d.id); return f ? totalOf({ ...d, ...f }) : null; };
  const steady = hist.length ? full.filter((x) => x.p >= 8 && hist.every((h) => (then(x.d, h) ?? 0) >= 7)).map((x) => name(x.d)) : [];

  return (
    <>
      <section className="card oppq">
        <h2>{T('كيف نعطي النقاط؟', 'How are points given?')}</h2>
        <div className="scroll"><table className="t"><thead><tr><th>{T('السؤال', 'Question')}</th><th>{T('نقطتان', '2 points')}</th><th>{T('نقطة', '1 point')}</th><th>{T('صفر', '0')}</th></tr></thead>
          <tbody>{TESTS.map((t) => <tr key={t}><td><b>{Q[t].q}</b></td><td className="pos">{Q[t].two}</td><td>{Q[t].one}</td><td className="neg">{Q[t].zero}</td></tr>)}</tbody></table></div>
        <p className="note" style={{ margin: 0 }}>{T('* الخدمات الأربع: البحر ضمن 5 كم، وطريق سريع ومستشفى ومول، كل منها ضمن 2 كم. تُحسب النقاط على المسافة من وسط الحي في خط مستقيم.', '* The four: the sea within 5 km; a motorway, a hospital and a mall each within 2 km. Points use the straight-line distance from the middle of the district.')} {T(`الأرقام عن ${P} مقارنة بـ ${PP}. من 8 إلى 10 قوي، و6 إلى 7 جيد، و4 إلى 5 متوسط، وأقل من 4 ضعيف.`, `Figures cover ${P} against ${PP}. 8 to 10 is strong, 6 to 7 good, 4 to 5 medium, under 4 weak.`)}</p>
      </section>

      {blank && <div className="alert" role="note"><b>{name(blank)}: {T('بلا نقاط', 'no points')}.</b> {why(blank)}.{blank.bulk_n > 0 && ` ${bulk(blank)}.`}</div>}

      {GROUPS.map((g) => { const xs = list.filter((x) => groupOf(x.p, max) === g); return xs.length > 0 && (
        <section key={g} className="card oppg">
          <div className="ogh"><h2>{GN[g]} <span className="note">{T(`${xs.length} ${xs.length > 10 ? 'حياً' : 'أحياء'}`, `${xs.length} districts`)}</span></h2><span className="note">{T(`من ${from(g)} إلى ${to(g)} نقاط`, `${from(g)} to ${to(g)} points`)}</span></div>
          <div className="orow ohead" aria-hidden="true"><span>{T('الحي', 'District')}</span><span>{T('النقاط', 'Points')}</span>{on.map((t) => <span key={t}>{Q[t].l}</span>)}</div>
          {xs.map(({ d, p }) => (
            <details key={d.id} className="od" open={d.id === initial || undefined}>
              <summary className="orow">
                <b className="on">{name(d)}</b><span className="op"><b>{p}</b> {T('من', 'of')} {max}</span>
                {on.map((t) => <span key={t} className={`oc p${figure(d, t) == null ? 'x' : pointsOf(d, t)}`}><small>{Q[t].l}</small><bdi dir={t === 'price' || t === 'demand' || t === 'rent' ? 'ltr' : undefined}>{val(d, t)}</bdi></span>)}
              </summary>
              <div className="ob">
                {on.map((t) => <div key={t}><b>{Q[t].q}</b> <span className="note">{val(d, t)} = {pointsOf(d, t) === 2 ? T('نقطتان', '2 points') : pointsOf(d, t) === 1 ? T('نقطة واحدة', '1 point') : T('صفر', '0 points')}</span><p className="note">{explain(d, t)}</p>{t === 'rent' && asked(d.id)}</div>)}
                {d.bulk_n > 0 && <p className="note">{bulk(d)}.</p>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link className="btn" href={`/transactions?district=${d.id}`}>{T('الصفقات', 'Deals')}</Link>
                  <Link className="btn ghost" href={`/map?d=${d.id}`}>{T('على الخريطة', 'On the map')}</Link>
                  <Link className="btn ghost" href={`/feasibility?land=${Math.round(d.med_cur)}&did=${d.id}`}>{T('دراسة جدوى', 'Feasibility')}</Link>
                </div>
              </div>
            </details>))}
        </section>); })}

      <div className="mores">
        <More id="p-pick" title={T('اختر الأسئلة التي تهمك', 'Choose the questions that matter to you')} hint={on.length === TESTS.length ? T('كلها', 'All') : T(`${on.length} من 5`, `${on.length} of 5`)}>
          <div className="pills">{TESTS.map((t) => <button key={t} type="button" aria-pressed={on.includes(t)} onClick={() => { const n = TESTS.filter((x) => (x === t ? !on.includes(t) : on.includes(x))); if (n.length) setOn(n); }}>{Q[t].l}</button>)}</div>
          <p className="note" style={{ margin: 0 }}>{T('مثال: لمن يشتري للتأجير اختر الإيجار والبيع والموقع. تُعاد المجموعات فوراً.', 'For example, for a buy-to-let pick rent, sales and place. The groups update at once.')}</p>
        </More>
        {hist.length > 0 && <More id="p-hist" title={T('هل كانت قوية من قبل؟', 'Were they strong before?')} hint={T('نقاط آخر 5 أرباع', 'Points over 5 quarters')}>
          <p className="note" style={{ margin: 0 }}>{T('نقاط الأحياء القوية والجيدة لو طُبقت القواعد نفسها في نهاية كل ربع. الإيجار والموقع بقيمتهما الحالية.', 'Points of the strong and good districts under the same rules at the end of each quarter, with rent and place as they are now.')} {steady.length > 0 && T(`القوية اليوم التي لم تنزل عن 7 في كل الأرباع: ${steady.join('، ')}.`, `Strong today and never under 7: ${steady.join(', ')}.`)}</p>
          <div className="scroll"><table className="t"><thead><tr><th>{T('الحي', 'District')}</th>{hist.map((h) => <th key={h.q} className="num">{qName(h.q, ar)}</th>)}<th className="num">{T('الآن', 'Now')}<br />{qName(latest, ar)}</th></tr></thead>
            <tbody>{full.filter((x) => x.p >= 6).map(({ d, p }) => <tr key={d.id}><td>{name(d)}</td>{hist.map((h) => <td key={h.q} className="num">{then(d, h) ?? '–'}</td>)}<td className="num"><b>{p}</b></td></tr>)}</tbody></table></div>
        </More>}
        <More id="p-test" title={T('هل النقاط تتوقع ارتفاع السعر؟', 'Do points predict price rises?')} hint={T('لا', 'No')}>
          <p style={{ margin: 0, lineHeight: 1.7 }}>{T('اختبرنا القواعد على 546 حالة: نقاط كل حي في نهاية 11 ربعاً سابقاً، ثم ما حدث لسعره في السنة التالية. الأحياء القوية لم ترتفع أسعارها أكثر من غيرها، لكن هبوطها كان أندر: نزل السعر أكثر من 5% في 9% من حالاتها، مقابل 23% في بقية الأحياء.', 'We tested the rules on 546 cases: each district’s points at the end of 11 past quarters, then its price over the following year. Strong districts did not rise more than others, but falls were rarer: the price dropped more than 5% in 9% of their cases, against 23% elsewhere.')}</p>
          <p style={{ margin: 0, lineHeight: 1.7 }}>{T('المعنى: «قوي» تعني سوقاً نشطاً وأقل تقلباً، ولا تعني أن السعر سيرتفع.', 'So “strong” means an active, steadier market, not that the price will rise.')}</p>
          <p className="note" style={{ margin: 0 }}>{T('حدود الاختبار، ديسمبر 2026: الفترات متداخلة، والإيجار والموقع بقيمتهما الحالية، وقد يعود جزء من الفرق إلى كثرة الصفقات في الأحياء القوية.', 'Limits of the test, December 2026: the periods overlap, rent and place are today’s values, and part of the gap may come from the larger number of deals in strong districts.')}</p>
        </More>
        {none.length > 0 && <More id="p-none" title={T('أحياء بلا نقاط', 'Districts without points')} hint={`${none.length}`}>
          <div className="scroll"><table className="t"><tbody>{none.map((d) => <tr key={d.id}><td><Link href={`/transactions?district=${d.id}`}>{name(d)}</Link></td><td>{why(d)}{d.bulk_n > 0 && <><br /><span className="note">{bulk(d)}</span></>}</td></tr>)}</tbody></table></div>
        </More>}
        <More id="p-src" title={T('المصادر والمراجع', 'Sources and references')}>
          <table className="t"><tbody>{TESTS.map((t) => <tr key={t}><td><b>{Q[t].l}</b></td><td>{Q[t].src}</td></tr>)}</tbody></table>
          <ul className="help">
            <li>{T('نأخذ أعلى 60 حياً في قيمة الصفقات. نفصل البيع الجماعي (20 صفقة فأكثر بسعر واحد تبلغ خُمس صفقات الحي)، ونشترط 50 صفقة في كل سنة.', 'We take the 60 districts with the highest deal value, set bulk sales apart (20 or more deals at one price making up a fifth of the district), and need 50 deals in each year.')}</li>
            <li>{T('الأسئلة الخمسة وحدود النقاط من وضع المنصة، وليست من جهة رسمية. لم نجد جهة رسمية تصدر ترتيباً لأحياء جدة.', 'The five questions and their limits are the platform’s own, not official. We found no official ranking of Jeddah districts.')}</li>
            <li>{T('مقارنة الأسعار داخل فئات متشابهة: ', 'Comparing prices within similar groups: ')}<a href={RBA} target="_blank" rel="noreferrer">{T('دراسة البنك المركزي الأسترالي (2006)', 'Reserve Bank of Australia (2006)')}</a>.</li>
            <li>{T('جمع عدة مؤشرات في نتيجة واحدة واختبار ثباتها: ', 'Combining indicators and testing the result: ')}<a href={OECD} target="_blank" rel="noreferrer">{T('دليل OECD والمفوضية الأوروبية (2008)', 'OECD and European Commission handbook (2008)')}</a>.</li>
          </ul>
          <Src k="score" ar={ar} how={T('مع الإيجارات من الهيئة العامة للعقار والمسافات من Overture Maps', 'with rents from the Real Estate General Authority and distances from Overture Maps')} />
        </More>
        <More id="p-limits" title={T('ما الذي لا تشمله النقاط؟', 'What do the points leave out?')}>
          <p style={{ margin: 0, lineHeight: 1.7 }}>{T('نظام البناء، والمعروض الجديد، وسعر أرض بعينها. النقاط تضيّق اختيار الحي فقط، وليست تقييماً ولا توصية شراء. قبل أي قرار افحص الأرض نفسها والصفقات المجاورة ودراسة الجدوى.', 'Building rules, new supply and the price of any single plot. The points only narrow the choice of district; they are not a valuation or a recommendation to buy. Before deciding, check the plot, nearby deals and the feasibility study.')}</p>
        </More>
        <More id="p-log" title={T('ماذا تغيّر عن الطريقة السابقة؟', 'What changed from the earlier method?')}>
          <p style={{ margin: 0, lineHeight: 1.7 }}>{T('الطريقة السابقة كانت ترتب الأحياء مقابل بعضها من 0 إلى 100، فيتغير مركز الحي حتى لو لم تتغير أرقامه. الآن لكل سؤال حد ثابت، ولا تتغير نقاط الحي إلا إذا تغيرت أرقامه هو. العمود الأول هو الدرجة القديمة من 100.', 'The earlier method ranked districts against each other from 0 to 100, so a district could move without its own figures changing. Now each question has a fixed limit, and a district’s points change only when its own figures do. The first column is the old score out of 100.')}</p>
          <div className="scroll"><table className="t"><thead><tr><th>{T('الحي', 'District')}</th><th className="num">{T('الدرجة القديمة', 'Old score')}</th><th className="num">{T('النقاط الآن', 'Points now')}</th></tr></thead>
            <tbody>{[...data].sort((a, b) => (b.score_old ?? 0) - (a.score_old ?? 0)).map((d) => <tr key={d.id}><td>{name(d)}</td><td className="num">{d.score_old ?? '–'}</td><td className="num"><b>{d.ranked ? totalOf(d) : '–'}</b></td></tr>)}</tbody></table></div>
        </More>
      </div>
    </>
  );
}
