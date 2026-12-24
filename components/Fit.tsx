'use client';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Hands a chart its real width in pixels, so its text and bars keep the same readable size on a phone and on a wide
 *  screen (a stretched drawing gives 3 px text on one and 27 px on the other). */
export default function Fit({ children, max = 860, start = 640 }: { children: (w: number) => ReactNode; max?: number; start?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(start);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const f = () => { const v = Math.round(el.clientWidth); if (v > 0) setW(v); }; // 0 while its dropdown is closed
    f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect();
  }, []);
  return <div ref={ref} dir="ltr" style={{ width: '100%', maxWidth: max, marginInline: 'auto', minWidth: 0 }}>{children(Math.max(w, 220))}</div>;
}
