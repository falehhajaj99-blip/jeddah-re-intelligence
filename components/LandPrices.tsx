'use client';
import { useEffect, useState } from 'react';
import { n0 } from '@/lib/format';
import { MAIN_STREET, MIN_POS, POS, posName, type Group, type LandData, type Pos } from '@/lib/landPrices';

let data: LandData | null = null, asking: Promise<void> | null = null;
/** Land prices by position, read once and kept while the app is open. */
export function useLand(): LandData | null {
  const [x, setX] = useState<LandData | null>(data);
  useEffect(() => {
    if (data) { setX(data); return; } let live = true;
    asking ??= fetch('/api/land').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((j: LandData) => { data = j; }).catch(() => {}).finally(() => { asking = null; });
    asking.then(() => { if (live) setX(data); });
    return () => { live = false; };
  }, []);
  return x;
}

const span = (a: number, b: number) => (Math.round(a) === Math.round(b) ? n0(a) : `${n0(a)}–${n0(b)}`);
/** Land prices of one district, the sea and main streets apart from the inside. `at` marks the row of the plot looked at. */
export default function LandPrices({ land, did, at, ar, open, line }: { land: LandData | null; did: number | null; at: Pos | null; ar: boolean; open?: boolean; line?: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const e = land && did != null ? land.d[did] : undefined;
  if (!land || !e || (!POS.some((k) => e[k]) && !e.deal)) return null;
  const rows = POS.filter((k) => k === 'i' || k === at || e[k] || (k === 's' && e.sea));
  if (line) {
    const bits = rows.map((k) => { const g = e[k], v = !g ? null : k !== 'i' ? span(g.lo, g.hi) : g.med ? n0(g.med) : null; return v ? { k, v } : null; }).filter((x) => x != null);
    if (!bits.some((b) => b.k !== 'i')) return null;
    return <div className="fsub">{T('عروض الأراضي ر.س/م²: ', 'Land asking SAR/m²: ')}{bits.map((b, i) => <span key={b.k}>{i ? ' · ' : ''}{posName(b.k, ar)} <b><bdi dir="ltr">{b.v}</bdi></b></span>)}</div>;
  }
  const ads = (n: number) => (ar ? (n === 1 ? 'إعلان واحد' : n === 2 ? 'إعلانان' : n <= 10 ? `${n} إعلانات` : `${n0(n)} إعلاناً`) : `${n0(n)} ad${n === 1 ? '' : 's'}`);
  const ask = (k: Pos, g?: Group) => (!g ? <>–<small>{T('لا إعلانات', 'no ads')}</small></> : <><b><bdi dir="ltr">{k === 'i' && g.med != null ? n0(g.med) : span(g.lo, g.hi)}</bdi></b><small>{k === 'i' && g.med != null ? T('وسيط ', 'median of ') : ''}{ads(g.n)}</small></>);
  const real = (['s', 'm', 'b', 'c'] as const).flatMap((k) => (e[k]?.ads ?? []).map((a) => ({ ...a, k })));
  const body = (
    <>
      <table className="t lpt"><thead><tr><th>{T('موقع الأرض', 'Position')}</th><th className="num">{T('العروض (سعر مطلوب)', 'Asking prices')}</th></tr></thead>
        <tbody>{rows.map((k) => <tr key={k} className={k === at ? 'on' : ''}><td>{posName(k, ar)}{k === at && <small>{T('هذه الأرض', 'this plot')}</small>}</td><td className="num">{ask(k, e[k])}</td></tr>)}</tbody>
        <tbody><tr><th>{T('الصفقات المسجلة', 'Recorded deals')}</th><td /></tr>
          <tr><td>{T('الأراضي السكنية في الحي كله', 'Residential plots across the district')}<small>{T('الصك لا يذكر موقع القطعة', 'deeds do not state the position')}</small></td><td className="num">{e.deal?.med != null ? <><b>{n0(e.deal.med)}</b><small>{T(`وسيط ${n0(e.deal.n)} صفقة`, `median of ${n0(e.deal.n)} deals`)}</small></> : <>–<small>{T('صفقات قليلة', 'too few deals')}</small></>}</td></tr></tbody></table>
      {real.length > 0 && <details className="fdet"><summary>{T(`الإعلانات نفسها خارج السكني الداخلي (${real.length})`, `The ads themselves, except inside residential (${real.length})`)}</summary>
        <ul className="plist">{real.map((a) => <li key={a.id}>{posName(a.k, ar)}: <b>{n0(a.ppm)}</b> {T('ر.س/م²', 'SAR/m²')} · {n0(a.area)} {T('م²', 'm²')}{a.seen && <> · {T('آخر ظهور', 'last seen')} <bdi dir="ltr">{a.seen}</bdi></>} · {a.url ? <a href={a.url} target="_blank" rel="noreferrer">{T('الإعلان ↗', 'Ad ↗')}</a> : T('إدخال الفريق', 'team entry')}</li>)}</ul></details>}
      <details className="fdet"><summary>{T('من أين هذه الأسعار؟', 'Where do these prices come from?')}</summary>
        <p className="note">{T('لا يوجد هنا أي سعر تقديري. الصفقات من صكوك وزارة العدل المسجلة، والعروض أسعار مطلوبة من إعلانات حقيقية موقعها مؤكد، وليست صفقات.', 'Nothing here is estimated. Deals are recorded Ministry of Justice deeds; asking prices are from real ads with a confirmed spot and are not deals.')}</p>
        <p className="note">{T('الصكوك المفتوحة لا تذكر موقع القطعة داخل الحي، لذلك لا يوجد سعر صفقات موثّق للواجهات وحدها ولا نستنتجه. وسيط الصفقات يشمل كل أراضي الحي السكنية بين 300 و1,200 م² أينما كانت، فلا تعتمده سعراً لأرض على واجهة.', 'The open deeds do not say where in the district a plot stands, so there is no documented deal price for frontage alone and none is inferred. The deal median covers all residential plots of 300–1,200 m² in the district wherever they are; do not use it for a frontage plot.')}</p>
        <p className="note">{T(`«على البحر أو الكورنيش»: تطل على الكورنيش أو تبعد نحو 100 م عن البحر. «شارع رئيسي»: على محور مسمى في وثيقة أنظمة البناء أو شارع بعرض ${MAIN_STREET} م فأكثر. «ظهير محور رئيسي»: خلف محور مسمى ضمن عمقه في الوثيقة (75 إلى 150 م، و300 م للكورنيش) ولا تطل عليه، أو يذكر إعلانها أنها ظهيره. «تجارية داخل الحي»: يذكر الإعلان أنها تجارية وليست على محور. أسعار هذه الفئات هي أدنى سعر معلن وأعلاه كما كتبها أصحابها، بلا وسيط ولا حساب. ووسيط «سكنية داخل الحي» يظهر من ${MIN_POS} إعلانات فأكثر.`, `"On the sea or Corniche": faces the Corniche or is about 100 m from the sea. "Main street": on an axis named in the building regulations or a street of ${MAIN_STREET} m or more. "Behind a main road": within that road's depth in the regulations (75–150 m, 300 m for the Corniche) without facing it, or the ad says so. "Commercial, inside": the ad says commercial and it is on no main road. These show the lowest and highest asked, as advertised, with nothing worked out. The residential inside median needs at least ${MIN_POS} ads.`)}</p>
      </details>
    </>
  );
  const title = T('أسعار أراضي الحي حسب الموقع، ر.س/م²', 'District land prices by position, SAR/m²');
  return open ? <div className="ofacts"><h4>{title}</h4>{body}</div> : <details className="fdet"><summary>{title}</summary>{body}</details>;
}
