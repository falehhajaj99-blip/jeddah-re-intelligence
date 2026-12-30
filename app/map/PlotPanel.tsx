'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AXIS, FAR_AREA, TOWER_GUIDE, ZONES, axisLabel, plotRules, type AxisKey, type ZoneKey, type StreetHint } from '@/lib/zoning';
import { ATLAS_AREA, ATLAS_STRIP, atlasGap, atlasText, atlasZone, type AtlasHit } from '@/lib/atlasZones';
import { n0 } from '@/lib/format';
import { POS, posName, type Pos } from '@/lib/landPrices';
import LandPrices, { useLand } from '@/components/LandPrices';
import Nearby from '@/components/Nearby';
import { fmt, type Measured } from './Measure';

export type PlotPick = { lng: number; lat: number; did?: number | null; district: string | null; med: number | null; hints?: StreetHint[]; roads?: string[]; axes?: { k: AxisKey; d: number }[] };
const corniche = (k?: AxisKey | null) => !!k && k.startsWith('cor');

const DOC = 'وثيقة أنظمة وضوابط البناء للمخطط المحلي لمحافظة جدة، أمانة محافظة جدة 1447هـ/2025م';
const DOC_EN = 'Jeddah Local Plan Building Regulations, Jeddah Municipality, 1447H/2025';

/** Plot check: the person picks the zone code (from the Local Plan Atlas) and enters area and street width;
 *  the panel shows what the general rules allow, each line with its article. */
export default function PlotPanel({ pick, ar, onClose, onOffer, init, measured: line, onDraw, noLine, own: mine }: {
  pick: PlotPick; ar: boolean; onClose: () => void; onOffer?: (z: { zone: ZoneKey | undefined; area: number | null; streetW: number | null }) => void;
  init?: { zone?: ZoneKey; area?: number | null; streetW?: number | null };
  measured?: Measured | null; onDraw?: () => void; noLine?: boolean;
  /** the person's own measurement, shown beside the estimate and used in its place; null: the tool is there, nothing measured yet */
  own?: Measured | null;
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const measured = mine?.area ? mine : line, est = mine?.area && line?.est ? line : null;
  const L = (x: { ar: string; en: string }) => (ar ? x.ar : x.en);
  const axes = pick.axes ?? [];
  const sea = axes.find((x) => corniche(x.k)) ?? null;
  // only an axis the spot really faces is chosen for the person; a zone that is not known stays empty, never "apartments"
  const first = sea ?? axes.find((x) => x.d <= 60) ?? null;
  const [ax, setAx] = useState<AxisKey | null>(first && (!init?.zone || init.zone === AXIS[first.k].zone) ? first.k : null);
  const [zone, setZone] = useState<ZoneKey | null>(init?.zone ?? (first ? AXIS[first.k].zone : null));
  const chose = useRef(!!init?.zone); // once the person picks a zone, nothing replaces it
  const choose = (z: ZoneKey | null, k: AxisKey | null = null) => { chose.current = true; setZone(z); setAx(k); setLike(null); };
  // the zone drawn on the Local Plan Atlas, for the plot's outline when there is one
  const [hit, setHit] = useState<AtlasHit | null>(null);
  const outline = measured?.kind === 'area' ? measured.pts : null;
  useEffect(() => {
    let live = true;
    (async () => {
      const h = await (await import('@/lib/atlas')).atlasAt(pick.lng, pick.lat, outline);
      let faces = first && first.d <= 60 ? first : null; // the outline may reach a road the tapped spot is far from
      if (!faces && first && outline) { const { axisDistance } = await import('@/lib/axes'); if (Math.min(...outline.map((p) => axisDistance(first.k, p[0], p[1]))) <= 45) faces = first; }
      if (!live) return;
      setHit(h);
      if (chose.current || (!h.area && !h.strip)) return;
      const z = atlasZone(h), main = z === 'th1' || z === 'th2' || z === 'tr1' ? axes.find((x) => AXIS[x.k].zone === z) : undefined;
      if (main) { setZone(z); setAx(main.k); }
      else if (z === 'tb' && !h.strip) { setZone('tb'); setAx(null); } // the sea side of the Corniche
      else if (faces && faces.k !== 'cor_gap') { setZone(AXIS[faces.k].zone); setAx(faces.k); } // the document names this road
      else { setZone(z); setAx(faces ? faces.k : null); } // the unlisted part of the Corniche: the Atlas gives the zone
    })().catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick, measured]);
  const gap = hit ? atlasGap(hit) : null;
  // central quarters where some blocks in the apartment colour are printed as existing quarters
  const mixed = hit?.area === 3 && !hit.strip && pick.lat > 21.42 && pick.lat < 21.53 && pick.lng < 39.22;
  const [area, setArea] = useState(init?.area ? String(init.area) : '');
  const [sw, setSw] = useState(init?.streetW ? String(init.streetW) : '');
  // an area stated in an ad is never replaced by our own estimate
  const stated = !!init?.area;
  useEffect(() => { if (measured?.area && !(measured.est && stated)) setArea(String(Math.round(measured.area))); }, [measured, stated]);
  // distance from the measured outline to the axis, so the person sees whether the plot reaches the road
  const [edge, setEdge] = useState<number | null>(null);
  useEffect(() => {
    if (!ax || !measured?.area) { setEdge(null); return; }
    let live = true;
    import('@/lib/axes').then(({ axisDistance }) => {
      const p = measured.pts; let m = Infinity;
      p.forEach((a0, i) => { const b0 = p[(i + 1) % p.length]; for (let j = 0; j <= 10; j++) m = Math.min(m, axisDistance(ax, a0[0] + (b0[0] - a0[0]) * j / 10, a0[1] + (b0[1] - a0[1]) * j / 10)); });
      if (live) setEdge(Math.round(m));
    });
    return () => { live = false; };
  }, [measured, ax]);
  const [copied, setCopied] = useState(false);
  const a = Number(area.replace(/[,،\s]/g, '')); const w = Number(sw.replace(/[,،\s]/g, ''));
  const rx = ax && zone === AXIS[ax].zone ? ax : null; // the road's own table applies only with the road's zone
  const r = useMemo(() => (zone && a > 0 ? plotRules(zone, a, w > 0 ? w : null, rx) : null), [zone, a, w, rx]);
  // position of the plot, for its price: what the person said it faces first, then the measured distance to the sea
  const land = useLand();
  const [coast, setCoast] = useState(Infinity);
  useEffect(() => { let live = true; import('@/lib/position').then(({ seaDistance }) => { if (live) setCoast(seaDistance(pick.lng, pick.lat)); }); return () => { live = false; }; }, [pick.lng, pick.lat]);
  const near = axes[0]?.k ?? null; // the closest main road in reach; not facing it means standing behind it
  const auto: Pos = corniche(ax) || zone === 'tb' || (!sea && coast <= 100) ? 's' : ax || w >= 40 || zone === 'th1' || zone === 'th2' || zone === 'tr1' ? 'm'
    : zone === 'tr_sa' || zone === 'tr_sf' ? 'c' : near ? 'b' : 'i';
  const [like, setLike] = useState<Pos | null>(null); // the person's own choice, when the spot reads it wrongly
  const at = like ?? auto;
  const kinds = POS.filter((k) => k === at || k === 'm' || k === 'c' || k === 'i' || (k === 'b' ? !!near : !!sea || coast <= 400));
  const road = at === 'm' ? ax ?? (like === 'm' && !corniche(near) ? near : null) : at === 'b' ? near : null;
  const own = land && pick.did ? land.d[pick.did] : undefined;
  const med = at === 'i' ? own?.deal?.med ?? null : null; // only plots inside the district have a recorded deal median
  const depth = ax ? (AXIS[ax].zone === 'th1' ? 150 : AXIS[ax].zone === 'th2' ? 100 : 75) : 0;
  const away = ax ? axes.find((x) => x.k === ax)?.d ?? null : null;
  const gmaps = `https://www.google.com/maps?q=${pick.lat.toFixed(6)},${pick.lng.toFixed(6)}`;

  return (
    <div className="ppanel pchk" role="dialog" aria-label={T('فحص قطعة أرض', 'Plot check')}>
      <button className="x" onClick={onClose} aria-label={T('إغلاق', 'Close')}>×</button>
      <div className="fchip"><i />{T('نظام البناء المصرح به', 'Permitted building system')}</div>
      <h3>{pick.district ?? T('موقع مختار', 'Selected spot')}</h3>
      <div className="pcoord" dir="ltr">{pick.lat.toFixed(5)}, {pick.lng.toFixed(5)} · <a href={gmaps} target="_blank" rel="noreferrer">Google Maps ↗</a></div>

      <label className="pf"><span>{T('نطاق الاستعمال في أطلس المخطط المحلي', 'Land-use zone in the Local Plan Atlas')}</span>
        <select value={zone ?? ''} onChange={(e) => { const z = (e.target.value || null) as ZoneKey | null; choose(z, axes.find((x) => AXIS[x.k].zone === z)?.k ?? null); }}>
          <option value="">{T('غير معروف: اختر النطاق', 'Unknown: choose the zone')}</option>
          {ZONES.map((z) => <option key={z.k} value={z.k}>{z.code} · {ar ? z.ar : z.en}</option>)}
        </select>
      </label>
      {hit && (hit.area || hit.strip) && <div className="patlas" role="status">
        <p><i style={{ background: hit.strip ? ATLAS_STRIP[hit.strip].color : ATLAS_AREA[hit.area!].color }} aria-hidden="true" /><span>{T('الأطلس يرسمها: ', 'The Atlas shows: ')}<b>{atlasText(hit, ar)}</b></span></p>
        {gap && <p>{L(gap)}</p>}
        {mixed && <p>{T('بعض المربعات القديمة في وسط جدة بهذا اللون مكتوب عليها س و، فتأكد من رمز القطعة.', 'Some old blocks in central Jeddah with this colour are printed as س و, so check the plot\u2019s code.')}</p>}
        {hit.near && <p>{T(`قربها نطاق آخر: ${ATLAS_AREA[hit.near].code} · ${ATLAS_AREA[hit.near].ar}، فتأكد إن كانت القطعة على الحد.`, `Another zone is close by: ${ATLAS_AREA[hit.near].code} · ${ATLAS_AREA[hit.near].en}. Check it if the plot is on the edge.`)}</p>}
      </div>}
      {hit && !hit.area && !hit.strip && <p className="note pz">{T('هذا الموقع بلا لون في الأطلس (شارع أو خارج اللوحات)، فاختر النطاق بنفسك.', 'This spot has no colour in the Atlas (a street, or outside its maps), so choose the zone yourself.')}</p>}
      <details className="fdet"><summary>{T('كيف عرفنا النطاق؟ وكيف أتأكد؟', 'How is the zone known, and how do I check it?')}</summary>
      <p className="note pz">{T('النطاق مقروء من ألوان خرائط أطلس المخطط المحلي (أمانة جدة، 1445هـ) بعد مطابقتها على الشوارع. الدقة نحو 10 م في أغلب المدينة، وأقل في طيبة والجنوب والمليساء (حتى 40 م)، ولا يشمل ثول. قد يكون تغيّر بعد 1445هـ، فتأكد قبل القرار من ', 'The zone is read from the colours of the Local Plan Atlas maps (Jeddah Municipality, 1445H) after matching them to the streets. It is good to about 10 m in most of the city, less in Taibah, the south and Al Mulaysa (up to 40 m), and doesn\u2019t cover Thuwal. It may have changed since 1445H, so before deciding check ')}
        <a href="https://balady.gov.sa/ar/services/urban-maps" target="_blank" rel="noreferrer">{T('الخرائط الحضرية (بلدي)', 'Balady Urban Maps')}</a>{T(' أو مستكشف جدة:', ' or in Jeddah Explorer:')}</p>
      <a className="btn ghost pdraw" href="https://smartmap.jeddah.gov.sa" target="_blank" rel="noreferrer"
        onClick={() => { navigator.clipboard?.writeText(`${pick.lat.toFixed(6)}, ${pick.lng.toFixed(6)}`).then(() => setCopied(true), () => {}); }}>
        {T('افتح مستكشف جدة وانسخ إحداثيات القطعة ↗', 'Open Jeddah Explorer and copy the plot\u2019s coordinates ↗')}</a>
      <p className="note pz" role="status">{copied ? T('نُسخت الإحداثيات. ', 'Coordinates copied. ') : ''}{T('المستكشف خريطة أمانة جدة الرسمية ويتطلب الدخول بالنفاذ الموحد. ابحث عن القطعة فيه، ثم اختر النطاق وأدخل المساحة هنا.', 'The Explorer is Jeddah Municipality\u2019s official map and needs a Nafath sign-in. Find the plot there, then choose its zone and enter its area here.')}</p>
      </details>
      {(axes.length > 0 || (pick.hints?.length ?? 0) > 0) && (
        <div className="phint">
          <b>{sea ? T('هل تطل القطعة على الكورنيش؟', 'Does the plot face the Corniche?') : T('على أي طريق تطل القطعة؟', 'Which road does the plot face?')}</b>
          {axes.map((x) => {
            const z = ZONES.find((q) => q.k === AXIS[x.k].zone)!;
            return <button key={x.k} type="button" aria-pressed={ax === x.k} onClick={() => choose(AXIS[x.k].zone, x.k)}>{T('نعم، تطل على ', 'Yes, it faces ')}{axisLabel(x.k, ar)} → {z.code} · {ar ? z.ar : z.en}</button>;
          })}
          {pick.hints?.map((h, i) => {
            const z = ZONES.find((x) => x.k === h.zone)!;
            return <button key={`h${i}`} type="button" aria-pressed={!ax && zone === h.zone} onClick={() => choose(h.zone)}>{h.road} → {z.code} · {ar ? z.ar : z.en}{h.seg ? (ar ? ` · ${h.seg}` : ' · segment only') : ''}</button>;
          })}
          {sea && <button type="button" aria-pressed={zone === 'tb'} onClick={() => choose('tb')}>{T('على البحر مباشرة بلا طريق يفصلها → ت ب · المناطق البحرية', 'Directly on the sea with no road in between → Seafront zone')}</button>}
          <button type="button" aria-pressed={!ax && zone !== 'tb'} onClick={() => choose(null)}>{T('لا، على شارع آخر', 'No, on another street')}</button>
          {away != null && <span>{T(`نقطتك على بعد نحو ${away} م من وسط الطريق. نظام المحور يشمل البلوك الأول المطل عليه بعمق ${depth} م ولا يتجاوز الشارع الموازي (${depth === 75 ? '6/1' : '5/1'}).`, `Your spot is about ${away} m from the middle of the road. The axis rule covers the first block facing it, ${depth} m deep and no further than the parallel street (${depth === 75 ? '6/1' : '5/1'}).`)}{away > depth + 25 ? T(' إن كانت القطعة تمتد حتى الطريق فالجزء الأبعد من هذا العمق يحدده الأطلس.', ' If the plot runs through to the road, the Atlas decides for the part beyond that depth.') : ''}</span>}
          {edge != null && <span>{edge <= 45 ? T(`القياس الذي رسمته يصل إلى الطريق (${edge} م من وسطه).`, `The outline you drew reaches the road (${edge} m from its middle).`) : T(`أقرب ضلع في القياس الذي رسمته يبعد ${edge} م عن وسط الطريق، فتأكد أن القطعة تطل عليه.`, `The nearest side you drew is ${edge} m from the middle of the road, so check that the plot really faces it.`)}</span>}
          <span>{T('الشوارع من OpenStreetMap والتصنيف من المادتين 5 و6.', 'Streets from OpenStreetMap; classification from Articles 5 and 6.')}</span>
        </div>
      )}
      {!axes.length && !pick.hints?.length && pick.roads && pick.roads.length > 0 && (
        <p className="note pz">{T(`الشوارع القريبة (${pick.roads.slice(0, 3).join('، ')}) ليست ضمن المحاور والشوارع التجارية المسماة في الوثيقة. فالنظام حسب نطاق القطعة.`, `Nearby streets (${pick.roads.slice(0, 3).join(', ')}) are not among the commercial axes and streets named in the document. The rules follow the plot\u2019s zone.`)}</p>
      )}
      <div className="prow">
        <label className="pf"><span>{T('مساحة الأرض م²', 'Plot area m²')}</span><input inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} placeholder="1,000" dir="ltr" /></label>
        <label className="pf"><span>{T('عرض الشارع م', 'Street width m')}</span><input inputMode="decimal" value={sw} onChange={(e) => setSw(e.target.value)} placeholder="20" dir="ltr" /></label>
      </div>

      {onDraw && (
        <button type="button" className="btn ghost pdraw" onClick={onDraw}>
          {mine === null ? T('قِس القطعة بنفسك', 'Measure the plot yourself') : mine && !mine.est ? T('عدّل قياسك أو قِس من جديد', 'Edit your measurement or measure again') : measured?.est ? T('حرّك الأركان على سور القطعة لضبط المساحة', 'Move the corners onto the plot\u2019s wall to correct the area') : measured ? T('عدّل القياس أو قِس من جديد', 'Edit the measurement or measure again') : T('قِس الأرض على صورة القمر الصناعي', 'Measure the plot on the satellite image')}
        </button>
      )}
      {noLine && !measured && <p className="note pz">{T('لا يوجد خط قطعة منفصل في هذا الموقع. قِس الأرض على الصورة أو أدخل مساحة الصك.', 'There is no separate plot line at this spot. Measure the plot on the image, or enter the deed area.')}</p>}
      {measured && (
        <div className="phint">
          {measured.area != null && <span className="mres"><b>{measured.est ? T('المساحة من خط القطعة (تقديرية)', 'Area from the plot line (estimated)') : est ? T('قياسك', 'Your measurement') : T('المساحة المقاسة', 'Measured area')}</b> <bdi dir="ltr">{measured.est ? n0(measured.area) : fmt(measured.area)}</bdi> {T('م²', 'm²')}</span>}
          <span className="mres"><b>{measured.kind === 'area' ? T('المحيط', 'Perimeter') : T('الطول', 'Length')}</b> <bdi dir="ltr">{measured.est ? n0(measured.length) : fmt(measured.length)}</bdi> {T('م', 'm')}</span>
          {measured.sides.length > 1 && <span className="mres"><b>{T('الأضلاع', 'Sides')}</b> <bdi dir="ltr">{measured.sides.map(measured.est ? (v) => v.toFixed(1) : fmt).join(' · ')}</bdi> {T('م', 'm')}</span>}
          {est?.area != null && measured.area != null && <span className="mres"><b>{T('تقديرنا من خط القطعة', 'Our estimate from the plot line')}</b> <bdi dir="ltr">{n0(est.area)}</bdi> {T('م²', 'm²')}{Math.round(measured.area) !== Math.round(est.area) && <> · {measured.area > est.area ? T('قياسك أكبر بـ', 'yours is larger by') : T('قياسك أصغر بـ', 'yours is smaller by')} <bdi dir="ltr">{n0(Math.abs(measured.area - est.area))}</bdi> {T('م²', 'm²')} (<bdi dir="ltr">{(Math.abs(measured.area / est.area - 1) * 100).toFixed(1)}%</bdi>)</>}</span>}
          {measured.kind === 'line' && measured.sides.length === 1 && <button type="button" onClick={() => setSw(String(Math.round(measured.length * 10) / 10))}>{T('استخدمه عرضاً للشارع', 'Use it as the street width')}</button>}
          <span>{measured.est ? T('الخط مقدّر من الشوارع والمباني وقد يبعد أمتاراً عن السور. اضبطه على الصورة أو أدخل مساحة الصك.', 'The line is estimated from streets and buildings and can be metres off the wall. Correct it on the image, or enter the deed area.') : T('تقديري من صورة القمر الصناعي. المساحة الرسمية في الصك أو الكروكي.', 'An estimate from the satellite image. The official area is on the deed or survey sketch.')}</span>
        </div>
      )}
      {!r ? (!zone && a > 0 ? (
        <div className="phint">
          <b>{T('النطاق غير معروف. هذا ما تسمح به الوثيقة في كل حالة:', 'The zone is unknown. This is what the document allows in each case:')}</b>
          {(['sa', 'sf', 'sfa', 'tr_sa', 'tr_sf'] as ZoneKey[]).map((k) => { const q = plotRules(k, a, w > 0 ? w : null); const z = ZONES.find((x) => x.k === k)!;
            return <button key={k} type="button" onClick={() => choose(k)}>{z.code} · {ar ? z.ar : z.en}{q.ok ? T(`: ${q.floors} طوابق · ${q.coverage}% · ${n0(q.gfa)} م²`, `: ${q.floors} floors · ${q.coverage}% · ${n0(q.gfa)} m²`) : ''}</button>; })}
        </div>
      ) : <p className="note">{T('أدخل مساحة الأرض لعرض النظام.', 'Enter the plot area to see the rules.')}</p>) : (
        <>
          {r.floors != null && (
            <div className="pgrid">
              {r.floorsMax === null ? <span><b>{T('بلا حد', 'No cap')}</b>{T(`أقصى الطوابق (${r.floors} بنسبة ${r.coverage}%)`, `max floors (${r.floors} at ${r.coverage}%)`)}</span>
                : <span><b>{r.floors}{r.floorsMax && r.floorsMax !== r.floors ? `–${r.floorsMax}` : ''}</b>{T('طوابق', 'floors')}</span>}
              <span><b>{r.coverage}%</b>{T('نسبة البناء', 'coverage')}</span>
              <span><b>{r.far ?? '–'}</b>{T('معامل مسطح البناء', 'FAR')}</span>
              <span><b>{r.gfa != null ? n0(r.gfa) : '–'}</b>{r.far != null ? T('م² محسوبة في المعامل', 'm² counted in FAR') : T('م² مسطحات', 'm² built')}</span>
            </div>
          )}
          {r.far != null && r.gfa != null && <p className="note">{L(FAR_AREA)}{r.floorsMax === null ? ` ${L(TOWER_GUIDE)}` : ''}</p>}
          {r.floors == null && r.notes[0] && <p className="note">{L(r.notes[0])}</p>}
          {r.floors != null && rx && <p className="note">{axisLabel(rx, ar)}{r.floorsText ? `: ${L(r.floorsText)}` : ''}.</p>}
          <details className="fdet"><summary>{T('تفاصيل النظام: الارتدادات والمواقف والملاحظات', 'Rule details: setbacks, parking, notes')}</summary>
          <ul className="plist">
            {r.floorsText && <li>{L(r.floorsText)}</li>}
            {r.coverageUpper != null && r.coverageUpper !== r.coverage && <li>{T(`الطوابق المتكررة حتى ${r.coverageUpper}% من مساحة الأرض.`, `Repeated floors up to ${r.coverageUpper}% of the plot.`)}</li>}
            {r.far != null && r.gfa != null && <li>{T(`المسطحات المحسوبة في المعامل = ${r.far} × ${n0(a)} م² = ${n0(r.gfa)} م².`, `Area counted in the FAR = ${r.far} × ${n0(a)} m² = ${n0(r.gfa)} m².`)}</li>}
            {r.gfaNote && <li>{L(r.gfaNote)} ≈ {n0(r.gfa)} {T('م²', 'm²')}</li>}
            {r.annex && <li>{L(r.annex)}</li>}
          </ul>
          {r.setbacks.length > 0 && <><div className="ph">{T('الارتدادات', 'Setbacks')}</div><ul className="plist">{r.setbacks.map((s, i) => <li key={i}>{L(s)}</li>)}</ul></>}
          {L(r.parking) && <><div className="ph">{T('مواقف السيارات', 'Parking')}</div><ul className="plist"><li>{L(r.parking)}</li></ul></>}
          {r.notes.length > 0 && <><div className="ph">{T('ملاحظات', 'Notes')}</div><ul className="plist">{r.notes.map((s, i) => <li key={i}>{L(s)}</li>)}</ul></>}
          </details>
          {med != null && r.gfa != null && r.gfa > 0 && <p className="note">{T(`كلفة الأرض لكل م² مسطحات مسموحة ${n0(Math.round(med * a / r.gfa))} ر.س = وسيط صفقات أراضي الحي ${n0(med)} × المساحة ÷ المسطحات.`, `Land cost per permitted m² of floor area: ${n0(Math.round(med * a / r.gfa))} SAR = district land-deal median ${n0(med)} × area ÷ floor area.`)}</p>}
        </>
      )}
      <label className="pf"><span>{T('تُقارن هذه الأرض كأنها', 'Compare this plot as')}</span>
        <select value={at} onChange={(e) => setLike(e.target.value as Pos)}>{kinds.map((k) => <option key={k} value={k}>{posName(k, ar)}</option>)}</select></label>
      <Nearby lng={pick.lng} lat={pick.lat} did={pick.did ?? null} district={pick.district} area={a > 0 ? a : null} pos={at} ax={road} ar={ar} />
      <LandPrices land={land} did={pick.did ?? null} at={at} ar={ar} />
      <a className="src src-moj" href="/data" title={DOC}><i aria-hidden="true" />{T(`المصدر: ${DOC}`, `Source: ${DOC_EN}`)}{r?.refs.length ? ` · ${r.refs.join(' · ')}` : ''}</a>
      <p className="note pz">{T('استرشادي فقط وليس إفادة رسمية. الجداول الخاصة ببعض الشوارع واللوحات التنظيمية وأنظمة المخططات المعتمدة تُقدَّم عليه.', 'Guidance only, not an official statement. Street-specific tables, Atlas panels and approved-plan rules take precedence.')}</p>
      {onOffer && <button className="btn" onClick={() => onOffer({ zone: zone ?? undefined, area: a > 0 && !(measured?.est && a === Math.round(measured.area ?? 0)) ? a : null, streetW: w > 0 ? w : null })}>{T('أضف عرضاً على هذا الموقع', 'Add an offer at this spot')}</button>}
    </div>
  );
}
