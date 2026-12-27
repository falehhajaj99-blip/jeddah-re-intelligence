'use client';
import { useState } from 'react';
import { appraise, withScenario, type Inputs, type Scenario } from '@/lib/feasibility';
import Src from '@/components/Src';
import LandPrices from '@/components/LandPrices';
import { posName, type LandData, type Pos } from '@/lib/landPrices';
import More from '@/components/More';

const pct = (v: number | null) => (v == null ? 'n/a' : `${(v * 100).toFixed(1)}%`);
const m = (v: number) => (v / 1e6).toFixed(1);
const n = (v: number) => Math.round(v).toLocaleString('en-US');

export default function FeasClient({ init, ar, district, land, did }: { init: Inputs; ar: boolean; district?: string; land?: LandData | null; did?: number | null }) {
  const [p, setP] = useState<Inputs>(init);
  const [at, setAt] = useState<Pos>('i');
  // the district median does not price a frontage plot, so its land price starts empty
  const place = (k: Pos) => { setAt(k); setP((o) => ({ ...o, land: k === 'i' ? init.land : 0 })); };
  const ready = p.land > 0;
  const [sc, setSc] = useState<Scenario>('base');
  const x = withScenario(p, sc); const o = appraise(x);
  const fields: [keyof Inputs, string, string][] = ar ? [
    ['area', 'مساحة الأرض م²', '1'], ['land', 'سعر الأرض ر.س/م²', '1'], ['far', 'معامل البناء', '0.1'], ['eff', 'نسبة المساحة القابلة للبيع %', '1'],
    ['build', 'تكلفة البناء ر.س/م²', '1'], ['soft', 'الأتعاب والتكاليف غير المباشرة %', '1'], ['price', 'سعر البيع ر.س/م²', '1'], ['mkt', 'التسويق والبيع %', '0.5'],
    ['ltc', 'التمويل % من تكلفة البناء', '1'], ['rate', 'معدل الفائدة %', '0.1'], ['months', 'مدة المشروع بالأشهر', '1'], ['disc', 'معدل الخصم %', '0.5'],
  ] : [
    ['area', 'Plot area, m²', '1'], ['land', 'Land price, SAR/m²', '1'], ['far', 'Floor-area ratio', '0.1'], ['eff', 'Saleable share of GFA, %', '1'],
    ['build', 'Build cost, SAR/m² GFA', '1'], ['soft', 'Fees and soft costs, %', '1'], ['price', 'Sale price, SAR/m²', '1'], ['mkt', 'Sales and marketing, %', '0.5'],
    ['ltc', 'Debt, % of build costs', '1'], ['rate', 'Interest rate, %/yr', '0.1'], ['months', 'Programme, months', '1'], ['disc', 'Discount rate, %/yr', '0.5'],
  ];
  const grid: [string, number][] = [['+10%', 1.1], [ar ? 'الأساس' : 'Base', 1], ['−10%', 0.9]];
  const items: [string, number][] = [[ar ? 'الأرض والضريبة' : 'Land and transaction tax', o.landC], [ar ? 'البناء' : 'Construction', o.hard], [ar ? 'الأتعاب' : 'Fees and soft costs', o.soft], [ar ? 'الاحتياطي 5%' : 'Contingency, 5%', o.cont], [ar ? 'التسويق' : 'Sales and marketing', o.mkt], [ar ? 'فوائد التمويل' : 'Finance interest', o.interest]];
  const mx = Math.max(...items.map((i) => i[1]));
  const S: [Scenario, string][] = [['conservative', ar ? 'متحفظ' : 'Conservative'], ['base', ar ? 'أساسي' : 'Base'], ['optimistic', ar ? 'متفائل' : 'Optimistic']];
  const MAIN: (keyof Inputs)[] = ['area', 'land', 'build', 'price'];
  const field = ([k, l, step]: [keyof Inputs, string, string]) => <label key={k} className="f">{l}<input type="number" step={step} value={k === 'land' && !p.land ? '' : p[k]} placeholder={k === 'land' ? (ar ? 'سعر موثّق' : 'documented price') : undefined} onChange={(e) => setP({ ...p, [k]: Number(e.target.value) || 0 })} /></label>;
  return (
    <>
      <header style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
        <div><div className="eyebrow">{ar ? 'دراسة الجدوى' : 'Financial feasibility'}</div><h1>{ar ? `جدوى مشروع تطوير سكني${district ? ` · ${district}` : ''}` : `Residential development${district ? ` · ${district}` : ''}`}</h1><p className="sub">{ar ? 'تحليل أولي. غيّر أي افتراض وتتحدث النتائج فوراً.' : 'Preliminary analysis. Change any assumption and every result updates.'}</p></div>
        <div className="seg" role="group" aria-label="Scenario">{S.map(([k, l]) => <button key={k} aria-pressed={sc === k} onClick={() => setSc(k)}>{l}</button>)}</div>
      </header>
      <div className="row">
        <section className="card" style={{ flex: '1 1 320px' }}>
          <div className="eyebrow">{ar ? 'الافتراضات' : 'Assumptions'}</div>
          <div className="pf"><span>{ar ? 'موقع الأرض' : 'Plot position'}</span><div className="pills sm">{(['i', 'm', 's'] as Pos[]).map((k) => <button key={k} type="button" aria-pressed={at === k} onClick={() => place(k)}>{posName(k, ar)}</button>)}</div></div>
          <div className="fgrid2">{fields.filter(([k]) => MAIN.includes(k)).map(field)}</div>
          <More id="f-inputs" title={ar ? 'افتراضات أخرى' : 'Other assumptions'} hint={ar ? `${fields.length - MAIN.length} خانات` : `${fields.length - MAIN.length} fields`}><div className="fgrid2">{fields.filter(([k]) => !MAIN.includes(k)).map(field)}</div></More>
          {land && did ? <LandPrices land={land} did={did} at={at} ar={ar} open={at !== 'i'} /> : null}
          <More id="f-src" title={ar ? 'مصدر هذه الافتراضات' : 'Where these come from'}>
          <Src k="asm" ar={ar} how={ar ? 'عدا سعر الأرض: وسيط صفقات الأراضي في الحي من صكوك وزارة العدل' : 'except land price: median of the district\'s land deals, Ministry deeds'} />
          <p className="note">{ar ? 'سعر الأرض الافتراضي وسيط صفقات أراضي الحي في آخر أربعة أرباع متاحة (وزارة العدل)، أو وسيط كل صفقاته إن قلّت صفقات الأراضي. معامل البناء والتكاليف وسعر البيع والتمويل افتراضات توضيحية (درجة D) حتى ترخيص بيانات الأنظمة والتكاليف.' : 'Default land price is the median of the district’s land deals (all deals where land deals are few) over the latest 12 months available, from MoJ deeds. FAR, costs, sale price and finance are illustrative (Grade D) until zoning and cost data are licensed.'}</p></More>
       </section>
        {!ready ? <section className="card" style={{ flex: '999 1 520px' }}><strong>{ar ? 'اكتب سعر الأرض لعرض النتائج' : 'Enter the land price to see results'}</strong><p className="note">{ar ? 'لا يوجد سعر صفقات موثّق للأراضي على البحر أو الكورنيش أو الشوارع الرئيسية، ووسيط الحي لا يمثلها. اكتب سعراً من صفقة موثّقة أو تقرير مقيّم معتمد.' : 'There is no documented deal price for plots on the sea, the Corniche or a main street, and the district median does not represent them. Enter a price from a documented deal or a certified valuer\u2019s report.'}</p></section> :
        <section style={{ flex: '999 1 520px', display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <div className="grid3">
            <div className="card kpi hero1"><span className="l">{ar ? 'العائد الداخلي على الملكية' : 'Equity IRR'}</span><span className="v">{pct(o.eirr)}</span><span className="l">{ar ? 'للمشروع' : 'Project'} {pct(o.pirr)}</span></div>
            <div className="card kpi"><span className="l">{ar ? 'الربح على التكلفة' : 'Profit on cost'}</span><span className="v">{((o.profit / o.cost) * 100).toFixed(1)}%</span><span className="l">SAR {m(o.profit)}m</span></div>
            <div className="card kpi"><span className="l">{ar ? 'صافي القيمة الحالية' : 'Project NPV'}</span><span className="v">{m(o.npv)}</span><span className="l">SAR m @ {p.disc}%</span></div>
          </div>
          <div className="mores">
          <More id="f-more" title={ar ? 'مؤشرات أخرى' : 'More measures'} hint={`${o.em.toFixed(2)}x`}><div className="grid3 inner">
            <div className="card kpi"><span className="l">{ar ? 'مضاعف رأس المال' : 'Equity multiple'}</span><span className="v" style={{ fontSize: 22 }}>{o.em.toFixed(2)}x</span></div>
            <div className="card kpi"><span className="l">{ar ? 'القيمة المتبقية للأرض @ هامش 20%' : 'Residual land value @ 20% margin'}</span><span className="v" style={{ fontSize: 22 }}>{n(o.rlv)}</span><span className="l">SAR/m²</span></div>
            <div className="card kpi"><span className="l">{ar ? 'سعر التعادل' : 'Break-even sale price'}</span><span className="v" style={{ fontSize: 22 }}>{n(o.be)}</span><span className="l">SAR/m²</span></div>
          </div></More>
          <More id="f-budget" title={ar ? 'ميزانية التطوير، مليون ر.س' : 'Development budget, SAR m'} hint={`SAR ${m(o.cost)}m`}>
            {items.map(([l, v]) => <div key={l} style={{ display: 'grid', gridTemplateColumns: '170px minmax(0,1fr) 60px', gap: 10, alignItems: 'center', fontSize: 13 }}><span>{l}</span><div className="bar"><span style={{ width: `${(v / mx) * 100}%` }} /></div><span style={{ textAlign: 'end' }}>{m(v)}</span></div>)}
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--line)', paddingTop: 10, fontWeight: 600, fontSize: 13.5 }}><span>{ar ? 'القيمة الإجمالية للتطوير' : 'Gross development value'} SAR {m(o.gdv)}m</span><span>{ar ? 'إجمالي التكلفة' : 'Total cost'} SAR {m(o.cost)}m</span></div>
          </More>
          <More id="f-sens" title={ar ? 'الحساسية: العائد الداخلي على الملكية حسب سعر البيع وتكلفة البناء' : 'Sensitivity: equity IRR by sale price and build cost'} hint={ar ? 'ماذا لو تغيّر السعر أو التكلفة؟' : 'What if price or cost changes?'}>
            <table className="t"><thead><tr><th>{ar ? 'سعر البيع \\ تكلفة البناء' : 'Sale price \\ Build cost'}</th><th className="num">−10%</th><th className="num">{ar ? 'الأساس' : 'Base'}</th><th className="num">+10%</th></tr></thead>
              <tbody>{grid.map(([l, pf]) => <tr key={l}><th style={{ fontWeight: 500 }}>{l}</th>{[0.9, 1, 1.1].map((cf) => <td key={cf} className="num" style={pf === 1 && cf === 1 ? { background: 'var(--teal-l)', fontWeight: 600 } : undefined}>{pct(appraise({ ...x, price: x.price * pf, build: x.build * cf }).eirr)}</td>)}</tr>)}</tbody></table>
          </More>
          </div>
          <p className="note">{ar ? 'تحليل استثماري أولي للفرز فقط. ليس تقييماً معتمداً ولا استشارة مالية منظمة.' : 'Preliminary investment analysis for screening only. Not a certified valuation and not regulated financial advice.'}</p>
        </section>}
      </div>
    </>
  );
}
