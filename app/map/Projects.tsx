'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabaseClient';
import { n0 } from '@/lib/format';

/** Developer projects selling off-plan or under construction (plus completed ones still selling), from Bayut's Jeddah projects pages. */
export type Project = {
  id: number; source: string; ext_id: string; name_ar: string; name_en: string | null; lat: number | null; lng: number | null;
  district_id: number | null; district_ar: string | null; price_from: number | null; area_from: number | null;
  status: 'under-construction' | 'completed' | 'off-plan' | null; pct: number | null; handover: string | null; start_date: string | null;
  marketer: string | null; units: string | null; descr: string | null; url: string | null; seen_at: string;
};

export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  useEffect(() => {
    let live = true;
    sb().from('projects').select('*').order('name_ar').then(({ data }) => { if (live) setProjects((data ?? []) as Project[]); });
    return () => { live = false; };
  }, []);
  return projects;
}

export const projStatus = (p: Pick<Project, 'status'>, ar: boolean) =>
  p.status === 'completed' ? (ar ? 'مكتمل ويبيع' : 'Completed, selling') : p.status === 'off-plan' ? (ar ? 'على الخارطة' : 'Off-plan') : (ar ? 'تحت الإنشاء / على الخارطة' : 'Under construction / off-plan');

const fmtDate = (d: string, ar: boolean) => {
  const [y, m] = d.split('-').map(Number);
  const q = Math.ceil(m / 3);
  return ar ? `الربع ${q} من ${y}` : `Q${q} ${y}`;
};

export function ProjectCard({ p, ar, onClose }: { p: Project; ar: boolean; onClose: () => void }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const today = new Date().toISOString().slice(0, 10);
  const late = p.status !== 'completed' && p.handover && p.handover < today;
  return (
    <div className="ppanel" role="dialog" aria-label={p.name_ar}>
      <button className="x" onClick={onClose} aria-label={T('إغلاق', 'Close')}>×</button>
      <div className="fchip proj"><i />{T('مشروع تطوير', 'Development project')} · {projStatus(p, ar)}</div>
      <h3>{ar ? p.name_ar : p.name_en || p.name_ar}</h3>
      <div className="muted" style={{ fontSize: 13 }}>{p.marketer ? T(`المطوّر / المسوّق: ${p.marketer}`, `Developer / marketer: ${p.marketer}`) : ''}{p.district_ar ? ` · ${p.district_ar}` : ''}</div>
      <div className="pgrid">
        <span><b>{p.price_from ? n0(p.price_from) : '–'}</b>{T('ر.س يبدأ من', 'SAR from')}</span>
        <span><b>{p.area_from ? n0(p.area_from) : '–'}</b>{T('م² تبدأ من', 'm² from')}</span>
        <span><b>{p.pct != null ? `${n0(p.pct)}%` : '–'}</b>{T('نسبة الإنجاز', 'Completion')}</span>
        <span><b>{p.handover ? fmtDate(p.handover, ar) : '–'}</b>{T('التسليم المعلن', 'Stated handover')}</span>
      </div>
      {late && <p className="note down">{T('موعد التسليم المعلن قد مضى والمشروع ما زال معروضاً على أنه تحت الإنشاء. تحقق من المطوّر.', 'The stated handover date has passed while the project is still listed as under construction. Check with the developer.')}</p>}
      <ul className="plist">
        {p.units && <li>{T('الوحدات', 'Units')}: {p.units}</li>}
        <li className="muted">{T('الموقع: النقطة التي حددها المسوّق في صفحة المشروع', 'Location: the point the marketer set on the project page')}</li>
        <li className="muted">{T('"يبدأ من" هو أقل سعر وأصغر مساحة معلنة، وقد لا يكونان للوحدة نفسها، لذلك لا نحسب منهما سعر المتر.', '"From" figures are the lowest advertised price and smallest area; they may not belong to the same unit, so no SAR/m² is derived.')}</li>
      </ul>
      {p.descr && <p className="onotes">{p.descr.replace(/\s+/g, ' ').trim()}</p>}
      {p.url && <a className="btn" href={p.url} target="_blank" rel="noreferrer">{T('فتح المشروع ووحداته في بيوت ↗', 'Open project units on Bayut ↗')}</a>}
      <a className="src src-asm" href={p.url ?? undefined} target="_blank" rel="noreferrer"><i aria-hidden="true" />{T(`المصدر: صفحة المشاريع الجديدة في بيوت، آخر تحديث ${p.seen_at.slice(0, 10)}`, `Source: Bayut new projects, updated ${p.seen_at.slice(0, 10)}`)}</a>
    </div>
  );
}
