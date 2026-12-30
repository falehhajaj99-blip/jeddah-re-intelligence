import Link from 'next/link';
import More from '@/components/More';
import { allDistricts, dataStatus, districtScores, q, type DistrictScore } from '@/lib/db';
import { classMedians } from '@/lib/classMedians';
import { getLang } from '@/lib/i18n';
import { n0, pct, period } from '@/lib/format';
import { DealsVsOffers, TwoDistricts } from './Compare';

export const revalidate = 3600;
type YearRow = { yr: number; quarters: number; deals: number; value_sar: number; median_ppsm: number };

export default async function Analyst({ searchParams }: { searchParams: Promise<{ q?: string; a?: string; b?: string; c?: string }> }) {
  const ar = (await getLang()) === 'ar'; const sp = await searchParams;
  const [scores, everyDistrict, ds] = await Promise.all([districtScores(), allDistricts(), dataStatus()]);
  const cm = !['offers', 'two', 'rising', 'district'].includes(sp.q ?? '') ? await classMedians(ds.cur_quarters, ds.prev_quarters) : {};
  const districts = everyDistrict.filter((d) => d.name_ar !== 'أخرى'); // the Ministry's catch-all is not a place
  const P = period(ds.cur_from, ds.cur_to, ar), PP = period(ds.prev_from, ds.prev_to, ar);
  const name = (d: { name_ar: string; name_en: string | null }) => (ar ? d.name_ar : d.name_en ?? d.name_ar);
  const byId = new Map(scores.map((s) => [s.id, s]));
  const mode = (['offers', 'two', 'rising', 'district'] as const).find((m) => m === sp.q) ?? 'compare';
  const at = (v: string | undefined, dflt: string) => districts.find((d) => String(d.id) === v) ?? districts.find((d) => d.name_en === dflt) ?? districts[0];
  const pick = (v: string | undefined, dflt: string) => scores.find((s) => String(s.id) === v) ?? scores.find((s) => s.name_en === dflt);
  const chosen = [pick(sp.a, 'Al Rawdah'), pick(sp.b, 'Al Zahra'), pick(sp.c, 'Al Salamah')].filter(Boolean) as DistrictScore[];
  const one = mode === 'district' ? (districts.find((d) => String(d.id) === sp.a) ?? districts.find((d) => d.name_en === 'Al Yaqout')) : undefined;
  const hist = one ? await q<YearRow[]>(`district_year_stats?select=yr,quarters,deals,value_sar,median_ppsm&district_id=eq.${one.id}&order=yr`) : [];
  const rising = [...scores].filter((s) => s.ranked && s.activity_chg > 0.5).sort((a, b) => b.activity_chg - a.activity_chg);

  const T = (a: string, e: string) => (ar ? a : e);
  const Tag = ({ k }: { k: 'fact' | 'asm' | 'gap' }) => <span className={`pill ${k === 'fact' ? 'ok' : k === 'asm' ? 'wait' : 'no'}`}>{k === 'fact' ? T('حقيقة', 'FACT') : k === 'asm' ? T('افتراض', 'ASSUMPTION') : T('بيانات ناقصة', 'MISSING')}</span>;
  const lead = chosen.length === 3 ? [...chosen].sort((a, b) => (cm[b.id]?.res ?? 0) - (cm[a.id]?.res ?? 0))[0] : undefined;
  const liq = chosen.length === 3 ? [...chosen].sort((a, b) => b.dpq_cur - a.dpq_cur)[0] : undefined;
  const opts = scores.map((s) => <option key={s.id} value={s.id}>{name(s)}</option>);

  return (
    <>
      <header><div className="eyebrow">{T('اسأل المحلل', 'AI investment analyst')}</div><h1>{T('اسأل عن السوق، واحصل على إجابة موثّقة بمصادرها', 'Ask the market, get answers with sources')}</h1>
        <p className="sub">{T('كل إجابة هنا ناتجة عن استعلام مباشر لقاعدة البيانات. الأسئلة الحرة بالذكاء الاصطناعي تُفعَّل عند ربط مفتاح نموذج اللغة.', 'Every answer here comes from a live database query. Free-text questions switch on when a language-model API key is connected.')}</p></header>
      <div className="seg" role="group">
        <Link href="/analyst?q=offers" aria-current={mode === 'offers'}>{T('الصفقات مقابل العروض', 'Deals against offers')}</Link>
        <Link href="/analyst?q=two" aria-current={mode === 'two'}>{T('قارن بين الأحياء', 'Compare districts')}</Link>
        <Link href="/analyst?q=compare" aria-current={mode === 'compare'}>{T('قارن بين ثلاثة أحياء', 'Compare three districts')}</Link>
        <Link href="/analyst?q=rising" aria-current={mode === 'rising'}>{T('أين يرتفع النشاط؟', 'Where is activity rising?')}</Link>
        <Link href="/analyst?q=district" aria-current={mode === 'district'}>{T('تاريخ حي', 'District history')}</Link>
      </div>

      {mode === 'offers' && <DealsVsOffers ar={ar} ds={ds} districts={districts} id={districts.find((d) => String(d.id) === sp.a)?.id ?? null} />}
      {mode === 'two' && <TwoDistricts ar={ar} ds={ds} districts={districts} a={at(sp.a, 'Al Rawdah')} b={at(sp.b, 'Al Salamah')} />}

      {mode === 'compare' && (
        <form className="card" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <input type="hidden" name="q" value="compare" />
          {(['a', 'b', 'c'] as const).map((k, i) => <label key={k} className="f">{T('الحي', 'District')} {i + 1}<select name={k} defaultValue={chosen[i]?.id}>{opts}</select></label>)}
          <button className="btn">{T('اسأل', 'Ask')}</button>
        </form>
      )}
      {mode === 'district' && (
        <form className="card" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <input type="hidden" name="q" value="district" />
          <label className="f">{T('الحي', 'District')}<select name="a" defaultValue={one?.id}>{districts.map((d) => <option key={d.id} value={d.id}>{name(d)}</option>)}</select></label>
          <button className="btn">{T('اسأل', 'Ask')}</button>
        </form>
      )}

      {mode !== 'offers' && mode !== 'two' && <article className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}><strong>{T('المحلل', 'Analyst')}</strong><span className="pill ok">{T('الثقة: B · بيانات رسمية، أنواع عقارات مختلطة', 'Confidence: B · official data, mixed property types')}</span></div>
        {mode === 'compare' && lead && liq && (<>
          <p style={{ margin: 0, lineHeight: 1.6 }}>{T(`${name(lead)} الأعلى في سعر المتر السكني بين الثلاثة، و${name(liq)} الأعلى سيولة.`, `${name(lead)} has the highest residential price of the three, and ${name(liq)} is the most liquid.`)}</p>
          <table className="t"><thead><tr><th>{T('المؤشر', 'Indicator')}</th>{chosen.map((d) => <th key={d.id} className="num">{name(d)}</th>)}</tr></thead><tbody>
            <tr><td>{T(`وسيط السكني ر.س/م²، ${P}`, `Residential median SAR/m², ${P}`)}</td>{chosen.map((d) => <td key={d.id} className="num">{n0(cm[d.id]?.res)}</td>)}</tr>
            <tr><td>{T(`وسيط التجاري ر.س/م²، ${P}`, `Commercial median SAR/m², ${P}`)}</td>{chosen.map((d) => <td key={d.id} className="num">{n0(cm[d.id]?.com)}</td>)}</tr>
            <tr><td>{T(`تغير سعر المتر مقابل ${PP}، لنفس النوع وفئة المساحة`, `Price per m² change vs ${PP}, same type and size band`)}</td>{chosen.map((d) => <td key={d.id} className={`num ${d.price_mom >= 0 ? 'pos' : 'neg'}`}>{pct(d.price_mom)}</td>)}</tr>
            <tr><td>{T(`الصفقات للربع، ${P}`, `Deals per quarter, ${P}`)}</td>{chosen.map((d) => <td key={d.id} className="num">{n0(d.dpq_cur)}</td>)}</tr>
            <tr><td>{T(`الصفقات للربع مقابل ${PP}`, `Deals per quarter vs ${PP}`)}</td>{chosen.map((d) => <td key={d.id} className="num">{pct(d.activity_chg)}</td>)}</tr>
            <tr><td>{T(`قيمة الصفقات ${P}، مليار ر.س`, `Deal value ${P}, SAR bn`)}</td>{chosen.map((d) => <td key={d.id} className="num">{(d.val_cur / 1e9).toFixed(2)}</td>)}</tr>
          </tbody></table>
        </>)}
        {mode === 'rising' && (<>
          <p style={{ margin: 0, lineHeight: 1.6 }}>{T(`${rising.length} حياً من أعلى 60 حياً قيمةً زادت صفقاتها للربع بأكثر من 50% في ${P} مقارنة بـ ${PP}.`, `${rising.length} of the 60 highest-value districts grew deals per quarter by more than 50% in ${P} compared with ${PP}.`)} {T('لا تُحتسب صفقات البيع الجماعي بسعر واحد، ولا الأحياء التي تقل صفقاتها المقارنة عن 50 في السنة.', 'Bulk sales at one price are left out, and so are districts with fewer than 50 comparable deals a year.')}</p>
          <table className="t"><thead><tr><th>{T('الحي', 'District')}</th><th className="num">{T('صفقات/ربع', 'Deals/qtr')}</th><th className="num">{T('التغير', 'Change')}</th><th className="num">{T('تغير سعر المتر', 'Price change')}</th></tr></thead>
            <tbody>{rising.map((d) => <tr key={d.id}><td><Link href={`/transactions?district=${d.id}`}>{name(d)}</Link></td><td className="num">{n0(d.dpq_cur)}</td><td className="num pos">{pct(d.activity_chg)}</td><td className={`num ${d.price_mom >= 0 ? 'pos' : 'neg'}`}>{pct(d.price_mom)}</td></tr>)}</tbody></table>
        </>)}
        {mode === 'district' && one && (<>
          <p style={{ margin: 0, lineHeight: 1.6 }}>{T(`سجل صفقات ${name(one)} حسب السنة.`, `${name(one)} deal history by year.`)}{!byId.get(one.id) ? T(' هذا الحي خارج أعلى 60 حياً، لذا لا توجد له نقاط فرصة.', ' This district is outside the top 60, so it has no opportunity points.') : byId.get(one.id)!.ranked ? '' : T(' صفقاته المقارنة أقل من أن تعطي نقاط فرصة موثوقة.', ' It has too few comparable deals for reliable opportunity points.')}</p>
          <table className="t"><thead><tr><th>{T('السنة', 'Year')}</th><th className="num">{T('الأرباع', 'Quarters')}</th><th className="num">{T('الصفقات', 'Deals')}</th><th className="num">{T('القيمة، مليون', 'SAR m')}</th><th className="num">{T('الوسيط ر.س/م²، كل الأنواع', 'Median SAR/m², all types')}</th></tr></thead>
            <tbody>{hist.map((h) => <tr key={h.yr}><td>{h.yr}</td><td className="num">{h.quarters}</td><td className="num">{n0(h.deals)}</td><td className="num">{n0(h.value_sar / 1e6)}</td><td className="num">{n0(h.median_ppsm)}</td></tr>)}</tbody></table>
        </>)}
        <More id="a-basis" title={T('على ماذا تستند هذه الأرقام؟', 'What are these figures based on?')} hint={T('حقائق وافتراضات وحدود', 'Facts, assumptions, limits')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, lineHeight: 1.5 }}>
          <div><Tag k="fact" /> {T(`محسوبة من صكوك البيع لوزارة العدل في جدة، آخر 12 شهراً متاحة (${P}) مقابل الـ12 شهراً السابقة (${PP}). ${ds.missing.length ? `أرباع غير متاحة: ${ds.missing.join('، ')}، لذلك تُستخدم المعدلات للربع.` : ''}`, `Computed from Ministry of Justice sale deeds for Jeddah: the latest 12 months available (${P}) against the 12 months before (${PP}). ${ds.missing.length ? `Quarters not available: ${ds.missing.join(', ')}, so per-quarter rates are used.` : ''}`)}</div>
          <div><Tag k="asm" /> {T('الوسيط السكني يجمع الأراضي والفلل والشقق؛ تغير نوع ما بيع قد يحرك الوسيط دون تغير في القيمة.', 'The residential median mixes land, villas and apartments. A shift in what sold can move the median without any change in value.')}</div>
          <div><Tag k="gap" /> {T('هذه الإجابة لا تشمل الإيجارات (تجدها في صفحة الفرص) ولا أنظمة البناء والعرض الجديد.', 'This answer leaves out rents (see the opportunities page), zoning and permitted FAR, and new supply.')}</div>
        </div>
        <p className="note">{T('دعم قرار فقط. المحلل لا يتخذ قرارات استثمارية ومخرجاته ليست تقييماً أو استشارة مالية.', 'Decision support only. The analyst does not make investment decisions, and its output is not a valuation or financial advice.')}</p>
        </More>
      </article>}
    </>
  );
}
