'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { PROPERTY_TYPES } from '@/lib/db';
import PlaceSearch, { findPlace, placeMessage, type Found } from '@/components/PlaceSearch';
import { looksLikePlace } from '@/lib/place';

type D = { id: number; name_ar: string; name_en: string | null };
type F = Record<string, string>;

// Arabic-insensitive matching: alef/taa marbuta/yaa variants, "حي" prefix, case.
const keyOf = (o: F) => JSON.stringify(Object.entries(o).filter(([, v]) => v).sort());
const norm = (s: string) => s.toLowerCase().replace(/^حي\s+/, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\s\-'’ـ]+/g, '').trim();

export default function FilterBar({ districts, init, ar, dataEnd, defaultFrom }: { districts: D[]; init: F; ar: boolean; dataEnd: string; defaultFrom: string }) {
  const router = useRouter(); const path = usePathname();
  const [f, setF] = useState<F>(init);
  const [qtext, setQtext] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [more, setMore] = useState(() => ['type', 'min', 'max', 'pmin', 'pmax', 'vmin', 'vmax', 'ref'].some((k) => init[k]));
  const [pending, start] = useTransition();
  const first = useRef(true);
  const T = (a: string, e: string) => (ar ? a : e);

  const byId = useMemo(() => new Map(districts.map((d) => [String(d.id), d])), [districts]);
  const sel = (f.district ?? '').split(',').filter((x) => byId.has(x));
  const name = (d: D) => (ar ? d.name_ar : d.name_en ?? d.name_ar);
  const matches = useMemo(() => {
    const n = norm(qtext); if (!n) return [];
    return districts.filter((d) => !sel.includes(String(d.id)) && (norm(d.name_ar).includes(n) || norm(d.name_en ?? '').includes(n)))
      .sort((a, b) => Number(!norm(a.name_ar).startsWith(n)) - Number(!norm(b.name_ar).startsWith(n))).slice(0, 8);
  }, [qtext, districts, sel]);

  // follow the address when it changes from outside (chips, suggestions, back button)
  const initKey = keyOf(init);
  const fKey = useRef(initKey);
  useEffect(() => { if (initKey !== fKey.current) { fKey.current = initKey; first.current = true; setF(init); } }, [initKey]);

  // apply filters shortly after the user stops typing
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    fKey.current = keyOf(f);
    const t = setTimeout(() => {
      const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
      start(() => router.replace(`${path}?${p.toString()}`, { scroll: false }));
    }, 450);
    return () => clearTimeout(t);
  }, [f, path, router]);

  const set = (k: string, v: string) => setF((o) => ({ ...o, [k]: v }));
  const addD = (id: number) => { set('district', [...sel, String(id)].join(',')); setQtext(''); setHi(0); };
  // deeds carry no position, only a district: a searched spot selects the district it lies in
  const [placeMsg, setPlaceMsg] = useState<string | null>(null);
  const onPlace = (p: Found) => {
    const d = p.district && byId.get(String(p.district.id));
    if (!d) { setPlaceMsg(T('الموقع خارج حدود الأحياء المتوفرة لدينا. اختر الحي بالاسم.', 'This spot is outside the district boundaries we have. Pick the district by name.')); return; }
    if (!sel.includes(String(d.id))) addD(d.id); else setQtext('');
    setPlaceMsg(T(`الموقع في ${name(d)}. الصفقات المسجلة لا تحمل موقع القطعة، فالنتائج لكل الحي.`, `The spot is in ${name(d)}. Recorded deals carry no plot position, so results cover the whole district.`));
  };
  const goPlace = async () => {
    const text = qtext; setPlaceMsg(T('جارٍ البحث عن الموقع…', 'Finding the location…'));
    const r = await findPlace(text, 'auto', ar);
    if ('error' in r) setPlaceMsg(placeMessage(r.error, ar)); else onPlace(r.places[0]);
  };
  const rmD = (id: string) => set('district', sel.filter((x) => x !== id).join(','));
  const classes = (f.cls ?? '').split(',').filter(Boolean);
  const togC = (c: string) => set('cls', classes.includes(c) ? classes.filter((x) => x !== c).join(',') : [...classes, c].join(','));

  const end = new Date(dataEnd);
  const back = (months: number) => { const d = new Date(end); d.setMonth(d.getMonth() - months); return d.toISOString().slice(0, 10); };
  const datePresets: [string, string, string][] = [
    [T('آخر 3 أشهر', 'Last 3 months'), back(3), ''], [T('آخر 12 شهراً', 'Last 12 months'), back(12), ''],
    ...[0, 1, 2].map((k): [string, string, string] => { const y = String(end.getFullYear() - k); return [y, `${y}-01-01`, `${y}-12-31`]; }), [T('الكل', 'All'), '2021-01-01', ''],
  ];
  const areaPresets: [string, string, string][] = [['< 500', '', '500'], ['500–1,000', '500', '1000'], ['1,000–5,000', '1000', '5000'], ['5,000–20,000', '5000', '20000'], ['20,000+', '20000', '']];
  const active = Object.entries(f).filter(([k, v]) => v && k !== 'from').length + (f.from && f.from !== defaultFrom ? 1 : 0);
  const types = (f.type ?? '').split(',').filter(Boolean);
  const typeEn: Record<string, string> = { 'قطعة أرض': 'Land plot', 'شقة': 'Apartment', 'فيلا': 'Villa', 'بيت': 'House', 'معرض/محل': 'Shop / showroom', 'مركز تجاري': 'Shopping centre', 'مرفق': 'Facility', 'أرض زراعية': 'Farmland' };
  const togT = (t: string) => {
    const next = types.includes(t) ? types.filter((x) => x !== t) : [...types, t];
    setF((o) => {
      const n: F = { ...o, type: next.join(",") };
      // property type is only recorded in MoJ files for Q1-Q3 2023: move the period there
      if (next.length && (!o.from || o.from > '2023-09-30' || (o.to && o.to < '2023-01-01'))) { n.from = '2023-01-01'; n.to = '2023-09-30'; }
      return n;
    });
  };
  const clsL: [string, string][] = [['residential', T('سكني', 'Residential')], ['commercial', T('تجاري', 'Commercial')], ['agricultural', T('زراعي', 'Agricultural')]];

  return (
    <section className="card fbar" aria-busy={pending}>
      <div className="fgrid main">
        <div className="ffield fwide">
          <span className="flab">{T('الحي', 'District')} <span className="muted">{T('(اكتب اسم حي أو أكثر)', '(type one or more)')}</span></span>
          <div className="combo" onClick={() => document.getElementById('dq')?.focus()}>
            {sel.map((id) => (
              <span key={id} className="chip">{name(byId.get(id)!)}<button type="button" onClick={(e) => { e.stopPropagation(); rmD(id); }} aria-label={T('إزالة', 'Remove')}>×</button></span>
            ))}
            <input id="dq" value={qtext} autoComplete="off" placeholder={sel.length ? T('أضف حياً آخر…', 'Add another…') : T('مثال: الروضة، الزهراء', 'e.g. Al Rawdah, Al Zahra')}
              onChange={(e) => { setQtext(e.target.value); setOpen(true); setHi(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setHi((v) => Math.min(matches.length - 1, v + 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((v) => Math.max(0, v - 1)); }
                else if (e.key === 'Enter') { e.preventDefault(); if (looksLikePlace(qtext)) goPlace(); else if (matches[hi]) addD(matches[hi].id); }
                else if (e.key === 'Backspace' && !qtext && sel.length) rmD(sel[sel.length - 1]);
              }} />
            {open && matches.length > 0 && (
              <ul className="suggest" role="listbox">
                {matches.map((d, i) => (
                  <li key={d.id}><button type="button" aria-selected={i === hi} onMouseDown={(e) => { e.preventDefault(); addD(d.id); }}>
                    <span>{d.name_ar}</span><span className="muted">{d.name_en ?? ''}</span>
                  </button></li>
                ))}
              </ul>
            )}
            {open && looksLikePlace(qtext) && <ul className="suggest"><li><button type="button" onMouseDown={(e) => { e.preventDefault(); goPlace(); }}><span>{T('ابحث في حي هذا الموقع', 'Search the district of this location')}</span></button></li></ul>}
            {open && qtext && matches.length === 0 && !looksLikePlace(qtext) && <div className="suggest nores">{T('لا يوجد حي بهذا الاسم', 'No district by that name')}</div>}
          </div>
          <PlaceSearch ar={ar} onPlace={onPlace} suggest={false} />
          {placeMsg && <p className="note" role="status" style={{ margin: 0 }}>{placeMsg}</p>}
        </div>

        <div className="ffield">
          <span className="flab">{T('التصنيف', 'Class')}</span>
          <div className="pills">{clsL.map(([k, l]) => <button key={k} type="button" aria-pressed={classes.includes(k)} onClick={() => togC(k)}>{l}</button>)}</div>
        </div>

        <div className="ffield">
          <span className="flab">{T('الفترة', 'Period')}</span>
          <div className="pills">{datePresets.map(([l, a, b]) => <button key={l} type="button" aria-pressed={(f.from ?? '') === a && (f.to ?? '') === b} onClick={() => setF((o) => ({ ...o, from: a, to: b }))}>{l}</button>)}</div>
        </div>
      </div>

      {more && (
        <div className="fgrid adv">
        <div className="ffield ftypes">
          <span className="flab">{T('نوع العقار', 'Property type')}</span>
          <div className="pills">{PROPERTY_TYPES.map((t) => <button key={t} type="button" aria-pressed={types.includes(t)} onClick={() => togT(t)}>{ar ? t : typeEn[t]}</button>)}</div>
          {types.length > 0 && <span className="note">{T('وزارة العدل سجّلت نوع العقار فقط في صفقات الربع الأول إلى الثالث من 2023، لذا ضُبطت الفترة عليها. التصنيف (سكني/تجاري/زراعي) متاح لكل السنوات.', 'MoJ recorded property type only for deals in Q1–Q3 2023, so the period was set to that. Class (residential/commercial/agricultural) is available for every year.')}</span>}
        </div>

        <div className="ffield">
          <span className="flab">{T('المساحة م²', 'Area m²')}</span>
          <div className="pair">
            <input inputMode="numeric" placeholder={T('من', 'Min')} value={f.min ?? ''} onChange={(e) => set('min', e.target.value.replace(/[^\d]/g, ''))} />
            <span>–</span>
            <input inputMode="numeric" placeholder={T('إلى', 'Max')} value={f.max ?? ''} onChange={(e) => set('max', e.target.value.replace(/[^\d]/g, ''))} />
          </div>
          <div className="pills sm" dir="ltr">{areaPresets.map(([l, a, b]) => <button key={l} type="button" aria-pressed={(f.min ?? '') === a && (f.max ?? '') === b} onClick={() => setF((o) => ({ ...o, min: a, max: b }))}>{l}</button>)}</div>
        </div>
          <div className="ffield">
            <span className="flab">{T('من تاريخ إلى تاريخ', 'Exact dates')}</span>
          <div className="pair">
            <input type="date" value={f.from ?? ''} onChange={(e) => set('from', e.target.value)} aria-label={T('من تاريخ', 'From')} />
            <span>–</span>
            <input type="date" value={f.to ?? ''} onChange={(e) => set('to', e.target.value)} aria-label={T('إلى تاريخ', 'To')} />
          </div>
          <span className="note">{T(`آخر صفقة متاحة: ${dataEnd}. وزارة العدل تنشر كل ربع سنة.`, `Latest deal available: ${dataEnd}. MoJ publishes quarterly.`)}</span>
          </div>
          <div className="ffield">
            <span className="flab">{T('سعر المتر ر.س/م²', 'Price SAR/m²')}</span>
            <div className="pair">
              <input inputMode="numeric" placeholder={T('من', 'Min')} value={f.pmin ?? ''} onChange={(e) => set('pmin', e.target.value.replace(/[^\d]/g, ''))} />
              <span>–</span>
              <input inputMode="numeric" placeholder={T('إلى', 'Max')} value={f.pmax ?? ''} onChange={(e) => set('pmax', e.target.value.replace(/[^\d]/g, ''))} />
            </div>
          </div>
          <div className="ffield">
            <span className="flab">{T('قيمة الصفقة (مليون ر.س)', 'Deal value (SAR m)')}</span>
            <div className="pair">
              <input inputMode="decimal" placeholder={T('من', 'Min')} value={f.vmin ?? ''} onChange={(e) => set('vmin', e.target.value.replace(/[^\d.]/g, ''))} />
              <span>–</span>
              <input inputMode="decimal" placeholder={T('إلى', 'Max')} value={f.vmax ?? ''} onChange={(e) => set('vmax', e.target.value.replace(/[^\d.]/g, ''))} />
            </div>
          </div>
          <div className="ffield">
            <span className="flab">{T('رقم الصك', 'Deed number')}</span>
            <input inputMode="numeric" placeholder={T('اكتب أول الأرقام', 'Type the first digits')} value={f.ref ?? ''} onChange={(e) => set('ref', e.target.value.replace(/[^\d]/g, ''))} />
          </div>
        </div>
      )}

      <div className="fbot">
        <button type="button" className="btn ghost" onClick={() => setMore((v) => !v)} aria-expanded={more}>{more ? T('فلاتر أقل', 'Fewer filters') : T('فلاتر أكثر: المساحة، التاريخ، السعر، النوع، رقم الصك', 'More filters: size, dates, price, type, deed no.')}</button>
        {active > 0 && <button type="button" className="btn ghost" onClick={() => { setF({ from: defaultFrom }); setQtext(''); }}>{T('مسح الكل', 'Clear all')} ({active})</button>}
        <span className="fstatus">{pending ? <><span className="spin dark" />{T('جارٍ التحديث…', 'Updating…')}</> : T('تُطبَّق الفلاتر تلقائياً', 'Filters apply as you type')}</span>
      </div>
    </section>
  );
}
