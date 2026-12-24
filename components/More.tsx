'use client';
import { useEffect, useRef } from 'react';

/** A dropdown for extra information: closed at first, and it stays the way the person last left it on this device.
 *  The content is always in the page, so browser search and screen readers can still reach it. */
export default function More({ id, title, hint, open, className, children }: {
  id: string; title: React.ReactNode; hint?: React.ReactNode; open?: boolean; className?: string; children: React.ReactNode;
}) {
  const el = useRef<HTMLDetailsElement>(null);
  const key = `more:${id}`;
  useEffect(() => { try { const v = localStorage.getItem(key); if (v && el.current) el.current.open = v === '1'; } catch { /* storage is blocked: the default stands */ } }, [key]);
  return (
    <details ref={el} className={`more${className ? ` ${className}` : ''}`} open={open}>
      <summary onClick={() => { const next = !el.current?.open; try { localStorage.setItem(key, next ? '1' : '0'); } catch { /* not remembered */ } }}>
        <span className="mt">{title}</span>{hint != null && hint !== '' && <span className="mh">{hint}</span>}
        <svg className="mc" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <div className="mbody">{children}</div>
    </details>
  );
}
