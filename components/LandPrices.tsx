'use client';
import { useEffect, useState } from 'react';
import { n0 } from '@/lib/format';
import { MAIN_STREET, MIN_POS, posName, type Group, type LandData, type Pos } from '@/lib/landPrices';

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
  if (!land || !e || (!e.i && !e.m && !e.s && !e.deal)) return null;
  const rows = (['s', 'm', 'i'] as Pos[]).filter((k) => k === 'i' || k === at || e[k] || (k === 's' && e.sea));
  if (line) {
    const bits = rows.map((k) => { const g = e[k], v = !g ? null : k !== 'i' ? span(g.lo, g.hi) : g.med ? n0(g.med) : null; return v ? { k, v } : null; }).filter((x) => x != null);
    if (!bits.some((b) => b.k !== 'i')) return null;
    return <div className="fsub">{T('عروض الأراضي ر.س/م²: ', 'Land asking SAR/m²: ')}{bits.map((b, i) => <span key={b.k}>{i ? ' · ' : ''}{posName(b.k, ar)} <b><bdi dir="ltr">{b.v}</bdi></b></span>)}</div>;
  }
  const ads = (n: number) => (ar ? (n === 1 ? 'إعلان واحد' : n === 2 ? 'إعلانان' : n <= 10 ? `${n} إعلانات` : `${n0(n)} إعلاناً`) : `${n0(n)} ad${n === 1 ? '' : 's'}`);
  const ask = (k: Pos, g?: Group) => (!g ? <>–<small>{T('لا إعلانات', 'no ads')}</small></> : <><b><bdi dir="ltr">{k === 'i' && g.med != null ? n0(g.med) : span(g.lo, g.hi)}</bdi></b><small>{k === 'i' && g.med != null ? T('وسيط ', 'median of ') : ''}{ads(g.n)}</small></>);
  const deal = (k: Pos) => {
    if (k === 'i') return e.deal?.med != null ? <><b>{n0(e.deal.med)}</b><small>{T(`وسيط ${n0(e.deal.n)} صفقة، كل المواقع`, `median of ${n0(e.deal.n)} deals, all positions`)}</small></> : <>–<small>{T('صفقات قليلة', 'too few deals')}</small></>;
    return <><span className="muted">{T('غير متوفر', 'not available')}</span><small>{T('الصك لا يذكر الموقع', 'deeds omit position')}</small></>;
  };
  const real = (['s', 'm'] as const).flatMap((k) => (e[k]?.ads ?? []).map((a) => ({ ...a, k })));
  const body = (
    <>
      <table className="t lpt"><thead><tr><th>{T('موقع الأرض', 'Position')}</th><th className="num">{T('العروض', 'Asking')}</th><th className="num">{T('الصفقات', 'Deals')}</th></tr></thead>
        <tbody>{rows.map((k) => <tr key={k} className={k === at ? 'on' : ''}><td>{posName(k, ar)}{k === at && <small>{T('هذه الأرض', 'this plot')}</small>}</td><td className="num">{ask(k, e[k])}</td><td className="num">{deal(k)}</td></tr>)}</tbody></table>
      {real.length > 0 && <details className="fdet"><summary>{T(`إعلانات الواجهات نفسها (${real.length})`, `The frontage ads themselves (${real.length})`)}</summary>
        <ul className="plist">{real.map((a) => <li key={a.id}>{posName(a.k, ar)}: <b>{n0(a.ppm)}</b> {T('ر.س/م²', 'SAR/m²')} · {n0(a.area)} {T('م²', 'm²')}{a.seen && <> · {T('آخر ظهور', 'last seen')} <bdi dir="ltr">{a.seen}</bdi></>} · {a.url ? <a href={a.url} target="_blank" rel="noreferrer">{T('الإعلان ↗', 'Ad ↗')}</a> : T('إدخال الفريق', 'team entry')}</li>)}</ul></details>}
      <details className="fdet"><summary>{T('من أين هذه الأسعار؟', 'Where do these prices come from?')}</summary>
        <p className="note">{T('لا يوجد هنا أي سعر تقديري. الصفقات من صكوك وزارة العدل المسجلة، والعروض أسعار مطلوبة من إعلانات حقيقية موقعها مؤكد، وليست صفقات.', 'Nothing here is estimated. Deals are recorded Ministry of Justice deeds; asking prices are from real ads with a confirmed spot and are not deals.')}</p>
        <p className="note">{T('الصكوك المفتوحة لا تذكر موقع القطعة داخل الحي، لذلك لا نعرض سعر صفقات للواجهات ولا نستنتجه. وسيط الصفقات أمام «داخل الحي» يشمل كل أراضي الحي السكنية بين 300 و1,200 م² أينما كانت، ومنها قليل قد يكون على واجهة.', 'The open deeds do not say where in the district a plot stands, so no frontage deal price is shown or inferred. The deal median beside "Inside the district" covers all residential plots of 300–1,200 m² in the district wherever they are, and a few may be on a frontage.')}</p>
        <p className="note">{T(`«على البحر أو الكورنيش»: تطل على الكورنيش أو تبعد نحو 100 م عن البحر. «شارع رئيسي»: على محور مسمى في وثيقة أنظمة البناء أو شارع بعرض ${MAIN_STREET} م فأكثر. أسعار الواجهات هي أدنى سعر معلن وأعلاه كما كتبها أصحابها، بلا وسيط ولا حساب. ووسيط «داخل الحي» يظهر من ${MIN_POS} إعلانات فأكثر.`, `"On the sea or Corniche": faces the Corniche or is about 100 m from the sea. "Main street": on an axis named in the building regulations or a street of ${MAIN_STREET} m or more. Frontage prices are the lowest and highest asked, as advertised, with no median and nothing worked out. The inside median needs at least ${MIN_POS} ads.`)}</p>
      </details>
    </>
  );
  const title = T('أسعار أراضي الحي حسب الموقع، ر.س/م²', 'District land prices by position, SAR/m²');
  return open ? <div className="ofacts"><h4>{title}</h4>{body}</div> : <details className="fdet"><summary>{title}</summary>{body}</details>;
}
