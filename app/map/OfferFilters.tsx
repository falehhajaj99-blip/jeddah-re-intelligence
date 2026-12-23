'use client';
import { useState } from 'react';
import { areaDoubt } from './Offers';
import type { Offer } from './Offers';

/** What the offers map shows. `types` empty = everything; 'proj' = developer projects. */
export type OfferFilter = { types: string[]; pMin: number | null; pMax: number | null; aMin: number | null; aMax: number | null };
export const NO_FILTER: OfferFilter = { types: [], pMin: null, pMax: null, aMin: null, aMax: null };

const within = (v: number | null | undefined, lo: number | null, hi: number | null) => (lo == null && hi == null) || (!!v && (lo == null || v >= lo) && (hi == null || v <= hi));
/** An ad without a price (or with an impossible area) cannot satisfy a price (or area) range, so it is left out of it. */
export const matchesFilter = (o: Pick<Offer, 'ptype' | 'price_sar' | 'area_m2'>, type: string, f: OfferFilter) =>
  (!f.types.length || f.types.includes(type)) && within(o.price_sar, f.pMin, f.pMax) && within(f.aMin == null && f.aMax == null ? 1 : areaDoubt(o) ? null : o.area_m2, f.aMin, f.aMax);
/** Projects give a "from" price and size only, so they are tested on those. */
export const projectMatches = (p: { price_from?: number | null; area_from?: number | null }, f: OfferFilter) =>
  (!f.types.length || f.types.includes('proj')) && within(p.price_from, f.pMin, f.pMax) && within(p.area_from, f.aMin, f.aMax);

const PRICES = [250e3, 400e3, 500e3, 600e3, 750e3, 1e6, 1.5e6, 2e6, 3e6, 5e6, 10e6, 20e6, 50e6];
const AREAS = [100, 150, 200, 300, 400, 500, 750, 1000, 2000, 5000, 10000];
const nf = (v: number) => v.toLocaleString('en-US');

type T = { k: string; c: string; f: string; ars: string; ens: string };
export default function OfferFilters({ ar, types, counts, projects, value: v, onChange, shown, noPin }: {
  ar: boolean; types: T[]; counts: Record<string, number>; projects: number; value: OfferFilter; onChange: (v: OfferFilter) => void; shown: number; noPin: number;
}) {
  const [open, setOpen] = useState(false);
  const L = (a: string, e: string) => (ar ? a : e);
  // from "all", a tap shows only that type; further taps add or remove types
  const toggle = (k: string) => onChange({ ...v, types: v.types.includes(k) ? v.types.filter((x) => x !== k) : [...v.types, k] });
  const ranges = (v.pMin != null || v.pMax != null ? 1 : 0) + (v.aMin != null || v.aMax != null ? 1 : 0);
  const price = (n: number) => (n >= 1e6 ? `${n / 1e6} ${L('مليون', 'M')}` : `${n / 1e3} ${L('ألف', 'K')}`);
  const sel = (key: 'pMin' | 'pMax' | 'aMin' | 'aMax', opts: number[], fmt: (n: number) => string, any: string, label: string) => (
    <select aria-label={label} value={v[key] ?? ''} onChange={(e) => {
      const n = e.target.value ? Number(e.target.value) : null; const next = { ...v, [key]: n };
      // keep the range the right way round
      if (key === 'pMin' && n && v.pMax && v.pMax <= n) next.pMax = null; if (key === 'pMax' && n && v.pMin && v.pMin >= n) next.pMin = null;
      if (key === 'aMin' && n && v.aMax && v.aMax <= n) next.aMax = null; if (key === 'aMax' && n && v.aMin && v.aMin >= n) next.aMin = null;
      onChange(next);
    }}>
      <option value="">{any}</option>{opts.map((n) => <option key={n} value={n}>{fmt(n)}</option>)}
    </select>
  );
  return (
    <>
      <div className="ofbar" role="group" aria-label={L('نوع العقار', 'Property type')}>
        <button type="button" className={`ofbtn${ranges ? ' has' : ''}`} aria-expanded={open} onClick={() => setOpen((x) => !x)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>{L('السعر والمساحة', 'Price & size')}{ranges > 0 && <b>{ranges}</b>}
        </button>
        <button type="button" aria-pressed={!v.types.length} onClick={() => onChange({ ...v, types: [] })}>{L('الكل', 'All')}</button>
        {types.map((t) => {
          const on = v.types.includes(t.k); if (!counts[t.k] && !on) return null;
          return (
            <button key={t.k} type="button" aria-pressed={on} onClick={() => toggle(t.k)} style={on ? { background: t.c, color: t.f, borderColor: t.c } : undefined}>
              <i style={{ background: t.c }} />{ar ? t.ars : t.ens}<small>{nf(counts[t.k] ?? 0)}</small>
            </button>
          );
        })}
        {projects > 0 && (
          <button type="button" className="pj" aria-pressed={v.types.includes('proj')} onClick={() => toggle('proj')}>
            <i />{L('مشاريع على الخارطة', 'Off-plan projects')}<small>{nf(projects)}</small>
          </button>
        )}
      </div>
      {open && (
        <div className="ofpop" role="dialog" aria-label={L('السعر والمساحة', 'Price and size')}>
          <div className="oft">{L('السعر (ر.س)', 'Price (SAR)')}</div>
          <div className="ofr">{sel('pMin', PRICES, price, L('من أي سعر', 'Any minimum'), L('أقل سعر', 'Minimum price'))}{sel('pMax', PRICES, price, L('إلى أي سعر', 'Any maximum'), L('أعلى سعر', 'Maximum price'))}</div>
          <div className="oft">{L('المساحة (م²)', 'Area (m²)')}</div>
          <div className="ofr">{sel('aMin', AREAS, nf, L('من أي مساحة', 'Any minimum'), L('أقل مساحة', 'Minimum area'))}{sel('aMax', AREAS, nf, L('إلى أي مساحة', 'Any maximum'), L('أعلى مساحة', 'Maximum area'))}</div>
          {noPin > 0 && <p>{L(`${nf(noPin)} عرضاً آخر بلا موقع في إعلانه، تجده في صفحة العروض.`, `${nf(noPin)} more ads give no location; see the offers page.`)}</p>}
          <div className="ofr">
            <button type="button" className="btn" onClick={() => setOpen(false)}>{L(`عرض ${nf(shown)}`, `Show ${nf(shown)}`)}</button>
            <button type="button" className="btn ghost" onClick={() => onChange(NO_FILTER)}>{L('مسح الفلاتر', 'Clear')}</button>
          </div>
        </div>
      )}
    </>
  );
}
