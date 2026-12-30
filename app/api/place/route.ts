import { NextRequest } from 'next/server';
import { q as db } from '@/lib/db';
import { inJeddah, inside, isShort, latin, mapsUrl, parseCoords, pointInUrl, shortAddress, shortInUrl, splLabel, splPoint, type LatLng, type Place, type PlaceError, type SplRow } from '@/lib/place';

type FC = { features: { id: number; geometry: { type: string; coordinates: unknown }; properties: { ar: string; en: string } }[] };
class Stop extends Error { constructor(public code: PlaceError) { super(code); } }

/** Follows a short Google Maps link, one hop at a time and only to Google Maps itself, until an address carries the pin.
 *  A place shared from a phone often has no pin, only its short national address: then that is returned. */
async function follow(u: URL): Promise<LatLng | string> {
  let code: string | null = null;
  for (let i = 0; i < 6; i++) {
    const p = pointInUrl(u); if (p) return p;
    code ??= shortInUrl(u);
    if (!isShort(u) && i > 3) break;
    const r = await fetch(u, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(6000), cache: 'no-store' }).catch(() => null);
    if (!r && isShort(u)) throw new Stop('busy');
    const to = r?.headers.get('location'); if (!to) break;
    let next = new URL(to, u);
    if (next.hostname === 'consent.google.com') { const c = next.searchParams.get('continue'); if (!c) break; next = new URL(c); }
    const ok = mapsUrl(next.href); if (!ok) break;
    u = ok;
  }
  if (code && process.env.SPL_API_KEY) return code;
  throw new Stop('link_no_point');
}

const SPL = 'https://apina.address.gov.sa/NationalAddress/';
async function spl(path: string, args: Record<string, string>, ar: boolean): Promise<SplRow[]> {
  const key = process.env.SPL_API_KEY; if (!key) throw new Stop('spl_key');
  const p = new URLSearchParams({ language: ar ? 'A' : 'E', format: 'JSON', encode: 'utf8', page: '1', ...args, api_key: key });
  const r = await fetch(`${SPL}${path}?${p}`, { signal: AbortSignal.timeout(9000), cache: 'no-store' }).catch(() => { throw new Stop('spl_down'); });
  if (r.status === 401) throw new Stop('spl_badkey');
  if (r.status === 403 || r.status === 429) throw new Stop('spl_limit');
  if (!r.ok) throw new Stop('spl_down');
  const j = (await r.json().catch(() => { throw new Stop('spl_down'); })) as { Addresses?: SplRow[] | null };
  return j.Addresses ?? [];
}
const byNumbers = (b: string, zip: string, add: string | null, ar: boolean) =>
  spl('v3.1/address/address-fixed-params', { Buildingnumber: b, Zipcode: zip, ...(add ? { Additionalnumber: add } : {}) }, ar)
    // the service may answer with neighbours: keep only the building that was asked for
    .then((rows) => rows.filter((r) => r.BuildingNumber?.trim() === b && r.PostCode?.trim() === zip && (!add || r.AdditionalNumber?.trim() === add)));

async function national(text: string, ar: boolean) {
  const short = shortAddress(text);
  let rows: SplRow[];
  if (short) {
    // the short code gives the full address without its position; the full address then gives the position
    const [a] = await spl('NationalAddressByShortAddress/NationalAddressByShortAddress', { shortaddress: short }, ar);
    if (!a?.BuildingNumber || !a.PostCode) throw new Stop('not_found');
    rows = await byNumbers(a.BuildingNumber.trim(), a.PostCode.trim(), a.AdditionalNumber?.trim() || null, ar);
  } else {
    const t = latin(text), zip = t.match(/(?<!\d)\d{5}(?!\d)/)?.[0], four = t.match(/(?<!\d)\d{4}(?!\d)/g) ?? [];
    rows = zip && four.length ? await byNumbers(four[0]!, zip, four[1] ?? null, ar)
      : await spl('v3.1/address/address-free-text', { addressstring: /جد[ةه]|jeddah/i.test(t) ? t : `${t} ${ar ? 'جدة' : 'jeddah'}` }, ar);
  }
  const at = rows.flatMap((r) => { const p = splPoint(r); return p ? [{ ...p, label: short ? `${short} · ${splLabel(r)}` : splLabel(r) }] : []; });
  if (!at.length) throw new Stop('not_found');
  return at;
}

/** GET /api/place?src=google|spl|auto&q=… → { places } or { error } */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams, text = (sp.get('q') ?? '').trim().slice(0, 600), src = sp.get('src'), ar = sp.get('lang') !== 'en';
  const send = (b: object) => Response.json(b, { headers: { 'cache-control': 'private, no-store' } });
  try {
    if (!text) throw new Stop('unreadable');
    let found: (LatLng & { label: string })[];
    const c = parseCoords(text), u = c ? null : mapsUrl(text);
    if (c || u) { const p = c ?? (await follow(u!)); found = typeof p === 'string' ? await national(p, ar) : [{ ...p, label: `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}` }]; }
    else if (src === 'spl' || (src !== 'google' && shortAddress(text))) found = await national(text, ar);
    else throw new Stop('unreadable');
    const here = found.filter(inJeddah); if (!here.length) throw new Stop('outside');
    const fc = await db<FC>('rpc/district_map').catch(() => null);
    const places: Place[] = here.map((p) => {
      const f = fc?.features.find((x) => inside(p, x.geometry));
      return { ...p, district: f ? { id: f.id, ar: f.properties.ar, en: f.properties.en } : null };
    });
    return send({ places });
  } catch (e) {
    if (e instanceof Stop) return send({ error: e.code });
    console.error('place search failed', e instanceof Error ? e.name : 'unknown'); // never the address: it carries the key
    return send({ error: 'busy' });
  }
}
