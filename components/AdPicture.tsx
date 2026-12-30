'use client';
import { useEffect, useRef, useState } from 'react';
import { locKind, type Offer } from '@/app/map/Offers';
import { aerial, tiles, type Aerial } from '@/lib/aerial';

const url = (z: number, x: number, y: number) => `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
/** Where the closest zoom has no photo the server answers with one small "no data" tile of this size. */
const NO_PHOTO = 2521;

/** The picture on an offer card. A home or building shows the ad's own picture, loaded from Aqar and linked to the ad (nothing is copied here);
 *  a unit sold off-plan without one says so instead of showing the empty plot. Land shows the site from the air, or the plot drawn from its stated sides. */
export default function AdPicture({ o, ar }: { o: Offer; ar: boolean }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const k = locKind(o), pinned = (k === 'pin' || k === 'manual') && o.lng != null && o.lat != null;
  const [plan, setPlan] = useState(!pinned && !!o.dim);
  const [noImg, setNoImg] = useState(false), [air, setAir] = useState(false);
  const built = o.ptype !== 'land', photo = built && !!o.img && !noImg, own = photo || (built && !!o.op); // own: the project, not the site
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<Aerial | null>(null);
  useEffect(() => {
    if (!pinned || !box.current || (own && !air)) return;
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
  }, [pinned, own, air, o.lng, o.lat, o.ptype, o.area_m2]);

  return (
    <div className="apic" ref={box}>
      {own && !air ? (photo
        ? <a className="apad" href={o.source === 'aqar' ? o.source_url ?? undefined : o.alt?.[1] ?? undefined} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`https://images.aqar.fm/webp/750x0/props/${o.img}`} alt={o.title} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setNoImg(true)} />
          <span className="apcap">{o.op ? T('بيع على الخارطة · صورة المعلن في عقار', 'Off-plan · advertiser’s picture on Aqar') : T('صورة المعلن في عقار', 'Advertiser’s picture on Aqar')}</span>
        </a>
        : <a className="apno apop" href={o.source_url ?? undefined} target="_blank" rel="noreferrer">
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 21V9l8-5 8 5v12M4 21h16M9 21v-5h6v5M9 11h.01M15 11h.01" /></svg>
          <b>{T('بيع على الخارطة أو تحت الإنشاء', 'Off-plan or under construction')}</b><span>{T('صور المشروع في الإعلان ↗', 'Project pictures are in the ad ↗')}</span>
        </a>)
        : plan && o.dim ? <Plot o={o} ar={ar} />
        : !pinned ? <div className="apno"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><path d="M4 4l16 16" /></svg><span>{T('لا يحدد الإعلان موقعاً مؤكداً', 'The ad gives no confirmed location')}</span></div>
        : <>
          {view && <div className="aptiles" role="img" aria-label={T('صورة جوية لموقع الإعلان', 'Aerial picture of the ad’s location')}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {tiles(view).map((t) => <img key={`${t.x}/${t.y}`} src={url(view.z, t.x, t.y)} alt="" decoding="async" style={{ left: `${t.left}%`, top: `${t.top}%`, width: `${t.w}%`, height: `${t.h}%` }} />)}
          </div>}
          <i className="appin" aria-hidden="true" />
          <span className="apcap">{built ? T('صورة جوية للموقع، وقد تسبق البناء', 'The site from the air; may predate the building') : k === 'manual' ? T('صورة جوية للموقع', 'The site from the air') : T('صورة جوية عند دبوس المعلن', 'From the air, at the advertiser’s pin')}</span>
          <span className="apcr"><bdi dir="ltr">© Esri, Vantor</bdi></span>
        </>}
      {pinned && own && <div className="apsw">
        <button type="button" aria-pressed={!air} onClick={() => setAir(false)}>{T('المشروع', 'Project')}</button>
        <button type="button" aria-pressed={air} onClick={() => setAir(true)}>{T('جوية', 'Aerial')}</button>
      </div>}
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
