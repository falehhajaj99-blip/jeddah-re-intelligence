'use client';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { looksLikePlace } from '@/lib/place';
import PlaceSearch from './PlaceSearch';

type Item = { label: string; hint: string; href: string; kw: string };

export default function CommandPalette({ pages, districts, ar }: { pages: { href: string; label: string }[]; districts: { id: number; name_ar: string; name_en: string | null }[]; ar: boolean }) {
  const [open, setOpen] = useState(false);
  const [qs, setQs] = useState('');
  const [i, setI] = useState(0);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === 'Escape') setOpen(false);
      if (e.key === '/' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); setOpen(true); }
    };
    const o = () => setOpen(true);
    window.addEventListener('keydown', k); window.addEventListener('open-search', o);
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('open-search', o); };
  }, []);
  useEffect(() => { if (open) { setQs(''); setI(0); setTimeout(() => input.current?.focus(), 10); } }, [open]);

  const all = useMemo<Item[]>(() => [
    ...pages.map((p) => ({ label: p.label, hint: ar ? 'صفحة' : 'Page', href: p.href, kw: p.label.toLowerCase() })),
    ...districts.flatMap((d) => {
      const n = ar ? d.name_ar : d.name_en ?? d.name_ar; const kw = `${d.name_ar} ${(d.name_en ?? '').toLowerCase()}`;
      return [
        { label: n, hint: ar ? 'الحي على الخريطة' : 'District on map', href: `/map?d=${d.id}`, kw },
        { label: n, hint: ar ? 'الصفقات المقارنة' : 'Comparables', href: `/transactions?district=${d.id}`, kw },
      ];
    }),
  ], [pages, districts, ar]);
  const s = qs.trim().toLowerCase();
  const res = looksLikePlace(qs) ? [{ label: ar ? 'اعرض هذا الموقع على الخريطة' : 'Show this location on the map', hint: ar ? 'الخريطة' : 'Map', href: `/map?place=${encodeURIComponent(qs.trim())}`, kw: '' }] : (s ? all.filter((x) => x.kw.includes(s) || x.label.toLowerCase().includes(s)) : all.slice(0, pages.length)).slice(0, 12);
  const go = (x?: Item) => { if (!x) return; setOpen(false); router.push(x.href); };

  return (
    <>
      <button className="cmdbtn" onClick={() => setOpen(true)} aria-label={ar ? 'بحث سريع' : 'Quick search'}><Icon n="search" size={18} />
        <span>{ar ? 'بحث سريع…' : 'Quick search…'}</span><kbd>Ctrl K</kbd>
      </button>
      {open && (
        <div className="cmdback" onClick={() => setOpen(false)}>
          <div className="cmd" role="dialog" aria-modal="true" aria-label={ar ? 'بحث' : 'Search'} onClick={(e) => e.stopPropagation()}>
            <input ref={input} value={qs} placeholder={ar ? 'اكتب اسم حي أو صفحة…' : 'Type a district or page…'}
              onChange={(e) => { setQs(e.target.value); setI(0); }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setI((v) => Math.min(res.length - 1, v + 1)); }
                if (e.key === 'ArrowUp') { e.preventDefault(); setI((v) => Math.max(0, v - 1)); }
                if (e.key === 'Enter') go(res[i]);
              }} />
            <ul>
              {res.map((x, k) => (
                <li key={x.href}><button aria-selected={k === i} onMouseEnter={() => setI(k)} onClick={() => go(x)}><span>{x.label}</span><span className="note">{x.hint}</span></button></li>
              ))}
              {!res.length && <li className="note" style={{ padding: 12 }}>{ar ? 'لا نتائج.' : 'No results.'}</li>}
            </ul>
            <div className="cmdps"><PlaceSearch ar={ar} suggest={false} onPlace={(p) => { setOpen(false); router.push(`/map?place=${p.lat},${p.lng}`); }} /></div>
            <div className="note cmdfoot">{ar ? '↑↓ للتنقل · Enter للفتح · Esc للإغلاق' : '↑↓ to move · Enter to open · Esc to close'}</div>
          </div>
        </div>
      )}
    </>
  );
}
