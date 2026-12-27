import Link from 'next/link';
import More from '@/components/More';
import { BANDS, BAND_KEYS, MIN_N, gapOf, type Band, type DealBand, type OfferBand } from '@/lib/bands';
import LandPrices from '@/components/LandPrices';
import { dealBands, landData, offerBandData, periodRows } from '@/lib/bandData';
import type { DataStatus, DistrictRef } from '@/lib/db';
import { median, n0, pct, period } from '@/lib/format';

type Props = { ar: boolean; ds: DataStatus; districts: DistrictRef[] };
type Find = (id: number | null, b: Band) => { d?: DealBand; o?: OfferBand };
const nm = (d: DistrictRef, ar: boolean) => (ar ? d.name_ar : d.name_en ?? d.name_ar);
const gapCls = (g: number | null) => (g == null ? 'num' : `num ${g > 0 ? 'pos' : g < 0 ? 'neg' : ''}`);

async function load() {
  const [deals, off] = await Promise.all([dealBands(), offerBandData()]);
  const key = (x: { district_id: number | null; band: Band }) => `${x.district_id ?? ''}|${x.band}`;
  const D = new Map(deals.map((x) => [key(x), x])), O = new Map(off.bands.map((x) => [key(x), x]));
  const find: Find = (id, band) => ({ d: D.get(`${id ?? ''}|${band}`), o: O.get(`${id ?? ''}|${band}`) });
  return { find, seen: off.seen };
}

const dealLink = (id: number | null, b: Band, ds: DataStatus) => `/transactions?${id ? `district=${id}&` : ''}cls=residential&min=${BANDS[b].min}&max=${BANDS[b].max}&from=${ds.cur_from_date}&to=${ds.latest_date}`;
const offerLink = (id: number | null, b: Band) => `/offers?${id ? `district=${id}&` : ''}ptype=${b}&amin=${BANDS[b].min}&amax=${BANDS[b].max}`;

/** What the figures rest on. Shown under both comparisons. */
function Basis({ ar, ds, seen }: { ar: boolean; ds: DataStatus; seen: Record<string, string> }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const day = (s?: string) => (s ? `\u2066${s.slice(0, 10).replaceAll('-', '\u2011')}\u2069` : '–'); // kept left to right inside Arabic text
  const P = period(ds.cur_from, ds.cur_to, ar);
  return (
    <More id="a-basis" title={T('على ماذا تستند هذه الأرقام؟', 'What are these figures based on?')} hint={T('حقائق وافتراضات وحدود', 'Facts, assumptions, limits')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, lineHeight: 1.6 }}>
        <div><span className="pill ok">{T('حقيقة', 'FACT')}</span> {T(
          `الصفقات: صكوك البيع السكنية لوزارة العدل، ${P}، حتى ${day(ds.latest_date)}. العروض: إعلانات البيع السارية بعد حذف المكرر وما لم تتأكد مساحته، آخر فحص لعقار ${day(seen.aqar)} ولبيوت ${day(seen.bayut)}.`,
          `Deals: Ministry of Justice residential sale deeds, ${P}, up to ${day(ds.latest_date)}. Offers: live sale ads without repeats or unconfirmed areas; last check of Aqar ${day(seen.aqar)}, of Bayut ${day(seen.bayut)}.`)}</div>
        <div><span className="pill wait">{T('افتراض', 'ASSUMPTION')}</span> {T(
          `الصكوك لا تذكر نوع العقار بعد 2023، فنستنتجه من المساحة: ${BANDS.apartment.min}–${BANDS.apartment.max} م² شقق، و${n0(BANDS.land.min)}–${n0(BANDS.land.max)} م² أراضٍ. في صكوك 2023 التي تذكر النوع صحّ ذلك في ${BANDS.apartment.share}% و${BANDS.land.share}% من الحالات. والعروض محصورة في المساحات نفسها.`,
          `Deeds name no property type after 2023, so it is inferred from the area: ${BANDS.apartment.min}–${BANDS.apartment.max} m² apartments, ${n0(BANDS.land.min)}–${n0(BANDS.land.max)} m² land. In the 2023 deeds that do name it, this held for ${BANDS.apartment.share}% and ${BANDS.land.share}%. Offers are limited to the same areas.`)}</div>
        <div><span className="pill no">{T('بيانات ناقصة', 'MISSING')}</span> {T(
          'الفلل والعمائر لا يمكن مقارنتها: الصكوك لا تميّزها عن الأراضي، وقد يكون بعض ما نعدّه أرضاً مبنياً فيرفع وسيط الصفقات. ولا نعرف السعر النهائي الذي بيع به كل إعلان.',
          'Villas and buildings cannot be compared: deeds do not separate them from land, and some deals counted as land may be built on, which lifts the deal median. The final sale price of each ad is not known.')}</div>
      </div>
      <p className="note">{T('الفرق = وسيط سعر المتر المطلوب ÷ وسيط سعر متر الصفقات − 1. سعر العرض طلب من المعلن قابل للتفاوض، والفرق لا يعني خصماً متوقعاً؛ فقد تختلف مواقع المعروض وأعماره عما بيع. ', 'Difference = median asking SAR/m² ÷ median deal SAR/m² − 1. An asking price is negotiable, and the difference is not an expected discount: what is on offer may differ in location and age from what sold. ')}
        {T(`لا نحسب الفرق إذا قل عدد الصفقات أو العروض عن ${MIN_N}.`, `No difference is given with fewer than ${MIN_N} deals or offers.`)} {T('قد تعرض صفحة العروض عدداً أكبر، لأنها تشمل الأراضي التجارية والإعلانات التي تذكر الحي بأكثر من طريقة.', 'The offers page can list more, as it includes commercial plots and ads that mention the district in other ways.')} {T('دعم قرار فقط، وليس تقييماً أو استشارة مالية.', 'Decision support only, not a valuation or financial advice.')}</p>
    </More>
  );
}

const range = (x?: { n: number; p25: number | null; p75: number | null }) => (x && x.n >= 4 && x.p25 != null ? `${n0(x.p25)}–${n0(x.p75)}` : '–');
const Head = ({ ar }: { ar: boolean }) => <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}><strong>{ar ? 'المحلل' : 'Analyst'}</strong><span className="pill ok">{ar ? 'صفقات رسمية مقابل أسعار مطلوبة' : 'Official deals against asking prices'}</span></div>;

export async function DealsVsOffers({ ar, ds, districts, id }: Props & { id: number | null }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [{ find, seen }, land] = await Promise.all([load(), landData()]);
  const one = districts.find((d) => d.id === id);
  const place = one ? nm(one, ar) : T('كل جدة', 'All Jeddah');
  const list = (b: Band) => districts.map((x) => ({ x, ...find(x.id, b) })).map((r) => ({ ...r, g: gapOf(r.d, r.o) })).filter((r) => r.g != null).sort((a, z) => z.g! - a.g!);

  return (
    <>
      <form className="card" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <input type="hidden" name="q" value="offers" />
        <label className="f">{T('الحي', 'District')}<select name="a" defaultValue={one?.id ?? ''} key={one?.id ?? 0}><option value="">{T('كل جدة', 'All Jeddah')}</option>{districts.map((d) => <option key={d.id} value={d.id}>{nm(d, ar)}</option>)}</select></label>
        <button className="btn">{T('قارن', 'Compare')}</button>
      </form>
      <article className="card">
        <Head ar={ar} />
        {BAND_KEYS.map((b) => {
          const { d, o } = find(one?.id ?? null, b), g = gapOf(d, o), rows = one ? [] : list(b);
          const typ = one ? null : median(rows.map((r) => r.g!)), up = rows.filter((r) => r.g! > 0).length;
          const kind = ar ? BANDS[b].ar : BANDS[b].en;
          return (
            <section key={b} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>{kind} <span className="note">{n0(BANDS[b].min)}–{n0(BANDS[b].max)} {T('م²', 'm²')}</span></h2>
              <p style={{ margin: 0, lineHeight: 1.7 }}>{one
                ? g == null
                  ? T(`لا يكفي العدد في ${place} لمقارنة موثوقة: الصفقات ${n0(d?.n ?? 0)} والعروض ${n0(o?.n ?? 0)}.`, `Not enough in ${place} for a reliable comparison: ${n0(d?.n ?? 0)} deals and ${n0(o?.n ?? 0)} offers.`)
                  : T(`سعر المتر المطلوب في ${place} ${g >= 0 ? 'أعلى' : 'أقل'} من سعر الصفقات بنسبة ${Math.abs(g * 100).toFixed(1)}%.`, `The asking price per m² in ${place} is ${Math.abs(g * 100).toFixed(1)}% ${g >= 0 ? 'above' : 'below'} the deal price.`)
                : typ == null ? '' : T(`في الحي المعتاد سعر المتر المطلوب ${typ >= 0 ? 'أعلى' : 'أقل'} من سعر الصفقات بنسبة ${Math.abs(typ * 100).toFixed(1)}%، وهو أعلى في ${up} من ${rows.length} حياً تكفي بياناتها.`, `In the typical district the asking price per m² is ${Math.abs(typ * 100).toFixed(1)}% ${typ >= 0 ? 'above' : 'below'} the deal price; it is above in ${up} of the ${rows.length} districts with enough data.`)}</p>
              {one && g != null && Math.abs(g) > 0.5 && <p className="note" style={{ margin: 0, color: 'var(--amber)' }}>{T('فرق كبير كهذا يعني غالباً أن المعروض من فئة مختلفة عما بيع، مثل الأبراج البحرية مقابل العمائر العادية. راجع الإعلانات والصفقات قبل الاعتماد عليه.', 'A difference this large usually means the homes or plots on offer are of another class than those sold, such as seafront towers against ordinary blocks. Look at the ads and the deals before relying on it.')}</p>}
              <table className="t"><thead><tr><th>{T('المؤشر', 'Indicator')}</th><th className="num">{T('الصفقات', 'Deals')}</th><th className="num">{T('العروض', 'Offers')}</th></tr></thead><tbody>
                <tr><td>{T('وسيط ر.س/م²', 'Median SAR/m²')}</td><td className="num"><b>{n0(d?.med)}</b></td><td className="num"><b>{n0(o?.med)}</b></td></tr>
                {one && <tr><td>{T('الفرق ر.س/م²', 'Difference SAR/m²')}</td><td className="num" /><td className={gapCls(g)}><bdi dir="ltr">{g == null ? '–' : `${g > 0 ? '+' : ''}${n0(Math.round(o!.med) - Math.round(d!.med!))} (${pct(g)})`}</bdi></td></tr>}
                <tr><td>{T('نصف الأسعار بين', 'Middle half of prices')}</td><td className="num"><bdi dir="ltr">{range(d)}</bdi></td><td className="num"><bdi dir="ltr">{range(o)}</bdi></td></tr>
                <tr><td>{T('وسيط المساحة م²', 'Median area m²')}</td><td className="num">{n0(d?.n ? d.area : null)}</td><td className="num">{n0(o?.area)}</td></tr>
                <tr><td>{T('العدد', 'Count')}</td><td className="num"><Link href={dealLink(one?.id ?? null, b, ds)}>{n0(d?.n ?? 0)}</Link></td><td className="num"><Link href={offerLink(one?.id ?? null, b)}>{n0(o?.n ?? 0)}</Link></td></tr>
              </tbody></table>
              {one && b === 'land' && <LandPrices land={land} did={one.id} at={null} ar={ar} open />}
              {!one && <p className="note" style={{ margin: 0 }}>{T('لا نحسب فرقاً بين وسيطي جدة كلها، لأن المعروض يتركز في أحياء غير التي تكثر فيها الصفقات. قارن حياً بحي أدناه.', 'No difference is given between the two city medians, because offers and deals concentrate in different districts. Compare district by district below.')}</p>}
              {!one && rows.length > 0 && (
                <More id={`a-gap-${b}`} title={T(`الفرق في ${rows.length} حياً، من الأعلى`, `The difference in ${rows.length} districts, highest first`)}>
                  <table className="t"><thead><tr><th>{T('الحي', 'District')}</th><th className="num">{T('الصفقات', 'Deals')}</th><th className="num">{T('العروض', 'Offers')}</th><th className="num">{T('الفرق', 'Diff.')}</th></tr></thead>
                    <tbody>{rows.map((r) => <tr key={r.x.id}><td><Link href={`/analyst?q=offers&a=${r.x.id}`}>{nm(r.x, ar)}</Link></td><td className="num">{n0(r.d!.med)}</td><td className="num">{n0(r.o!.med)}</td><td className={gapCls(r.g)}><bdi dir="ltr">{pct(r.g)}</bdi></td></tr>)}</tbody></table>
                </More>)}
            </section>
          );
        })}
        <Basis ar={ar} ds={ds} seen={seen} />
      </article>
    </>
  );
}

export async function TwoDistricts({ ar, ds, districts, a, b }: Props & { a: DistrictRef; b: DistrictRef }) {
  const T = (x: string, e: string) => (ar ? x : e);
  const two = [a, b];
  const [{ find, seen }, per] = await Promise.all([load(), periodRows([a.id, b.id])]);
  const P = period(ds.cur_from, ds.cur_to, ar), PP = period(ds.prev_from, ds.prev_to, ar);
  const row = two.map((d) => per.find((p) => p.district_id === d.id));
  const rate = (n?: number | null, k?: number | null) => (k ? (n ?? 0) / k : null);
  const cells = (f: (d: DistrictRef, i: number) => { v: string; c?: string }) => two.map((d, i) => { const x = f(d, i); return <td key={i} className={`num ${x.c ?? ''}`}><bdi dir="ltr">{x.v}</bdi></td>; });
  const said = (b2: Band, side: 'd' | 'o', what: string) => {
    const [x, y] = two.map((d) => find(d.id, b2)[side]);
    if (!x?.med || !y?.med || x.n < MIN_N || y.n < MIN_N) return null;
    const hi = x.med >= y.med ? 0 : 1, r = Math.max(x.med, y.med) / Math.min(x.med, y.med) - 1;
    return T(`${what} في ${nm(two[hi], ar)} أغلى بنسبة ${(r * 100).toFixed(1)}%.`, `${what} in ${nm(two[hi], ar)} are ${(r * 100).toFixed(1)}% dearer.`);
  };
  const lines = a.id === b.id ? [T('اختر حيين مختلفين.', 'Choose two different districts.')] : BAND_KEYS.flatMap((k) => {
    const x = said(k, 'd', k === 'apartment' ? T('الشقق المباعة', 'Apartments sold') : T('الأراضي المباعة', 'Plots sold'));
    return [x ?? T(`${BANDS[k].ar}: لا تكفي الصفقات لمقارنة موثوقة.`, `${BANDS[k].en}: too few deals for a reliable comparison.`)];
  });

  return (
    <>
      <form className="card" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }} key={`${a.id}-${b.id}`}>
        <input type="hidden" name="q" value="two" />
        {two.map((d, i) => <label key={i} className="f">{i ? T('الحي الثاني', 'Second district') : T('الحي الأول', 'First district')}<select name={i ? 'b' : 'a'} defaultValue={d.id}>{districts.map((x) => <option key={x.id} value={x.id}>{nm(x, ar)}</option>)}</select></label>)}
        <button className="btn">{T('قارن', 'Compare')}</button>
      </form>
      <article className="card">
        <Head ar={ar} />
        <p style={{ margin: 0, lineHeight: 1.7 }}>{lines.join(' ')}</p>
        <table className="t"><thead><tr><th>{T('المؤشر', 'Indicator')}</th>{two.map((d, i) => <th key={i} className="num"><Link href={`/analyst?q=offers&a=${d.id}`}>{nm(d, ar)}</Link></th>)}</tr></thead>
          {BAND_KEYS.map((k) => (
            <tbody key={k}>
              <tr><th colSpan={3} style={{ color: 'var(--teal)', textAlign: 'start', paddingTop: 16 }}>{ar ? BANDS[k].ar : BANDS[k].en} · {n0(BANDS[k].min)}–{n0(BANDS[k].max)} {T('م²', 'm²')}</th></tr>
              <tr><td>{T('وسيط الصفقات ر.س/م²', 'Median deal SAR/m²')}</td>{cells((d) => ({ v: n0(find(d.id, k).d?.med) }))}</tr>
              <tr><td>{T('وسيط العروض ر.س/م²', 'Median asking SAR/m²')}</td>{cells((d) => ({ v: n0(find(d.id, k).o?.med) }))}</tr>
              <tr><td>{T('العروض مقابل الصفقات', 'Asking against deals')}</td>{cells((d) => { const x = find(d.id, k), g = gapOf(x.d, x.o); return { v: pct(g), c: g == null ? '' : g > 0 ? 'pos' : 'neg' }; })}</tr>
              <tr><td>{T(`تغير وسيط الصفقات عن ${PP}`, `Deal median change vs ${PP}`)}</td>{cells((d) => { const x = find(d.id, k).d, g = x && x.n >= MIN_N && x.n_prev >= MIN_N && x.med && x.med_prev ? x.med / x.med_prev - 1 : null; return { v: pct(g), c: g == null ? '' : g > 0 ? 'pos' : 'neg' }; })}</tr>
              <tr><td>{T('عدد الصفقات', 'Deals')}</td>{two.map((d, i) => <td key={i} className="num"><Link href={dealLink(d.id, k, ds)}>{n0(find(d.id, k).d?.n ?? 0)}</Link></td>)}</tr>
              <tr><td>{T('عدد العروض', 'Offers')}</td>{two.map((d, i) => <td key={i} className="num"><Link href={offerLink(d.id, k)}>{n0(find(d.id, k).o?.n ?? 0)}</Link></td>)}</tr>
            </tbody>))}
          <tbody>
            <tr><th colSpan={3} style={{ color: 'var(--teal)', textAlign: 'start', paddingTop: 16 }}>{T('كل الصفقات، بكل الأنواع والمساحات', 'All deals, every type and size')}</th></tr>
            <tr><td>{T(`الصفقات للربع، ${P}`, `Deals per quarter, ${P}`)}</td>{cells((_, i) => ({ v: n0(rate(row[i]?.deals_cur, row[i]?.nq_cur) ?? 0) }))}</tr>
            <tr><td>{T(`تغيرها عن ${PP}`, `Change vs ${PP}`)}</td>{cells((_, i) => { const c = rate(row[i]?.deals_cur, row[i]?.nq_cur), p = rate(row[i]?.deals_prev, row[i]?.nq_prev), g = c != null && p ? c / p - 1 : null; return { v: pct(g), c: g == null ? '' : g > 0 ? 'pos' : 'neg' }; })}</tr>
            <tr><td>{T('قيمة الصفقات، مليون ر.س', 'Deal value, SAR m')}</td>{cells((_, i) => ({ v: n0((row[i]?.val_cur ?? 0) / 1e6) }))}</tr>
          </tbody>
        </table>
        <Basis ar={ar} ds={ds} seen={seen} />
      </article>
    </>
  );
}
