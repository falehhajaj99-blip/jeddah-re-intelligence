'use client';
import './PlaceSearch.css'; // own file, so page restyling does not collide with it
import { useEffect, useRef, useState } from 'react';
import type { LatLng, Place, PlaceAnswer, PlaceError } from '@/lib/place';

/** A spot someone searched for. `google` marks one picked from Google's own suggestions: Google's terms allow
 *  showing it, but not storing it or testing which district polygon holds it, so callers must do neither. */
export type Found = LatLng & { label: string; district: Place['district']; google?: boolean };
type Src = 'google' | 'spl';
const GKEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;

export async function findPlace(text: string, src: Src | 'auto', ar: boolean): Promise<PlaceAnswer> {
  try {
    const r = await fetch(`/api/place?${new URLSearchParams({ q: text, src, lang: ar ? 'ar' : 'en' })}`);
    return r.ok ? await r.json() : { error: 'busy' };
  } catch { return { error: 'busy' }; }
}

const MSG: Record<PlaceError, [string, string]> = {
  unreadable: ['لم نتعرف على موقع في هذا النص.', 'No location was recognised in this text.'],
  link_no_point: ['هذا الرابط لا يحمل نقطة محددة. في خرائط قوقل اضغط مطولاً على الأرض حتى يظهر الدبوس، ثم شارك الرابط أو انسخ الإحداثيات.', 'This link carries no exact point. In Google Maps, press and hold on the plot until a pin appears, then share the link or copy the coordinates.'],
  outside: ['هذا الموقع خارج جدة، والمنصة تغطي جدة فقط.', 'This spot is outside Jeddah, and the platform covers Jeddah only.'],
  not_found: ['لا يوجد عنوان وطني مطابق. تأكد من الأحرف والأرقام.', 'No matching national address. Check the letters and digits.'],
  spl_key: ['البحث بالعنوان الوطني لم يُفعّل بعد: ينقصه مفتاح الخدمة من سبل.', 'National address search is not switched on yet: it needs the service key from SPL.'],
  spl_badkey: ['رفضت سبل مفتاح الخدمة. يلزم تحديثه.', 'SPL refused the service key. It needs updating.'],
  spl_limit: ['انتهى عدد عمليات البحث المسموح في باقة سبل الآن. جرّب لاحقاً أو ابحث برابط خرائط قوقل.', 'The SPL plan has no searches left for now. Try later, or use a Google Maps link.'],
  spl_down: ['خدمة العنوان الوطني لا تستجيب الآن. جرّب بعد قليل.', 'The national address service is not responding. Try again shortly.'],
  busy: ['تعذّر البحث الآن. جرّب مرة أخرى.', 'The search did not work just now. Please try again.'],
};
export const placeMessage = (e: PlaceError, ar: boolean) => MSG[e][ar ? 0 : 1];

let gmaps: Promise<google.maps.PlacesLibrary> | null = null;
/** Google's script is loaded only when someone opens the Google search. */
const placesLib = () => gmaps ??= new Promise<google.maps.PlacesLibrary>((ok, no) => {
  const w = window as unknown as { __gmReady?: () => void; gm_authFailure?: () => void };
  const fail = () => { gmaps = null; no(new Error('google maps')); };
  w.__gmReady = () => { (google.maps.importLibrary('places') as Promise<google.maps.PlacesLibrary>).then(ok, fail); };
  w.gm_authFailure = fail;
  const s = document.createElement('script'); s.async = true; s.onerror = fail;
  s.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: GKEY!, v: 'weekly', loading: 'async', callback: '__gmReady' })}`;
  document.head.append(s);
});

/** Google's own search box and place card (Places UI Kit, the only Google search its terms allow beside another map). */
function GoogleBox({ ar, onPlace, onFail }: { ar: boolean; onPlace: (p: Found) => void; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef({ onPlace, onFail }); cb.current = { onPlace, onFail };
  useEffect(() => {
    let live = true; const host = box.current!;
    placesLib().then((lib) => {
      if (!live) return;
      const search = new lib.BasicPlaceAutocompleteElement({ includedRegionCodes: ['sa'], locationRestriction: { south: 20.9, west: 38.7, north: 22.4, east: 39.9 }, requestedLanguage: ar ? 'ar' : 'en', requestedRegion: 'sa' });
      const card = document.createElement('div');
      search.addEventListener('gmp-select', (e) => {
        const id = (e as Event & { place?: google.maps.places.Place }).place?.id; if (!id) return;
        const d = new lib.PlaceDetailsCompactElement({ orientation: 'HORIZONTAL' });
        d.append(new lib.PlaceDetailsPlaceRequestElement({ place: id }), new lib.PlaceStandardContentElement());
        d.addEventListener('gmp-load', () => { const at = d.place?.location; if (live && at) cb.current.onPlace({ lat: at.lat(), lng: at.lng(), label: '', district: null, google: true }); });
        d.addEventListener('gmp-error', () => cb.current.onFail());
        card.replaceChildren(d);
      });
      search.addEventListener('gmp-error', () => cb.current.onFail());
      host.replaceChildren(search, card);
    }).catch(() => { if (live) cb.current.onFail(); });
    return () => { live = false; host.replaceChildren(); };
  }, [ar]);
  return <div ref={box} className="psg" />;
}

/** Two extra ways to search for a plot, placed under a search bar: Google Maps and the SPL National Address. */
export default function PlaceSearch({ ar, onPlace, suggest = true }: {
  ar: boolean; onPlace: (p: Found) => void;
  /** false where the answer must be a district: Google's suggestions may not be used for that, a pasted link may */
  suggest?: boolean;
}) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [src, setSrc] = useState<Src | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<PlaceError | null>(null);
  const [many, setMany] = useState<Place[]>([]);
  const [gFail, setGFail] = useState(false);
  const run = useRef(0);
  const clear = () => { run.current++; setBusy(false); setErr(null); setMany([]); };
  const open = (s: Src) => { clear(); setText(''); setSrc((o) => (o === s ? null : s)); };
  const take = (p: Place) => { setMany([]); setSrc(null); onPlace(p); }; // the panel closes so the result is in view
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); e.stopPropagation(); if (!text.trim() || !src) return;
    clear(); const me = run.current; setBusy(true);
    const r = await findPlace(text, src, ar);
    if (me !== run.current) return; // the text or the source changed meanwhile
    setBusy(false);
    if ('error' in r) setErr(r.error); else if (r.places.length === 1) take(r.places[0]); else setMany(r.places);
  };
  const gmaps = `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: text.trim() ? `${text.trim()} ${T('جدة', 'Jeddah')}` : T('جدة', 'Jeddah') })}`;
  const box = src === 'google' && suggest && !!GKEY && !gFail;

  return (
    <div className="ps">
      <div className="pstabs" role="group" aria-label={T('طرق بحث أخرى', 'Other ways to search')}>
        <button type="button" aria-expanded={src === 'google'} onClick={() => open('google')}>{T('خرائط قوقل', 'Google Maps')}</button>
        <button type="button" aria-expanded={src === 'spl'} onClick={() => open('spl')}>{T('العنوان الوطني', 'National Address')}</button>
      </div>
      {src && (
        <div className="pspanel">
          {box && <GoogleBox ar={ar} onPlace={onPlace} onFail={() => setGFail(true)} />}
          <form onSubmit={go}>
            <input autoFocus={!box} value={text} dir="auto" autoComplete="off" aria-label={src === 'google' ? T('رابط خرائط قوقل', 'Google Maps link') : T('العنوان الوطني', 'National address')}
              onChange={(e) => { setText(e.target.value); clear(); }}
              placeholder={src === 'google' ? T('الصق رابط الموقع أو الإحداثيات', 'Paste the location link or coordinates') : T('مثال: RAAA2919', 'e.g. RAAA2919')} />
            <button className="btn" disabled={busy || !text.trim()}>{busy ? T('جارٍ البحث…', 'Searching…') : T('ابحث', 'Search')}</button>
          </form>
          {many.length > 0 && <ul className="psmany">{many.map((p, i) => <li key={i}><button type="button" onClick={() => take(p)}>{p.label}</button></li>)}</ul>}
          {err && <p className="note err" role="alert">{placeMessage(err, ar)}</p>}
          {src === 'google'
            ? <p className="note">{!box && <a href={gmaps} target="_blank" rel="noreferrer">{text.trim() && err === 'unreadable' ? T(`ابحث عن "${text.trim()}" في خرائط قوقل ↗`, `Search "${text.trim()}" on Google Maps ↗`) : T('افتح خرائط قوقل ↗', 'Open Google Maps ↗')}</a>} {T('ابحث عن الأرض هناك، ثم انسخ رابط المشاركة والصقه هنا.', 'Find the plot there, then copy its share link and paste it here.')}</p>
            : <p className="note">{T('العنوان المختصر (4 أحرف و4 أرقام)، أو رقم المبنى مع الرمز البريدي، أو اسم الشارع والحي.', 'The short address (4 letters, 4 digits), or building number with postal code, or street and district.')}</p>}
        </div>
      )}
    </div>
  );
}
