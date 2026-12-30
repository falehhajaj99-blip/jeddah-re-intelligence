'use client';
import { useEffect, useRef, useState } from 'react';
import { locKind, type Offer } from '@/app/map/Offers';
import { aerial, tiles, type Aerial } from '@/lib/aerial';

const url = (z: number, x: number, y: number) => `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
/** Where the closest zoom has no photo the server answers with one small "no data" tile of this size. */
const NO_PHOTO = 2521;

/** The picture on an offer card: the site from the air, or the plot drawn from the sides the ad states.
 *  The advertisers' own photos are not copied: they stay in the ad, one tap away. */
export default function AdPicture({ o, ar }: { o: Offer; ar: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const k = locKind(o), pinned = (k === 'pin' || k === 'manual') && o.lng != null && o.lat != null;
  const [plan, setPlan] = useState(!pinned && !!o.dim);
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<Aerial | null>(null);
  useEffect(() => {
    if (!pinned || !box.current) return;
    let live = true;
    const io = new IntersectionObserver(async (es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const near = aerial(o.lng!, o.lat!, o.ptype === 'land' ? o.area_m2 : null);
      let v = near;
      if (near.z === 19) {
        try { const b = await (await fetch(url(19, Math.floor(near.x), Math.floor(near.y)))).blob(); if (b.size === NO_PHOTO) v = aerial(o.lng!, o.lat!, o.ptype === 'land' ? o.area_m2 : null, 18); }
        catch { /* the tiles themselves are tried anyway */ }
      }
      if (live) setView(v);
    }, { rootMargin: '300px' });
    io.observe(box.current);
    return () => { live = false; io.disconnect(); };
  }, [pinned, o.lng, o.lat, o.ptype, o.area_m2]);

  return (
    <div className="apic" ref={box}>
      {plan && o.dim ? <Plot o={o} ar={ar} />
        : !pinned ? <div className="apno"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><path d="M4 4l16 16" /></svg><span>{T('لا يحدد الإعلان موقعاً مؤكداً', 'The ad gives no confirmed location')}</span></div>
        : <>
          {view && <div className="aptiles" role="img" aria-label={T('صورة جوية لموقع الإعلان', 'Aerial picture of the ad’s location')}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {tiles(view).map((t) => <img key={`${t.x}/${t.y}`} src={url(view.z, t.x, t.y)} alt="" decoding="async" style={{ left: `${t.left}%`, top: `${t.top}%`, width: `${t.w}%`, height: `${t.h}%` }} />)}
          </div>}
          <i className="appin" aria-hidden="true" />
          <span className="apcap">{k === 'manual' ? T('صورة جوية للموقع', 'The site from the air') : T('صورة جوية عند دبوس المعلن', 'From the air, at the advertiser’s pin')}</span>
          <span className="apcr"><bdi dir="ltr">© Esri, Vantor</bdi></span>
        </>}
      {pinned && o.dim && <div className="apsw">
        <button type="button" aria-pressed={!plan} onClick={() => setPlan(false)}>{T('جوية', 'Aerial')}</button>
        <button type="button" aria-pressed={plan} onClick={() => setPlan(true)}>{T('المخطط', 'Plot')}</button>
      </div>}
    </div>
  );
}

function Plot({ o, ar }: { o: Offer; ar: boolean }) {
  const [a, b] = o.dim!, s = Math.min(170 / Math.max(a, b), 82 / Math.min(a, b)), w = Math.max(a, b) * s, h = Math.min(a, b) * s, x = (320 - w) / 2, y = (180 - h) / 2 + 4;
  const m = ar ? 'م' : 'm';
  const street = o.street_w ?? o.feat?.w;
  const cap = [ar ? 'رسم من أبعاد الإعلان' : 'Drawn from the sides in the ad', street ? (ar ? `شارع ${street} م` : `${street} m street`) : '', ar && o.feat?.f.length ? `واجهة ${o.feat.f.join(' و ')}` : ''].filter(Boolean).join(' · ');
  return <>
    <svg className="applot" direction={ar ? 'rtl' : 'ltr'} viewBox="0 0 320 180" role="img" aria-label={`${a} × ${b} ${m}`}>
      <rect x={x} y={y} width={w} height={h} rx="2" />
      <text x="160" y={y - 7}>{Math.max(a, b)} {m}</text>
      <text x={x - 10} y={y + h / 2} transform={`rotate(-90 ${x - 10} ${y + h / 2})`}>{Math.min(a, b)} {m}</text>
      {o.area_m2 ? <text className="big" x="160" y={y + h / 2 + 6}>{Math.round(o.area_m2).toLocaleString('en-US')} {ar ? 'م²' : 'm²'}</text> : null}
    </svg>
    <span className="apcap soft">{cap}</span>
  </>;
}
